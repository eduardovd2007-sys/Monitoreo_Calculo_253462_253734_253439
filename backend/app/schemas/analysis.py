"""Esquemas Pydantic de salida para modelos 3D, interpolación y zonas críticas (Daniel)."""
from pydantic import BaseModel


class MeasuredStationNode(BaseModel):
    station_id: int
    code: str
    name: str
    longitude: float
    latitude: float
    elevation_msnm: float
    measured_value: float
    is_measured: bool = True


class CriticalAnalysisSummary(BaseModel):
    max_value: float
    min_value: float
    arithmetic_mean: float
    spatial_mean_integral: float
    hotspot_lon: float
    hotspot_lat: float
    max_gradient_magnitude: float


class InterpolationSurfaceResponse(BaseModel):
    pollutant: str
    unit: str
    method: str
    grid_lon: list[list[float]]
    grid_lat: list[list[float]]
    elevation_z: list[list[float]]
    estimated_concentration: list[list[float]]
    measured_stations: list[MeasuredStationNode]
    critical_analysis: CriticalAnalysisSummary
