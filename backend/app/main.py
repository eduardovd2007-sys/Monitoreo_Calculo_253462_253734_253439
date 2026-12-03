"""Punto de entrada principal FastAPI: integra los routers de Marco y Daniel."""
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.entities import (
    PollutantReading,
    PollutantThreshold,
    Station,
    StudyPolygon,
    User,
    WeatherReading,
)
from app.routers import analysis, auth, measurements, reports, stations, weather


def seed_initial_data_if_empty() -> None:
    """Inicializa usuarios de los 4 roles, umbrales, polígono y series históricas SINAICA si la BD está vacía."""
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            demo_pw = hash_password("Admin123!")
            db.add_all(
                [
                    User(full_name="Marco Administrador", email="admin@monitoreo.mx", password_hash=demo_pw, role="administrador"),
                    User(full_name="Técnico Ambiental", email="tecnico@monitoreo.mx", password_hash=demo_pw, role="tecnico"),
                    User(full_name="Daniel Analista", email="analista@monitoreo.mx", password_hash=demo_pw, role="analista"),
                    User(full_name="Emiliano Consulta", email="consulta@monitoreo.mx", password_hash=demo_pw, role="consulta"),
                ]
            )
            db.commit()

        if db.query(PollutantThreshold).count() == 0:
            db.add_all(
                [
                    PollutantThreshold(pollutant_code="PM25", display_name="Material Particulado PM2.5", default_unit="ug/m3", min_valid=0, max_valid=500, good_limit=15, moderate_limit=33, unhealthy_limit=55, critical_limit=110),
                    PollutantThreshold(pollutant_code="PM10", display_name="Material Particulado PM10", default_unit="ug/m3", min_valid=0, max_valid=600, good_limit=45, moderate_limit=75, unhealthy_limit=155, critical_limit=255),
                    PollutantThreshold(pollutant_code="NO2", display_name="Dióxido de Nitrógeno (NO2)", default_unit="ppm", min_valid=0, max_valid=2.0, good_limit=0.053, moderate_limit=0.100, unhealthy_limit=0.210, critical_limit=0.360),
                    PollutantThreshold(pollutant_code="SO2", display_name="Dióxido de Azufre (SO2)", default_unit="ppm", min_valid=0, max_valid=1.5, good_limit=0.020, moderate_limit=0.075, unhealthy_limit=0.185, critical_limit=0.304),
                    PollutantThreshold(pollutant_code="CO", display_name="Monóxido de Carbono (CO)", default_unit="ppm", min_valid=0, max_valid=50.0, good_limit=4.4, moderate_limit=9.4, unhealthy_limit=12.4, critical_limit=15.4),
                    PollutantThreshold(pollutant_code="O3", display_name="Ozono (O3)", default_unit="ppm", min_valid=0, max_valid=0.6, good_limit=0.051, moderate_limit=0.070, unhealthy_limit=0.092, critical_limit=0.114),
                ]
            )
            db.commit()

        if db.query(StudyPolygon).count() == 0:
            db.add(
                StudyPolygon(
                    name="Zona Metropolitana del Valle de México",
                    description="Polígono principal de monitoreo atmosférico SINAICA",
                    geojson_coordinates=[
                        [-99.30, 19.25],
                        [-98.98, 19.25],
                        [-98.98, 19.56],
                        [-99.30, 19.56],
                        [-99.30, 19.25],
                    ],
                )
            )
            db.commit()

        if db.query(Station).count() == 0:
            demo_stations = [
                ("MER", "Merced", "Venustiano Carranza, CDMX", 19.4246, -99.1196, 2245, 58.4, 96.0, 0.084, 0.072, 22.5, 3.2, 210, "SSO"),
                ("TLA", "Tlalnepantla", "Tlalnepantla, EdoMéx", 19.5291, -99.2046, 2311, 67.2, 112.0, 0.068, 0.095, 21.8, 4.1, 195, "SSO"),
                ("XAL", "Xalostoc", "Ecatepec, EdoMéx", 19.5260, -99.0824, 2248, 84.5, 142.0, 0.055, 0.115, 23.1, 4.8, 225, "SO"),
                ("PED", "Pedregal", "Álvaro Obregón, CDMX", 19.3251, -99.2041, 2326, 24.1, 41.0, 0.098, 0.038, 20.4, 2.5, 180, "S"),
                ("CCA", "Ciencias Atmósfera UNAM", "Coyoacán, CDMX", 19.3262, -99.1761, 2280, 29.8, 48.2, 0.091, 0.044, 21.0, 2.9, 190, "S"),
                ("NEZ", "Nezahualcóyotl", "Cd. Nezahualcóyotl, EdoMéx", 19.3937, -99.0282, 2235, 62.0, 108.4, 0.061, 0.088, 23.4, 3.7, 215, "SO"),
                ("SFE", "Santa Fe", "Cuajimalpa, CDMX", 19.3574, -99.2629, 2599, 19.5, 33.1, 0.079, 0.031, 17.9, 5.4, 240, "OSO"),
                ("AJM", "Ajusco Medio", "Tlalpan, CDMX", 19.2721, -99.2077, 2619, 16.2, 28.4, 0.086, 0.022, 16.5, 5.1, 200, "SSO"),
                ("ACA", "Santiago Acahualtepec", "Iztapalapa Oriente, CDMX", 19.3450, -99.0120, 2265, 76.8, 128.0, 0.078, 0.081, 23.1, 3.7, 215, "SO"),
            ]
            now = datetime.now(timezone.utc)
            prev_week = now - timedelta(days=7)

            for code, name, loc, lat, lon, elev, pm25, pm10, o3, no2, temp, wspd, wdir, card in demo_stations:
                st = Station(code=code, name=name, location_reference=loc, latitude=lat, longitude=lon, elevation_msnm=elev)
                db.add(st)
                db.flush()

                # Lecturas actuales + lecturas de hace 7 días para alimentar comparativas temporales (RF-08)
                for ts, factor in [(prev_week, 0.78), (now, 1.0)]:
                    db.add_all(
                        [
                            PollutantReading(station_id=st.id, pollutant_code="PM25", value=round(pm25 * factor, 2), unit="ug/m3", recorded_at=ts),
                            PollutantReading(station_id=st.id, pollutant_code="PM10", value=round(pm10 * factor, 2), unit="ug/m3", recorded_at=ts),
                            PollutantReading(station_id=st.id, pollutant_code="O3", value=round(o3 * factor, 4), unit="ppm", recorded_at=ts),
                            PollutantReading(station_id=st.id, pollutant_code="NO2", value=round(no2 * factor, 4), unit="ppm", recorded_at=ts),
                            WeatherReading(
                                station_id=st.id,
                                temperature_c=round(temp - (1.2 if factor < 1 else 0.0), 1),
                                wind_speed_ms=wspd,
                                wind_direction_deg=wdir,
                                cardinal_direction=card,
                                recorded_at=ts,
                            ),
                        ]
                    )
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_initial_data_if_empty()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.1.0",
    description="Plataforma Geoespacial 2D/3D — Proyecto Cálculo de Varias Variables",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(stations.router)
app.include_router(measurements.router)
app.include_router(weather.router)
app.include_router(reports.router)
app.include_router(analysis.router)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": settings.PROJECT_NAME}
