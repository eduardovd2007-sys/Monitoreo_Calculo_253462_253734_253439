"""Router RF-01 y RF-03 completo: Información Geográfica, Polígonos y Estaciones (Marco)."""
import io
import json

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.entities import PollutantReading, Station, StudyPolygon, User, WeatherReading
from app.schemas.domain import (
    PolygonCreate,
    PolygonResponse,
    PolygonUpdate,
    StationCreate,
    StationResponse,
    StationUpdate,
)

router = APIRouter(prefix="/api/stations", tags=["RF-01 y RF-03 Estaciones y Geografía"])


def _point_in_polygon(lon: float, lat: float, ring: list[list[float]]) -> bool:
    """Algoritmo Ray-Casting en R^2 para verificar si (lon, lat) pertenece al polígono cerrado D."""
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        intersects = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) if abs(yj - yi) > 1e-12 else 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


# ============================================================================
# POLÍGONOS DE ZONAS DE ESTUDIO (RF-01.5) — Definidos antes de /{station_id}
# ============================================================================
@router.get("/polygons", response_model=list[PolygonResponse])
def list_polygons(db: Session = Depends(get_db)):
    """RF-01.4 y RF-01.5: Consulta todas las zonas geográficas delimitadas."""
    return db.query(StudyPolygon).order_by(StudyPolygon.id.desc()).all()


@router.post("/polygons", response_model=PolygonResponse, status_code=status.HTTP_201_CREATED)
def create_polygon(
    payload: PolygonCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("administrador", "analista", "tecnico")),
):
    """RF-01.5 y RF-01.6: Registra un polígono validando coordenadas y anillo cerrado."""
    polygon = StudyPolygon(
        name=payload.name.strip(),
        description=payload.description,
        geojson_coordinates=payload.geojson_coordinates,
        created_by=current_user.id,
    )
    db.add(polygon)
    db.commit()
    db.refresh(polygon)
    return polygon


@router.put("/polygons/{polygon_id}", response_model=PolygonResponse)
def update_polygon(
    polygon_id: int,
    payload: PolygonUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "analista", "tecnico")),
):
    """RF-01: Modifica nombre, descripción o vértices de un polígono de estudio."""
    polygon = db.query(StudyPolygon).filter(StudyPolygon.id == polygon_id).first()
    if not polygon:
        raise HTTPException(status_code=404, detail="Polígono de estudio no encontrado")
    if payload.name is not None:
        polygon.name = payload.name.strip()
    if payload.description is not None:
        polygon.description = payload.description
    if payload.geojson_coordinates is not None:
        polygon.geojson_coordinates = payload.geojson_coordinates
    db.commit()
    db.refresh(polygon)
    return polygon


@router.delete("/polygons/{polygon_id}")
def delete_polygon(
    polygon_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "analista")),
):
    """RF-01: Elimina un polígono de zona de estudio."""
    polygon = db.query(StudyPolygon).filter(StudyPolygon.id == polygon_id).first()
    if not polygon:
        raise HTTPException(status_code=404, detail="Polígono de estudio no encontrado")
    db.delete(polygon)
    db.commit()
    return {"message": f"Polígono '{polygon.name}' eliminado correctamente"}


@router.get("/polygons/{polygon_id}/stations", response_model=list[StationResponse])
def list_stations_inside_polygon(polygon_id: int, db: Session = Depends(get_db)):
    """Filtra las estaciones cuyas coordenadas caen dentro del polígono D."""
    polygon = db.query(StudyPolygon).filter(StudyPolygon.id == polygon_id).first()
    if not polygon:
        raise HTTPException(status_code=404, detail="Polígono de estudio no encontrado")
    all_stations = db.query(Station).all()
    return [
        st for st in all_stations if _point_in_polygon(st.longitude, st.latitude, polygon.geojson_coordinates)
    ]


# ============================================================================
# GESTIÓN DE ESTACIONES E IMPORTACIÓN GEOESPACIAL (RF-01 y RF-03)
# ============================================================================
@router.get("", response_model=list[StationResponse])
def list_stations(only_active: bool = Query(default=False), db: Session = Depends(get_db)):
    """RF-03.7: Lista todas las estaciones para su visualización en el mapa."""
    query = db.query(Station)
    if only_active:
        query = query.filter(Station.is_active.is_(True))
    return query.order_by(Station.code).all()


@router.post("", response_model=StationResponse, status_code=status.HTTP_201_CREATED)
def create_station(
    payload: StationCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-03.1 a RF-03.4: Registra una estación con coordenadas y elevación m.s.n.m."""
    if db.query(Station).filter(Station.code == payload.code).first():
        raise HTTPException(status_code=400, detail=f"El código de estación '{payload.code}' ya existe")
    station = Station(**payload.model_dump())
    db.add(station)
    db.commit()
    db.refresh(station)
    return station


@router.post("/import-csv")
async def import_stations_geospatial(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-01.3 y RF-01.6: Importa coordenadas y elevaciones desde CSV, Excel o GeoJSON."""
    filename = (file.filename or "").lower()
    content = await file.read()
    created = 0
    skipped = 0
    errors: list[str] = []

    if filename.endswith((".geojson", ".json")):
        try:
            geo = json.loads(content.decode("utf-8"))
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Archivo GeoJSON mal formado") from exc

        features = geo.get("features", [])
        for idx, feat in enumerate(features, start=1):
            props = feat.get("properties") or {}
            geom = feat.get("geometry") or {}
            if geom.get("type") != "Point":
                continue
            coords = geom.get("coordinates") or []
            if len(coords) < 2:
                errors.append(f"Feature {idx}: geometría Point sin [lon, lat]")
                continue
            lon, lat = float(coords[0]), float(coords[1])
            elev = float(coords[2]) if len(coords) >= 3 else float(props.get("elevation_msnm", 2240.0))
            code = str(props.get("code", f"GEO{idx:02d}")).strip().upper()
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
                errors.append(f"Feature {idx} ({code}): coordenadas inválidas ({lat}, {lon})")
                continue
            if db.query(Station).filter(Station.code == code).first():
                skipped += 1
                continue
            db.add(
                Station(
                    code=code,
                    name=str(props.get("name", f"Estación {code}")),
                    description=str(props.get("description", "")),
                    location_reference=str(props.get("location_reference", "")),
                    latitude=lat,
                    longitude=lon,
                    elevation_msnm=elev,
                )
            )
            created += 1
        db.commit()
        return {"imported_stations": created, "skipped_existing": skipped, "errors": errors}

    try:
        df = pd.read_csv(io.BytesIO(content)) if filename.endswith(".csv") else pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="No se pudo leer el archivo CSV/Excel") from exc

    required_cols = {"code", "name", "latitude", "longitude", "elevation_msnm"}
    if not required_cols.issubset(set(df.columns)):
        raise HTTPException(
            status_code=400,
            detail=f"Faltan columnas requeridas. Se esperan: {sorted(required_cols)}",
        )

    for idx, row in df.iterrows():
        try:
            code = str(row["code"]).strip().upper()
            lat = float(row["latitude"])
            lon = float(row["longitude"])
            elev = float(row["elevation_msnm"])
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0 and -500.0 <= elev <= 6500.0):
                errors.append(f"Fila {idx + 2} ({code}): coordenadas o elevación fuera de rango válido")
                continue
            if db.query(Station).filter(Station.code == code).first():
                skipped += 1
                continue
            db.add(
                Station(
                    code=code,
                    name=str(row["name"]).strip(),
                    description="" if pd.isna(row.get("description")) else str(row.get("description")),
                    location_reference="" if pd.isna(row.get("location_reference")) else str(row.get("location_reference")),
                    latitude=lat,
                    longitude=lon,
                    elevation_msnm=elev,
                )
            )
            created += 1
        except Exception as row_exc:
            errors.append(f"Fila {idx + 2}: {row_exc}")

    db.commit()
    return {"imported_stations": created, "skipped_existing": skipped, "errors": errors}


@router.get("/{station_id}", response_model=StationResponse)
def get_station(station_id: int, db: Session = Depends(get_db)):
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada")
    return station


@router.put("/{station_id}", response_model=StationResponse)
def update_station(
    station_id: int,
    payload: StationUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-01 y RF-03: Modifica datos geográficos, elevación o descripción de una estación."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(station, field, val)
    db.commit()
    db.refresh(station)
    return station


@router.patch("/{station_id}/toggle", response_model=StationResponse)
def toggle_station_status(
    station_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador", "tecnico")),
):
    """RF-03.6: Activa o desactiva una estación de monitoreo."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada")
    station.is_active = not station.is_active
    db.commit()
    db.refresh(station)
    return station


@router.delete("/{station_id}")
def delete_station(
    station_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("administrador")),
):
    """RF-01: Elimina una estación y sus lecturas asociadas."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada")
    db.delete(station)
    db.commit()
    return {"message": f"Estación {station.code} eliminada correctamente"}


@router.get("/{station_id}/history")
def get_station_history(
    station_id: int,
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """RF-03.5: Consulta el historial integral de mediciones, clima y estadísticas de una estación."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada")

    readings = (
        db.query(PollutantReading)
        .filter(PollutantReading.station_id == station_id)
        .order_by(PollutantReading.recorded_at.desc())
        .limit(limit)
        .all()
    )
    weather = (
        db.query(WeatherReading)
        .filter(WeatherReading.station_id == station_id)
        .order_by(WeatherReading.recorded_at.desc())
        .limit(limit)
        .all()
    )
    stats_rows = (
        db.query(
            PollutantReading.pollutant_code,
            func.count(PollutantReading.id).label("count"),
            func.min(PollutantReading.value).label("min_value"),
            func.max(PollutantReading.value).label("max_value"),
            func.avg(PollutantReading.value).label("avg_value"),
        )
        .filter(PollutantReading.station_id == station_id)
        .group_by(PollutantReading.pollutant_code)
        .all()
    )

    return {
        "station": StationResponse.model_validate(station),
        "pollutant_summary": [
            {
                "pollutant_code": r.pollutant_code,
                "count": r.count,
                "min_value": round(float(r.min_value), 3),
                "max_value": round(float(r.max_value), 3),
                "avg_value": round(float(r.avg_value), 3),
            }
            for r in stats_rows
        ],
        "recent_pollutant_readings": readings,
        "recent_weather_readings": weather,
    }
