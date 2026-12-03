"""Router RF-05 completo: Variables Meteorológicas y Relación con Contaminantes (Marco)."""
import io
from datetime import datetime

import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.entities import PollutantReading, Station, User, WeatherReading
from app.schemas.domain import WeatherReadingCreate, WeatherReadingResponse, WeatherReadingUpdate

router = APIRouter(prefix="/api/weather", tags=["RF-05 Variables Meteorológicas"])

CARDINAL_16 = [
    "N", "NNE", "NE", "ENE",
    "E", "ESE", "SE", "SSE",
    "S", "SSO", "SO", "OSO",
    "O", "ONO", "NO", "NNO",
]
CARDINAL_TO_DEG: dict[str, float] = {name: i * 22.5 for i, name in enumerate(CARDINAL_16)}
# Soporta también abreviaturas en inglés W / SW / NW
CARDINAL_TO_DEG.update({"W": 270.0, "SW": 225.0, "NW": 315.0, "SSW": 202.5, "WSW": 247.5, "WNW": 292.5, "NNW": 337.5})


def degrees_to_cardinal(deg: float) -> str:
    idx = int(round((deg % 360.0) / 22.5)) % 16
    return CARDINAL_16[idx]


def resolve_wind_direction(deg: float | None, cardinal: str | None) -> tuple[float, str]:
    """RF-05.3: Acepta grados (0-360) o puntos cardinales y sincroniza ambos campos."""
    if deg is not None:
        clean_card = cardinal.strip().upper() if cardinal else degrees_to_cardinal(deg)
        return round(float(deg), 2), clean_card
    if cardinal:
        key = cardinal.strip().upper()
        if key not in CARDINAL_TO_DEG:
            raise HTTPException(status_code=400, detail=f"Punto cardinal '{cardinal}' no reconocido")
        return CARDINAL_TO_DEG[key], key
    raise HTTPException(status_code=400, detail="Debes indicar wind_direction_deg o cardinal_direction")


def resolve_wind_speed_ms(speed: float | None, speed_ms: float | None, unit: str) -> float:
    """RF-05.2: Permite registrar velocidad en m/s o km/h normalizando a m/s en BD."""
    raw = speed_ms if speed_ms is not None else speed
    if raw is None:
        raise HTTPException(status_code=400, detail="Debes especificar la velocidad del viento")
    if unit == "km/h":
        return round(float(raw) / 3.6, 3)
    return round(float(raw), 3)


@router.get("")
def list_weather(
    station_id: int | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """RF-05.6: Consulta el historial meteorológico filtrando por estación y fechas."""
    stations_map = {s.id: s for s in db.query(Station).all()}
    query = db.query(WeatherReading)
    if station_id:
        query = query.filter(WeatherReading.station_id == station_id)
    if start_date:
        query = query.filter(WeatherReading.recorded_at >= start_date)
    if end_date:
        query = query.filter(WeatherReading.recorded_at <= end_date)

    rows = query.order_by(WeatherReading.recorded_at.desc(), WeatherReading.id.desc()).offset(offset).limit(limit).all()
    return [
        {
            "id": r.id,
            "station_id": r.station_id,
            "station_code": stations_map[r.station_id].code if r.station_id in stations_map else None,
            "temperature_c": r.temperature_c,
            "wind_speed_ms": r.wind_speed_ms,
            "wind_speed_kmh": round(r.wind_speed_ms * 3.6, 2),
            "wind_direction_deg": r.wind_direction_deg,
            "cardinal_direction": r.cardinal_direction or degrees_to_cardinal(r.wind_direction_deg),
            "recorded_at": r.recorded_at,
        }
        for r in rows
    ]


@router.post("", response_model=WeatherReadingResponse, status_code=status.HTTP_201_CREATED)
def create_weather_reading(
    payload: WeatherReadingCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-05.1 a RF-05.5: Registra temperatura y viento (m/s o km/h; grados o punto cardinal)."""
    station = db.query(Station).filter(Station.id == payload.station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación de monitoreo no encontrada")

    speed_ms = resolve_wind_speed_ms(payload.wind_speed, payload.wind_speed_ms, payload.wind_speed_unit)
    deg, card = resolve_wind_direction(payload.wind_direction_deg, payload.cardinal_direction)

    reading = WeatherReading(
        station_id=payload.station_id,
        temperature_c=payload.temperature_c,
        wind_speed_ms=speed_ms,
        wind_direction_deg=deg,
        cardinal_direction=card,
        recorded_at=payload.recorded_at,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


@router.post("/import-csv")
async def import_weather_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """Importa observaciones meteorológicas masivas desde CSV o Excel."""
    filename = (file.filename or "").lower()
    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content)) if filename.endswith(".csv") else pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Archivo meteorológico CSV/Excel inválido") from exc

    stations_by_code = {s.code: s.id for s in db.query(Station).all()}
    created = 0
    errors: list[str] = []

    for idx, row in df.iterrows():
        try:
            code = str(row["station_code"]).strip().upper()
            if code not in stations_by_code:
                errors.append(f"Fila {idx + 2}: estación '{code}' inexistente")
                continue
            temp = float(row["temperature_c"])
            unit = str(row.get("wind_speed_unit", "m/s")).strip().lower()
            raw_spd = float(row["wind_speed_ms"]) if "wind_speed_ms" in row and not pd.isna(row["wind_speed_ms"]) else float(row["wind_speed"])
            spd_ms = round(raw_spd / 3.6, 3) if unit == "km/h" else round(raw_spd, 3)

            raw_deg = None if "wind_direction_deg" not in row or pd.isna(row.get("wind_direction_deg")) else float(row["wind_direction_deg"])
            raw_card = None if "cardinal_direction" not in row or pd.isna(row.get("cardinal_direction")) else str(row["cardinal_direction"])
            deg, card = resolve_wind_direction(raw_deg, raw_card)

            db.add(
                WeatherReading(
                    station_id=stations_by_code[code],
                    temperature_c=temp,
                    wind_speed_ms=spd_ms,
                    wind_direction_deg=deg,
                    cardinal_direction=card,
                    recorded_at=pd.to_datetime(row["recorded_at"]).to_pydatetime(),
                )
            )
            created += 1
        except Exception as row_exc:
            errors.append(f"Fila {idx + 2}: {row_exc}")

    db.commit()
    return {"imported_weather_readings": created, "errors": errors}


@router.put("/{weather_id}", response_model=WeatherReadingResponse)
def update_weather_reading(
    weather_id: int,
    payload: WeatherReadingUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    reading = db.query(WeatherReading).filter(WeatherReading.id == weather_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Registro meteorológico no encontrado")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(reading, field, val)
    if payload.wind_direction_deg is not None and payload.cardinal_direction is None:
        reading.cardinal_direction = degrees_to_cardinal(payload.wind_direction_deg)
    db.commit()
    db.refresh(reading)
    return reading


@router.delete("/{weather_id}")
def delete_weather_reading(
    weather_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    reading = db.query(WeatherReading).filter(WeatherReading.id == weather_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Registro meteorológico no encontrado")
    db.delete(reading)
    db.commit()
    return {"message": f"Registro meteorológico #{weather_id} eliminado"}


@router.get("/correlation")
def correlate_weather_and_pollution(
    pollutant_code: str = Query(default="PM25"),
    station_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """RF-05.7: Relaciona temperatura y velocidad del viento con las concentraciones registradas."""
    p_code = pollutant_code.strip().upper()
    st_query = db.query(Station).filter(Station.is_active.is_(True))
    if station_id:
        st_query = st_query.filter(Station.id == station_id)
    stations = st_query.all()

    paired_records = []
    for st in stations:
        p_readings = (
            db.query(PollutantReading)
            .filter_by(station_id=st.id, pollutant_code=p_code)
            .order_by(PollutantReading.recorded_at.desc())
            .limit(30)
            .all()
        )
        w_readings = (
            db.query(WeatherReading)
            .filter_by(station_id=st.id)
            .order_by(WeatherReading.recorded_at.desc())
            .limit(30)
            .all()
        )
        if not p_readings or not w_readings:
            continue

        # Empareja cada medición de contaminante con la observación meteorológica más cercana en tiempo
        for pr in p_readings:
            closest_w = min(
                w_readings,
                key=lambda w: abs((w.recorded_at.replace(tzinfo=None) - pr.recorded_at.replace(tzinfo=None)).total_seconds()),
            )
            paired_records.append(
                {
                    "station_code": st.code,
                    "station_name": st.name,
                    "recorded_at": pr.recorded_at,
                    "pollutant_value": pr.value,
                    "unit": pr.unit,
                    "temperature_c": closest_w.temperature_c,
                    "wind_speed_ms": closest_w.wind_speed_ms,
                    "wind_direction_deg": closest_w.wind_direction_deg,
                    "cardinal_direction": closest_w.cardinal_direction or degrees_to_cardinal(closest_w.wind_direction_deg),
                }
            )

    def safe_corr(xs: list[float], ys: list[float]) -> float | None:
        if len(xs) < 2 or np.std(xs) < 1e-9 or np.std(ys) < 1e-9:
            return None
        return round(float(np.corrcoef(xs, ys)[0, 1]), 4)

    temps = [r["temperature_c"] for r in paired_records]
    winds = [r["wind_speed_ms"] for r in paired_records]
    concs = [r["pollutant_value"] for r in paired_records]

    return {
        "pollutant_code": p_code,
        "sample_count": len(paired_records),
        "pearson_temp_vs_concentration": safe_corr(temps, concs),
        "pearson_wind_speed_vs_concentration": safe_corr(winds, concs),
        "records": paired_records,
    }
