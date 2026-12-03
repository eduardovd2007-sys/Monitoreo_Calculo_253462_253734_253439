"""Router RF-04 y RF-07.2 completo: Concentraciones, Edición, Importación y Umbrales (Marco)."""
import io
from datetime import datetime

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.entities import PollutantReading, PollutantThreshold, Station, User
from app.schemas.domain import (
    PollutantReadingCreate,
    PollutantReadingResponse,
    PollutantReadingUpdate,
    ThresholdResponse,
    ThresholdUpdate,
)

router = APIRouter(prefix="/api/measurements", tags=["RF-04 Concentraciones de Contaminantes"])


def classify_pollution_level(value: float, threshold: PollutantThreshold | None) -> str:
    """RF-07.2: Clasifica una concentración según los umbrales configurables del contaminante."""
    if not threshold:
        return "sin_umbral"
    if value <= threshold.good_limit:
        return "buena"
    if value <= threshold.moderate_limit:
        return "moderada"
    if value <= threshold.unhealthy_limit:
        return "danina_grupos_sensibles"
    if value <= threshold.critical_limit:
        return "danina"
    return "peligrosa"


def _validate_reading_range(db: Session, pollutant_code: str, value: float) -> PollutantThreshold:
    threshold = db.query(PollutantThreshold).filter_by(pollutant_code=pollutant_code).first()
    if not threshold:
        raise HTTPException(status_code=400, detail=f"Contaminante '{pollutant_code}' no configurado")
    if not (threshold.min_valid <= value <= threshold.max_valid):
        raise HTTPException(
            status_code=400,
            detail=(
                f"El valor {value} para {pollutant_code} está fuera del rango válido "
                f"[{threshold.min_valid}, {threshold.max_valid}] {threshold.default_unit}"
            ),
        )
    return threshold


# ============================================================================
# CONFIGURACIÓN DE RANGOS Y UMBRALES (RF-04.10 y RF-07.2)
# ============================================================================
@router.get("/thresholds", response_model=list[ThresholdResponse])
def list_thresholds(db: Session = Depends(get_db)):
    """Consulta los rangos válidos y umbrales de clasificación de todos los contaminantes."""
    return db.query(PollutantThreshold).order_by(PollutantThreshold.pollutant_code).all()


@router.put("/thresholds/{pollutant_code}", response_model=ThresholdResponse)
def update_threshold(
    pollutant_code: str,
    payload: ThresholdUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador")),
):
    """RF-04.10 y RF-07.2: Permite al Administrador ajustar rangos válidos y umbrales de riesgo."""
    code = pollutant_code.strip().upper()
    threshold = db.query(PollutantThreshold).filter_by(pollutant_code=code).first()
    if not threshold:
        raise HTTPException(status_code=404, detail=f"Umbral para '{code}' no encontrado")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(threshold, field, val)

    if threshold.min_valid >= threshold.max_valid:
        raise HTTPException(status_code=400, detail="min_valid debe ser estrictamente menor que max_valid")

    db.commit()
    db.refresh(threshold)
    return threshold


# ============================================================================
# REGISTRO, CONSULTA, EDICIÓN E IMPORTACIÓN DE MEDICIONES (RF-04.1 a RF-04.10)
# ============================================================================
@router.get("")
def list_measurements(
    pollutant_code: str | None = Query(default=None),
    station_id: int | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """RF-04.9 y RF-06.6: Consulta registros filtrando por contaminante, estación y ventana temporal."""
    thresholds = {t.pollutant_code: t for t in db.query(PollutantThreshold).all()}
    stations_map = {s.id: s for s in db.query(Station).all()}

    query = db.query(PollutantReading)
    if pollutant_code:
        query = query.filter(PollutantReading.pollutant_code == pollutant_code.strip().upper())
    if station_id:
        query = query.filter(PollutantReading.station_id == station_id)
    if start_date:
        query = query.filter(PollutantReading.recorded_at >= start_date)
    if end_date:
        query = query.filter(PollutantReading.recorded_at <= end_date)

    rows = query.order_by(PollutantReading.recorded_at.desc(), PollutantReading.id.desc()).offset(offset).limit(limit).all()
    return [
        {
            "id": r.id,
            "station_id": r.station_id,
            "station_code": stations_map[r.station_id].code if r.station_id in stations_map else None,
            "station_name": stations_map[r.station_id].name if r.station_id in stations_map else None,
            "pollutant_code": r.pollutant_code,
            "value": r.value,
            "unit": r.unit,
            "risk_category": classify_pollution_level(r.value, thresholds.get(r.pollutant_code)),
            "recorded_at": r.recorded_at,
            "recorded_by": r.recorded_by,
        }
        for r in rows
    ]


@router.post("", response_model=PollutantReadingResponse, status_code=status.HTTP_201_CREATED)
def create_measurement(
    payload: PollutantReadingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-04.1 a RF-04.7 y RF-04.10: Registra una medición validando estación y rango numérico."""
    station = db.query(Station).filter(Station.id == payload.station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="La estación asociada no existe")
    if not station.is_active:
        raise HTTPException(status_code=400, detail=f"La estación '{station.code}' está desactivada")

    _validate_reading_range(db, payload.pollutant_code, payload.value)

    reading = PollutantReading(**payload.model_dump(), recorded_by=current_user.id)
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading


@router.post("/import-csv")
async def import_measurements_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-04.8 y RF-04.10: Importa mediciones desde CSV o Excel validando rangos fila por fila."""
    filename = (file.filename or "").lower()
    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content)) if filename.endswith(".csv") else pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Archivo CSV/Excel inválido") from exc

    required_cols = {"station_code", "pollutant_code", "value", "unit", "recorded_at"}
    if not required_cols.issubset(set(df.columns)):
        raise HTTPException(
            status_code=400,
            detail=f"Faltan columnas requeridas en el archivo. Se esperan: {sorted(required_cols)}",
        )

    stations_by_code = {s.code: s for s in db.query(Station).all()}
    thresholds_map = {t.pollutant_code: t for t in db.query(PollutantThreshold).all()}
    created = 0
    errors: list[str] = []

    for idx, row in df.iterrows():
        try:
            st_code = str(row["station_code"]).strip().upper()
            p_code = str(row["pollutant_code"]).strip().upper()
            val = float(row["value"])
            unit = str(row["unit"]).strip()
            rec_at = pd.to_datetime(row["recorded_at"]).to_pydatetime()

            station = stations_by_code.get(st_code)
            if not station:
                errors.append(f"Fila {idx + 2}: estación '{st_code}' no encontrada")
                continue
            threshold = thresholds_map.get(p_code)
            if not threshold:
                errors.append(f"Fila {idx + 2}: contaminante '{p_code}' no soportado")
                continue
            if not (threshold.min_valid <= val <= threshold.max_valid):
                errors.append(
                    f"Fila {idx + 2}: valor {val} fuera de rango [{threshold.min_valid}, {threshold.max_valid}] para {p_code}"
                )
                continue

            db.add(
                PollutantReading(
                    station_id=station.id,
                    pollutant_code=p_code,
                    value=val,
                    unit=unit,
                    recorded_at=rec_at,
                    recorded_by=current_user.id,
                )
            )
            created += 1
        except Exception as row_exc:
            errors.append(f"Fila {idx + 2}: {row_exc}")

    db.commit()
    return {"imported_measurements": created, "rejected_rows": len(errors), "errors": errors}


@router.get("/{reading_id}", response_model=PollutantReadingResponse)
def get_measurement(reading_id: int, db: Session = Depends(get_db)):
    reading = db.query(PollutantReading).filter(PollutantReading.id == reading_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Registro de medición no encontrado")
    return reading


@router.put("/{reading_id}", response_model=PollutantReadingResponse)
def update_measurement(
    reading_id: int,
    payload: PollutantReadingUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-04.9: Edita y corrige un registro de medición existente revalidando su rango."""
    reading = db.query(PollutantReading).filter(PollutantReading.id == reading_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Registro de medición no encontrado")

    if payload.value is not None:
        _validate_reading_range(db, reading.pollutant_code, payload.value)
        reading.value = payload.value
    if payload.unit is not None:
        reading.unit = payload.unit
    if payload.recorded_at is not None:
        reading.recorded_at = payload.recorded_at

    db.commit()
    db.refresh(reading)
    return reading


@router.delete("/{reading_id}")
def delete_measurement(
    reading_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-04.9: Elimina una medición errónea."""
    reading = db.query(PollutantReading).filter(PollutantReading.id == reading_id).first()
    if not reading:
        raise HTTPException(status_code=404, detail="Registro de medición no encontrado")
    db.delete(reading)
    db.commit()
    return {"message": f"Medición #{reading_id} eliminada correctamente"}
