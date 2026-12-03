-- ============================================================================
-- ESQUEMA POSTGRESQL: SISTEMA DE MONITOREO DE CONTAMINACIÓN DEL AIRE
-- Responsable: Marco (RF-01, RF-03, RF-04, RF-05, RF-08, RF-09, RF-10)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('administrador', 'tecnico', 'analista', 'consulta')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_polygons (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    geojson_coordinates JSONB NOT NULL, -- Lista de vértices [[lon, lat], ...] cerrando el polígono
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stations (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    location_reference VARCHAR(200),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90.0 AND 90.0),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180.0 AND 180.0),
    elevation_msnm DOUBLE PRECISION NOT NULL CHECK (elevation_msnm BETWEEN -500.0 AND 6500.0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pollutant_thresholds (
    pollutant_code VARCHAR(15) PRIMARY KEY, -- PM25, PM10, NO2, SO2, CO, O3
    display_name VARCHAR(80) NOT NULL,
    default_unit VARCHAR(20) NOT NULL,      -- ug/m3 o ppm
    min_valid DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    max_valid DOUBLE PRECISION NOT NULL,
    good_limit DOUBLE PRECISION NOT NULL,
    moderate_limit DOUBLE PRECISION NOT NULL,
    unhealthy_limit DOUBLE PRECISION NOT NULL,
    critical_limit DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS pollutant_readings (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    pollutant_code VARCHAR(15) NOT NULL REFERENCES pollutant_thresholds(pollutant_code),
    value DOUBLE PRECISION NOT NULL CHECK (value >= 0.0),
    unit VARCHAR(20) NOT NULL,
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_readings_station_time ON pollutant_readings(station_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_readings_pollutant_time ON pollutant_readings(pollutant_code, recorded_at DESC);

CREATE TABLE IF NOT EXISTS weather_readings (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    temperature_c DOUBLE PRECISION NOT NULL,
    wind_speed_ms DOUBLE PRECISION NOT NULL CHECK (wind_speed_ms >= 0.0),
    wind_direction_deg DOUBLE PRECISION NOT NULL CHECK (wind_direction_deg >= 0.0 AND wind_direction_deg <= 360.0),
    cardinal_direction VARCHAR(10),
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_weather_station_time ON weather_readings(station_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS terrain_rasters (
    id SERIAL PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    grid JSON NOT NULL
);
