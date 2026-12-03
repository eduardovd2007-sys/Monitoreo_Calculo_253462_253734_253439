"""Entidades ORM para RF-01, RF-03, RF-04, RF-05 y RF-10 (Responsable: Marco)."""
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="consulta")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class StudyPolygon(Base):
    __tablename__ = "study_polygons"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    geojson_coordinates = Column(JSON, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Station(Base):
    __tablename__ = "stations"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    location_reference = Column(String(200), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation_msnm = Column(Float, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    pollutant_readings = relationship("PollutantReading", back_populates="station", cascade="all, delete-orphan")
    weather_readings = relationship("WeatherReading", back_populates="station", cascade="all, delete-orphan")


class PollutantThreshold(Base):
    __tablename__ = "pollutant_thresholds"

    pollutant_code = Column(String(15), primary_key=True)
    display_name = Column(String(80), nullable=False)
    default_unit = Column(String(20), nullable=False)
    min_valid = Column(Float, nullable=False, default=0.0)
    max_valid = Column(Float, nullable=False)
    good_limit = Column(Float, nullable=False)
    moderate_limit = Column(Float, nullable=False)
    unhealthy_limit = Column(Float, nullable=False)
    critical_limit = Column(Float, nullable=False)


class PollutantReading(Base):
    __tablename__ = "pollutant_readings"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False)
    pollutant_code = Column(String(15), ForeignKey("pollutant_thresholds.pollutant_code"), nullable=False)
    value = Column(Float, nullable=False)
    unit = Column(String(20), nullable=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False)
    recorded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    station = relationship("Station", back_populates="pollutant_readings")


class WeatherReading(Base):
    __tablename__ = "weather_readings"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False)
    temperature_c = Column(Float, nullable=False)
    wind_speed_ms = Column(Float, nullable=False)
    wind_direction_deg = Column(Float, nullable=False)
    cardinal_direction = Column(String(10), nullable=True)
    recorded_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    station = relationship("Station", back_populates="weather_readings")


class TerrainRaster(Base):
    __tablename__ = "terrain_rasters"

    id = Column(Integer, primary_key=True)
    filename = Column(String(255), nullable=False)
    grid = Column(JSON, nullable=False)
