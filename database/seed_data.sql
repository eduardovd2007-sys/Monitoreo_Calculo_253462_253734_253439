-- ============================================================================
-- DATOS SEMILLA INICIALES PARA POSTGRESQL / AWS RDS (Responsable: Marco)
-- Contraseña real verificada (bcrypt) para los 4 usuarios: Admin123!
-- ============================================================================

INSERT INTO users (full_name, email, password_hash, role) VALUES
('Marco Administrador', 'admin@monitoreo.mx', '$2b$12$ljUjT0eAvAxDfVrUbbNsouUvS6d7fl7X9NCvBdbZj6lWOzYmmiRJ6', 'administrador'),
('Técnico Ambiental', 'tecnico@monitoreo.mx', '$2b$12$ljUjT0eAvAxDfVrUbbNsouUvS6d7fl7X9NCvBdbZj6lWOzYmmiRJ6', 'tecnico'),
('Daniel Analista', 'analista@monitoreo.mx', '$2b$12$ljUjT0eAvAxDfVrUbbNsouUvS6d7fl7X9NCvBdbZj6lWOzYmmiRJ6', 'analista'),
('Emiliano Consulta', 'consulta@monitoreo.mx', '$2b$12$ljUjT0eAvAxDfVrUbbNsouUvS6d7fl7X9NCvBdbZj6lWOzYmmiRJ6', 'consulta')
ON CONFLICT (email) DO NOTHING;

INSERT INTO pollutant_thresholds (pollutant_code, display_name, default_unit, min_valid, max_valid, good_limit, moderate_limit, unhealthy_limit, critical_limit) VALUES
('PM25', 'Material Particulado PM2.5', 'ug/m3', 0, 500, 15, 33, 55, 110),
('PM10', 'Material Particulado PM10', 'ug/m3', 0, 600, 45, 75, 155, 255),
('NO2', 'Dióxido de Nitrógeno (NO2)', 'ppm', 0, 2.0, 0.053, 0.100, 0.210, 0.360),
('SO2', 'Dióxido de Azufre (SO2)', 'ppm', 0, 1.5, 0.020, 0.075, 0.185, 0.304),
('CO', 'Monóxido de Carbono (CO)', 'ppm', 0, 50.0, 4.4, 9.4, 12.4, 15.4),
('O3', 'Ozono (O3)', 'ppm', 0, 0.6, 0.051, 0.070, 0.092, 0.114)
ON CONFLICT (pollutant_code) DO NOTHING;

INSERT INTO study_polygons (name, description, geojson_coordinates) VALUES
(
    'Zona Metropolitana del Valle de México',
    'Polígono regional de estudio para monitoreo atmosférico SINAICA',
    '[[-99.30, 19.25], [-98.98, 19.25], [-98.98, 19.56], [-99.30, 19.56], [-99.30, 19.25]]'::jsonb
);

INSERT INTO stations (code, name, description, location_reference, latitude, longitude, elevation_msnm, is_active) VALUES
('MER', 'Merced', 'Estación Centro-Oriente', 'Venustiano Carranza, CDMX', 19.4246, -99.1196, 2245, TRUE),
('TLA', 'Tlalnepantla', 'Zona Industrial Norte', 'Tlalnepantla, EdoMéx', 19.5291, -99.2046, 2311, TRUE),
('XAL', 'Xalostoc', 'Corredor Industrial Ecatepec', 'Ecatepec, EdoMéx', 19.5260, -99.0824, 2248, TRUE),
('PED', 'Pedregal', 'Zona Sur Residencial', 'Álvaro Obregón, CDMX', 19.3251, -99.2041, 2326, TRUE),
('CCA', 'Centro Ciencias Atmósfera', 'Ciudad Universitaria UNAM', 'Coyoacán, CDMX', 19.3262, -99.1761, 2280, TRUE),
('NEZ', 'Nezahualcóyotl', 'Zona Oriente Densa', 'Cd. Nezahualcóyotl, EdoMéx', 19.3937, -99.0282, 2235, TRUE),
('SFE', 'Santa Fe', 'Zona Poniente Alta Elevación', 'Cuajimalpa, CDMX', 19.3574, -99.2629, 2599, TRUE),
('AJM', 'Ajusco Medio', 'Ladera Sur Montañosa', 'Tlalpan, CDMX', 19.2721, -99.2077, 2619, TRUE),
('ACA', 'Santiago Acahualtepec', 'Zona Oriente Iztapalapa', 'Iztapalapa, CDMX', 19.3450, -99.0120, 2265, TRUE)
ON CONFLICT (code) DO NOTHING;

-- Serie Fecha A (21 Nov 2026) para comparativa temporal RF-08
INSERT INTO pollutant_readings (station_id, pollutant_code, value, unit, recorded_at) VALUES
(1, 'PM25', 45.2, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(2, 'PM25', 52.4, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(3, 'PM25', 66.0, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(4, 'PM25', 19.0, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(5, 'PM25', 23.2, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(6, 'PM25', 48.5, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(7, 'PM25', 15.1, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(8, 'PM25', 12.8, 'ug/m3', '2026-11-21T12:00:00-06:00'),
(9, 'PM25', 59.4, 'ug/m3', '2026-11-21T12:00:00-06:00');

-- Serie Fecha B Actual (28 Nov 2026) multicontaminante RF-04 y RF-06
INSERT INTO pollutant_readings (station_id, pollutant_code, value, unit, recorded_at) VALUES
(1, 'PM25', 58.4, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(2, 'PM25', 67.2, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(3, 'PM25', 84.5, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(4, 'PM25', 24.1, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(5, 'PM25', 29.8, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(6, 'PM25', 62.0, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(7, 'PM25', 19.5, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(8, 'PM25', 16.2, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(9, 'PM25', 76.8, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(1, 'PM10', 96.0, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(3, 'PM10', 142.0, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(9, 'PM10', 128.0, 'ug/m3', '2026-11-28T12:00:00-06:00'),
(1, 'O3', 0.084, 'ppm', '2026-11-28T12:00:00-06:00'),
(4, 'O3', 0.098, 'ppm', '2026-11-28T12:00:00-06:00'),
(5, 'O3', 0.091, 'ppm', '2026-11-28T12:00:00-06:00'),
(3, 'NO2', 0.115, 'ppm', '2026-11-28T12:00:00-06:00'),
(9, 'NO2', 0.081, 'ppm', '2026-11-28T12:00:00-06:00');

INSERT INTO weather_readings (station_id, temperature_c, wind_speed_ms, wind_direction_deg, cardinal_direction, recorded_at) VALUES
(1, 22.5, 3.2, 210, 'SSO', '2026-11-28T12:00:00-06:00'),
(2, 21.8, 4.1, 195, 'SSO', '2026-11-28T12:00:00-06:00'),
(3, 23.1, 4.8, 225, 'SO',  '2026-11-28T12:00:00-06:00'),
(4, 20.4, 2.5, 180, 'S',   '2026-11-28T12:00:00-06:00'),
(5, 21.0, 2.9, 190, 'S',   '2026-11-28T12:00:00-06:00'),
(6, 23.4, 3.7, 215, 'SO',  '2026-11-28T12:00:00-06:00'),
(7, 17.9, 5.4, 240, 'OSO', '2026-11-28T12:00:00-06:00'),
(8, 16.5, 5.1, 200, 'SSO', '2026-11-28T12:00:00-06:00'),
(9, 23.1, 3.7, 215, 'SO',  '2026-11-28T12:00:00-06:00');
