"""Router RF-02, RF-06 y RF-07: Terreno 3D, Interpolación IDW/Kriging y Zonas Críticas (Daniel)."""
from datetime import datetime
from typing import Literal

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query, File, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.math_engine.critical_zones import analyze_scalar_field
from app.core.security import require_roles
from app.math_engine.ascii_dem import read_ascii_grid, resample_grid
from app.math_engine.dem_processor import generate_terrain_mesh
from app.math_engine.interpolation import interpolate_idw, interpolate_kriging
from app.math_engine.wind_vectors import wind_polar_to_cartesian
from app.models.entities import PollutantReading, PollutantThreshold, TerrainRaster, Station, WeatherReading
from app.schemas.analysis import (
    CriticalAnalysisSummary,
    InterpolationSurfaceResponse,
    MeasuredStationNode,
)

router = APIRouter(prefix="/api/analysis", tags=["RF-02, RF-06 y RF-07 Motor Matemático 3D"])


def terrain_mesh(db, size):
    raster = db.query(TerrainRaster).order_by(TerrainRaster.id.desc()).first()
    if raster:
        return raster.filename, resample_grid(raster.grid, size)
    return "Relieve de demostración", generate_terrain_mesh(grid_size=size)


def within_period(query, column, start, end):
    if start and end and start.timestamp() > end.timestamp():
        raise HTTPException(422, "El inicio debe ser anterior al fin")
    if start:
        query = query.filter(column >= start)
    if end:
        query = query.filter(column <= end)
    return query


@router.post("/terrain-3d/import")
async def import_dem(file: UploadFile = File(...), db: Session = Depends(get_db),
                     _=Depends(require_roles("administrador", "tecnico"))):
    raw = await file.read(12_000_001)
    if len(raw) > 12_000_000:
        raise HTTPException(413, "El archivo supera los 12 MB")
    try:
        grid = read_ascii_grid(raw)
    except (ValueError, UnicodeError, OverflowError) as exc:
        raise HTTPException(422, f"DEM inválido: {exc}") from exc
    name = (file.filename or "DEM importado")[-255:]
    db.add(TerrainRaster(filename=name, grid=grid))
    db.commit()
    return {"filename": name, "imported_cells": len(grid["z"]) * len(grid["z"][0])}


@router.get("/terrain-3d")
def get_terrain_3d(grid_size: int = Query(default=45, ge=15, le=100), db: Session = Depends(get_db)):
    """Entrega la superficie topográfica z = h(x, y) y estaciones superpuestas (RF-02)."""
    source, (grid_lon, grid_lat, elevation_z) = terrain_mesh(db, grid_size)
    stations = db.query(Station).filter(Station.is_active.is_(True)).all()
    return {
        "source": source,
        "grid_lon": grid_lon.tolist(),
        "grid_lat": grid_lat.tolist(),
        "elevation_z": elevation_z.tolist(),
        "stations": [
            {
                "id": s.id,
                "code": s.code,
                "name": s.name,
                "longitude": s.longitude,
                "latitude": s.latitude,
                "elevation_msnm": s.elevation_msnm,
            }
            for s in stations
        ],
    }


@router.get("/observed-stations", response_model=list[MeasuredStationNode])
def observed_stations(pollutant_code: str = "PM25", start_date: datetime | None = None,
                      end_date: datetime | None = None, db: Session = Depends(get_db)):
    stations = db.query(Station).filter(Station.is_active.is_(True)).all()
    measured_nodes: list[MeasuredStationNode] = []
    for st in stations:
        latest = (
            within_period(db.query(PollutantReading), PollutantReading.recorded_at, start_date, end_date)
            .filter_by(station_id=st.id, pollutant_code=pollutant_code)
            .order_by(PollutantReading.recorded_at.desc(), PollutantReading.id.desc())
            .first()
        )
        if latest:
            measured_nodes.append(
                MeasuredStationNode(
                    station_id=st.id,
                    code=st.code,
                    name=st.name,
                    longitude=st.longitude,
                    latitude=st.latitude,
                    elevation_msnm=st.elevation_msnm,
                    measured_value=latest.value,
                    is_measured=True,
                )
            )

    return measured_nodes


@router.get("/interpolation", response_model=InterpolationSurfaceResponse)
def get_pollution_interpolation(
    pollutant: str = Query(default="PM25"),
    method: Literal["idw", "kriging"] = Query(default="kriging"),
    grid_size: int = Query(default=45, ge=15, le=100),
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    idw_power: float = Query(default=2.0, ge=1.0, le=5.0),
    db: Session = Depends(get_db),
):
    """Calcula la superficie C(x, y) con IDW o Kriging, superponible sobre z = h(x, y) (RF-06 y RF-07)."""
    pollutant_code = pollutant.upper()
    threshold = db.query(PollutantThreshold).filter_by(pollutant_code=pollutant_code).first()
    unit = threshold.default_unit if threshold else "ug/m3"

    measured_nodes = observed_stations(pollutant_code, start_date, end_date, db)

    if len(measured_nodes) < 2:
        raise HTTPException(
            status_code=400,
            detail=f"Se requieren al menos 2 estaciones con mediciones de {pollutant_code} para interpolar",
        )

    lons = np.array([n.longitude for n in measured_nodes], dtype=float)
    lats = np.array([n.latitude for n in measured_nodes], dtype=float)
    vals = np.array([n.measured_value for n in measured_nodes], dtype=float)

    _, (grid_lon, grid_lat, elevation_z) = terrain_mesh(db, grid_size)

    if method == "kriging" and (len(vals) < 4 or np.std(vals) <= 1e-6):
        method = "idw"
    if method == "kriging":
        try:
            estimated_c = interpolate_kriging(lons, lats, vals, grid_lon, grid_lat)
            if not np.isfinite(estimated_c).all():
                method = "idw"
        except (ValueError, ArithmeticError, np.linalg.LinAlgError):
            method = "idw"
    if method == "idw":
        estimated_c = interpolate_idw(lons, lats, vals, grid_lon, grid_lat, power=idw_power)

    stats = analyze_scalar_field(grid_lon, grid_lat, estimated_c)

    return InterpolationSurfaceResponse(
        pollutant=pollutant_code,
        unit=unit,
        method=method,
        grid_lon=grid_lon.tolist(),
        grid_lat=grid_lat.tolist(),
        elevation_z=elevation_z.tolist(),
        estimated_concentration=estimated_c.tolist(),
        measured_stations=measured_nodes,
        critical_analysis=CriticalAnalysisSummary(**stats),
    )


@router.get("/wind-field")
def get_wind_vector_field(start_date: datetime | None = None, end_date: datetime | None = None, db: Session = Depends(get_db)):
    """Entrega vectores (u, v) del viento más reciente por estación (RF-05.7)."""
    stations = db.query(Station).filter(Station.is_active.is_(True)).all()
    vectors = []
    for st in stations:
        latest_w = (
            within_period(db.query(WeatherReading), WeatherReading.recorded_at, start_date, end_date)
            .filter_by(station_id=st.id)
            .order_by(WeatherReading.recorded_at.desc())
            .first()
        )
        if latest_w:
            u, v = wind_polar_to_cartesian(latest_w.wind_speed_ms, latest_w.wind_direction_deg)
            vectors.append(
                {
                    "station_code": st.code,
                    "station_name": st.name,
                    "longitude": st.longitude,
                    "latitude": st.latitude,
                    "temperature_c": latest_w.temperature_c,
                    "wind_speed_ms": latest_w.wind_speed_ms,
                    "wind_direction_deg": latest_w.wind_direction_deg,
                    "u": u,
                    "v": v,
                }
            )
    return vectors
