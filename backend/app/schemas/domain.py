"""Esquemas Pydantic completos del dominio operativo y validaciones RF-01 a RF-10 (Marco)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

RoleType = Literal["administrador", "tecnico", "analista", "consulta"]
PollutantType = Literal["PM25", "PM10", "NO2", "SO2", "CO", "O3"]
WindSpeedUnit = Literal["m/s", "km/h"]


# ============================================================================
# RF-10: USUARIOS, ROLES Y AUTENTICACIÓN
# ============================================================================
class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    role: RoleType = "consulta"


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    is_active: bool | None = None


class RoleUpdateRequest(BaseModel):
    role: RoleType


class PasswordChangeRequest(BaseModel):
    current_password: str | None = None
    new_password: str = Field(min_length=6, max_length=72)


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: RoleType
    is_active: bool
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ============================================================================
# RF-01 Y RF-03: INFORMACIÓN GEOGRÁFICA, POLÍGONOS Y ESTACIONES
# ============================================================================
class StationCreate(BaseModel):
    code: str = Field(min_length=2, max_length=20)
    name: str = Field(min_length=2, max_length=120)
    description: str | None = None
    location_reference: str | None = None
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    elevation_msnm: float = Field(ge=-500.0, le=6500.0)
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def normalize_code(cls, v: str) -> str:
        return v.strip().upper()


class StationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    location_reference: str | None = None
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    elevation_msnm: float | None = Field(default=None, ge=-500.0, le=6500.0)
    is_active: bool | None = None


class StationResponse(BaseModel):
    id: int
    code: str
    name: str
    description: str | None = None
    location_reference: str | None = None
    latitude: float
    longitude: float
    elevation_msnm: float
    is_active: bool
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class PolygonCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = None
    geojson_coordinates: list[list[float]] = Field(
        description="Lista de pares [longitud, latitud] que delimitan el polígono de estudio"
    )

    @field_validator("geojson_coordinates")
    @classmethod
    def validate_polygon_vertices(cls, coords: list[list[float]]) -> list[list[float]]:
        if len(coords) < 3:
            raise ValueError("Un polígono geográfico requiere al menos 3 vértices [lon, lat]")
        cleaned: list[list[float]] = []
        for pair in coords:
            if len(pair) != 2:
                raise ValueError("Cada vértice debe tener exactamente [longitud, latitud]")
            lon, lat = float(pair[0]), float(pair[1])
            if not (-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0):
                raise ValueError(f"Coordenada fuera de rango geográfico válido: [{lon}, {lat}]")
            cleaned.append([lon, lat])
        # Cierra el anillo poligonal si el último punto no coincide con el primero
        if cleaned[0] != cleaned[-1]:
            cleaned.append(cleaned[0])
        if len({(p[0], p[1]) for p in cleaned}) < 3:
            raise ValueError("El polígono debe contener al menos 3 ubicaciones distintas")
        return cleaned


class PolygonUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    geojson_coordinates: list[list[float]] | None = None

    @field_validator("geojson_coordinates")
    @classmethod
    def validate_optional_vertices(cls, coords: list[list[float]] | None) -> list[list[float]] | None:
        if coords is None:
            return None
        return PolygonCreate.validate_polygon_vertices(coords)


class PolygonResponse(BaseModel):
    id: int
    name: str
    description: str | None = None
    geojson_coordinates: list[list[float]]
    created_by: int | None = None
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# RF-04 Y RF-07.2: CONCENTRACIONES DE CONTAMINANTES Y UMBRALES
# ============================================================================
class ThresholdUpdate(BaseModel):
    display_name: str | None = None
    default_unit: Literal["ug/m3", "ppm"] | None = None
    min_valid: float | None = Field(default=None, ge=0.0)
    max_valid: float | None = Field(default=None, gt=0.0)
    good_limit: float | None = Field(default=None, gt=0.0)
    moderate_limit: float | None = Field(default=None, gt=0.0)
    unhealthy_limit: float | None = Field(default=None, gt=0.0)
    critical_limit: float | None = Field(default=None, gt=0.0)


class ThresholdResponse(BaseModel):
    pollutant_code: str
    display_name: str
    default_unit: str
    min_valid: float
    max_valid: float
    good_limit: float
    moderate_limit: float
    unhealthy_limit: float
    critical_limit: float

    model_config = ConfigDict(from_attributes=True)


class PollutantReadingCreate(BaseModel):
    station_id: int
    pollutant_code: PollutantType
    value: float = Field(ge=0.0)
    unit: Literal["ug/m3", "ppm"]
    recorded_at: datetime


class PollutantReadingUpdate(BaseModel):
    value: float | None = Field(default=None, ge=0.0)
    unit: Literal["ug/m3", "ppm"] | None = None
    recorded_at: datetime | None = None


class PollutantReadingResponse(BaseModel):
    id: int
    station_id: int
    pollutant_code: str
    value: float
    unit: str
    recorded_at: datetime
    recorded_by: int | None = None

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# RF-05: VARIABLES METEOROLÓGICAS
# ============================================================================
class WeatherReadingCreate(BaseModel):
    station_id: int
    temperature_c: float = Field(ge=-50.0, le=65.0)
    wind_speed: float | None = Field(default=None, ge=0.0, description="Velocidad en wind_speed_unit")
    wind_speed_ms: float | None = Field(default=None, ge=0.0, description="Alias directo en m/s")
    wind_speed_unit: WindSpeedUnit = "m/s"
    wind_direction_deg: float | None = Field(default=None, ge=0.0, le=360.0)
    cardinal_direction: str | None = None
    recorded_at: datetime


class WeatherReadingUpdate(BaseModel):
    temperature_c: float | None = Field(default=None, ge=-50.0, le=65.0)
    wind_speed_ms: float | None = Field(default=None, ge=0.0)
    wind_direction_deg: float | None = Field(default=None, ge=0.0, le=360.0)
    cardinal_direction: str | None = None
    recorded_at: datetime | None = None


class WeatherReadingResponse(BaseModel):
    id: int
    station_id: int
    temperature_c: float
    wind_speed_ms: float
    wind_direction_deg: float
    cardinal_direction: str | None = None
    recorded_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# RF-08: COMPARACIÓN MULTIPERIODO
# ============================================================================
class DateRangePeriod(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    start_date: datetime
    end_date: datetime


class MultiPeriodCompareRequest(BaseModel):
    pollutant_code: PollutantType = "PM25"
    station_id: int | None = None
    periods: list[DateRangePeriod] = Field(min_length=2)
