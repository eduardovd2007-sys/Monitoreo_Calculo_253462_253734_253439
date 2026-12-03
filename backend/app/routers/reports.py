"""Router RF-07.6, RF-07.7, RF-08 y RF-09 completo: Análisis Temporal y Reportes (Marco)."""
import csv
import io
from datetime import datetime
from typing import Literal

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import PollutantReading, PollutantThreshold, Station
from app.routers.measurements import classify_pollution_level
from app.schemas.domain import MultiPeriodCompareRequest

router = APIRouter(prefix="/api/reports", tags=["RF-08 y RF-09 Comparación Temporal y Reportes"])


@router.get("/temporal")
def temporal_aggregation(
    pollutant_code: str = Query(default="PM25"),
    granularity: Literal["day", "week", "month", "year"] = Query(default="day"),
    station_id: int | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """RF-08.1: Consulta mediciones agregadas por día, semana, mes o año (compatible SQLite y PostgreSQL)."""
    p_code = pollutant_code.strip().upper()
    query = db.query(PollutantReading).filter(PollutantReading.pollutant_code == p_code)
    if station_id is not None:
        query = query.filter(PollutantReading.station_id == station_id)
    if start_date is not None:
        query = query.filter(PollutantReading.recorded_at >= start_date)
    if end_date is not None:
        query = query.filter(PollutantReading.recorded_at <= end_date)

    rows = query.order_by(PollutantReading.recorded_at.asc()).all()
    if not rows:
        return {"pollutant_code": p_code, "granularity": granularity, "series": []}

    df = pd.DataFrame(
        [
            {
                "recorded_at": pd.to_datetime(r.recorded_at, utc=True),
                "value": float(r.value),
                "unit": r.unit,
            }
            for r in rows
        ]
    )

    if granularity == "day":
        df["bucket"] = df["recorded_at"].dt.strftime("%Y-%m-%d")
    elif granularity == "week":
        iso = df["recorded_at"].dt.isocalendar()
        df["bucket"] = iso["year"].astype(str) + "-W" + iso["week"].astype(str).str.zfill(2)
    elif granularity == "month":
        df["bucket"] = df["recorded_at"].dt.strftime("%Y-%m")
    else:
        df["bucket"] = df["recorded_at"].dt.strftime("%Y")

    grouped = (
        df.groupby("bucket", as_index=False)
        .agg(
            samples=("value", "count"),
            min_value=("value", "min"),
            max_value=("value", "max"),
            avg_value=("value", "mean"),
        )
        .sort_values("bucket")
    )

    unit = rows[0].unit
    return {
        "pollutant_code": p_code,
        "unit": unit,
        "granularity": granularity,
        "series": [
            {
                "period": str(row["bucket"]),
                "samples": int(row["samples"]),
                "min_value": round(float(row["min_value"]), 3),
                "max_value": round(float(row["max_value"]), 3),
                "avg_value": round(float(row["avg_value"]), 3),
            }
            for _, row in grouped.iterrows()
        ],
    }


@router.get("/compare-dates")
def compare_two_dates(
    pollutant_code: str = Query(default="PM25"),
    date_a_start: datetime = Query(...),
    date_a_end: datetime = Query(...),
    date_b_start: datetime = Query(...),
    date_b_end: datetime = Query(...),
    db: Session = Depends(get_db),
):
    """RF-08.2: Compara las concentraciones por estación entre dos ventanas de fechas."""
    p_code = pollutant_code.strip().upper()

    def query_window(start: datetime, end: datetime) -> dict[str, dict]:
        rows = (
            db.query(
                Station.code,
                Station.name,
                func.count(PollutantReading.id).label("samples"),
                func.min(PollutantReading.value).label("min_val"),
                func.avg(PollutantReading.value).label("avg_val"),
                func.max(PollutantReading.value).label("max_val"),
            )
            .join(PollutantReading, PollutantReading.station_id == Station.id)
            .filter(
                PollutantReading.pollutant_code == p_code,
                PollutantReading.recorded_at >= start,
                PollutantReading.recorded_at <= end,
            )
            .group_by(Station.id)
            .all()
        )
        return {
            r.code: {
                "code": r.code,
                "name": r.name,
                "samples": int(r.samples),
                "min_val": round(float(r.min_val), 3),
                "avg_val": round(float(r.avg_val), 3),
                "max_val": round(float(r.max_val), 3),
            }
            for r in rows
        }

    map_a = query_window(date_a_start, date_a_end)
    map_b = query_window(date_b_start, date_b_end)
    all_codes = sorted(set(map_a.keys()) | set(map_b.keys()))

    comparison = []
    for code in all_codes:
        a = map_a.get(code)
        b = map_b.get(code)
        delta_pct = None
        if a and b and a["avg_val"] > 0:
            delta_pct = round(((b["avg_val"] - a["avg_val"]) / a["avg_val"]) * 100.0, 2)
        comparison.append(
            {
                "station_code": code,
                "station_name": (b or a)["name"],
                "period_a": a,
                "period_b": b,
                "delta_avg_percent": delta_pct,
            }
        )

    return {
        "pollutant_code": p_code,
        "period_a": list(map_a.values()),
        "period_b": list(map_b.values()),
        "station_comparison": comparison,
    }


@router.post("/compare-periods")
def compare_multiple_periods(payload: MultiPeriodCompareRequest, db: Session = Depends(get_db)):
    """RF-08.2: Permite comparar dos o más fechas/periodos simultáneamente."""
    p_code = payload.pollutant_code.upper()
    results = []
    for period in payload.periods:
        q = db.query(
            func.count(PollutantReading.id).label("samples"),
            func.min(PollutantReading.value).label("min_value"),
            func.avg(PollutantReading.value).label("avg_value"),
            func.max(PollutantReading.value).label("max_value"),
        ).filter(
            PollutantReading.pollutant_code == p_code,
            PollutantReading.recorded_at >= period.start_date,
            PollutantReading.recorded_at <= period.end_date,
        )
        if payload.station_id is not None:
            q = q.filter(PollutantReading.station_id == payload.station_id)
        row = q.one()
        samples = int(row.samples or 0)
        results.append(
            {
                "label": period.label,
                "start_date": period.start_date,
                "end_date": period.end_date,
                "samples": samples,
                "min_value": round(float(row.min_value), 3) if samples else None,
                "avg_value": round(float(row.avg_value), 3) if samples else None,
                "max_value": round(float(row.max_value), 3) if samples else None,
            }
        )
    return {"pollutant_code": p_code, "station_id": payload.station_id, "periods": results}


@router.get("/by-pollutant")
def report_by_pollutant(
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """RF-07.7 y RF-09.1: Genera reporte integral de concentraciones y estación crítica por contaminante."""
    thresholds = {t.pollutant_code: t for t in db.query(PollutantThreshold).all()}
    stations_map = {s.id: s for s in db.query(Station).all()}

    report = []
    for code, th in sorted(thresholds.items()):
        q = db.query(PollutantReading).filter(PollutantReading.pollutant_code == code)
        if start_date:
            q = q.filter(PollutantReading.recorded_at >= start_date)
        if end_date:
            q = q.filter(PollutantReading.recorded_at <= end_date)
        readings = q.all()
        if not readings:
            continue

        values = [r.value for r in readings]
        peak_reading = max(readings, key=lambda r: r.value)
        peak_station = stations_map.get(peak_reading.station_id)

        report.append(
            {
                "pollutant_code": code,
                "display_name": th.display_name,
                "unit": th.default_unit,
                "samples": len(values),
                "min_value": round(min(values), 3),
                "max_value": round(max(values), 3),
                "avg_value": round(sum(values) / len(values), 3),
                "peak_risk_category": classify_pollution_level(peak_reading.value, th),
                "peak_station_code": peak_station.code if peak_station else None,
                "peak_station_name": peak_station.name if peak_station else None,
                "peak_recorded_at": peak_reading.recorded_at,
            }
        )
    return report


@router.get("/by-station")
def summary_by_station(
    pollutant_code: str = Query(default="PM25"),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """RF-07.6 y RF-09.2: Genera reporte y ranking de estaciones con mayores concentraciones."""
    p_code = pollutant_code.strip().upper()
    threshold = db.query(PollutantThreshold).filter_by(pollutant_code=p_code).first()

    q = (
        db.query(
            Station.id,
            Station.code,
            Station.name,
            Station.latitude,
            Station.longitude,
            Station.elevation_msnm,
            func.count(PollutantReading.id).label("samples"),
            func.min(PollutantReading.value).label("min_value"),
            func.max(PollutantReading.value).label("max_value"),
            func.avg(PollutantReading.value).label("avg_value"),
        )
        .join(PollutantReading, PollutantReading.station_id == Station.id)
        .filter(PollutantReading.pollutant_code == p_code)
    )
    if start_date:
        q = q.filter(PollutantReading.recorded_at >= start_date)
    if end_date:
        q = q.filter(PollutantReading.recorded_at <= end_date)

    rows = q.group_by(Station.id).order_by(func.max(PollutantReading.value).desc()).all()

    return [
        {
            "rank": idx,
            "station_id": r.id,
            "code": r.code,
            "name": r.name,
            "latitude": r.latitude,
            "longitude": r.longitude,
            "elevation_msnm": r.elevation_msnm,
            "pollutant_code": p_code,
            "unit": threshold.default_unit if threshold else "ug/m3",
            "samples": int(r.samples),
            "min_value": round(float(r.min_value), 3),
            "max_value": round(float(r.max_value), 3),
            "avg_value": round(float(r.avg_value), 3),
            "risk_category": classify_pollution_level(float(r.max_value), threshold),
        }
        for idx, r in enumerate(rows, start=1)
    ]


@router.get("/export-csv")
def export_report_csv(
    report_type: Literal["by-station", "by-pollutant", "by-zone"] = Query(default="by-station"),
    pollutant_code: str = Query(default="PM25"),
    db: Session = Depends(get_db),
):
    """RF-09: Descarga directa de reportes tabulares en formato CSV."""
    if report_type == "by-zone":
        data = report_by_zone(pollutant_code=pollutant_code, db=db)
    elif report_type == "by-station":
        data = summary_by_station(pollutant_code=pollutant_code, start_date=None, end_date=None, db=db)
    else:
        data = report_by_pollutant(start_date=None, end_date=None, db=db)
    if not data:
        raise HTTPException(status_code=404, detail="No hay datos suficientes para exportar el reporte")

    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=list(data[0].keys()))
    writer.writeheader()
    writer.writerows(data)
    buffer.seek(0)

    filename = f"reporte_{report_type}_{pollutant_code.upper()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/by-zone")
def report_by_zone(pollutant_code: str = "PM25", db: Session = Depends(get_db)):
    """Clasifica zonas por el máximo observado en estaciones dentro o en el borde."""
    from shapely.geometry import Point, Polygon
    from app.models.entities import StudyPolygon

    code = pollutant_code.strip().upper()
    threshold = db.query(PollutantThreshold).filter_by(pollutant_code=code).first()
    if not threshold:
        raise HTTPException(422, "Contaminante desconocido")
    stations = summary_by_station(pollutant_code=code, start_date=None, end_date=None, db=db)
    result = []
    for zone in db.query(StudyPolygon).order_by(StudyPolygon.id).all():
        area = Polygon(zone.geojson_coordinates)
        members = [s for s in stations if area.covers(Point(s["longitude"], s["latitude"]))]
        samples = sum(s["samples"] for s in members)
        peak = max(members, key=lambda s: s["max_value"]) if members else None
        result.append({
            "zone": zone.name, "zone_id": zone.id, "pollutant": code, "unit": threshold.default_unit,
            "stations": len(members), "samples": samples,
            "max_value": peak["max_value"] if peak else None,
            "peak_station": peak["name"] if peak else None,
            "risk": peak["risk_category"] if peak else "sin datos",
        })
    return sorted(result, key=lambda row: (row["max_value"] is None, -(row["max_value"] or 0)))
