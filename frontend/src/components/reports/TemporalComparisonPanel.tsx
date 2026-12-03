/** RF-08, RF-05.7 y RF-09: Análisis Temporal, Comparativa de Fechas, Correlación y Ranking (Emiliano) */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, TrendingUp, Wind, Award } from 'lucide-react';
import {
  CompareDatesResponse,
  StationReportRow,
  TemporalAggregationResponse,
  WeatherCorrelationResponse,
} from '../../types/api';
import { apiDownloadFile, apiRequest } from '../../services/apiClient';

interface Props {
  pollutant: string;
}

const RISK_STYLES: Record<string, string> = {
  buena: 'bg-emerald-500/15 text-emerald-300',
  moderada: 'bg-yellow-500/15 text-yellow-300',
  danina_grupos_sensibles: 'bg-orange-500/15 text-orange-300',
  danina: 'bg-red-500/15 text-red-300',
  peligrosa: 'bg-purple-500/20 text-purple-300',
  sin_umbral: 'bg-slate-700 text-slate-300',
};

export const TemporalComparisonPanel: React.FC<Props> = ({ pollutant }) => {
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month' | 'year'>('day');
  const [temporal, setTemporal] = useState<TemporalAggregationResponse | null>(null);

  // Fechas por defecto alineadas con la semilla automática (hace 7 días vs hoy)
  const fmtDate = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  const [dateAStart, setDateAStart] = useState(() => fmtDate(-8));
  const [dateAEnd, setDateAEnd] = useState(() => fmtDate(-6));
  const [dateBStart, setDateBStart] = useState(() => fmtDate(-1));
  const [dateBEnd, setDateBEnd] = useState(() => fmtDate(1));
  const [comparison, setComparison] = useState<CompareDatesResponse | null>(null);

  const [correlation, setCorrelation] = useState<WeatherCorrelationResponse | null>(null);
  const [ranking, setRanking] = useState<StationReportRow[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const loadAnalytics = useCallback(async () => {
    try {
      setErrorMsg('');
      const [tempRes, compRes, corrRes, rankRes] = await Promise.all([
        apiRequest<TemporalAggregationResponse>(
          `/api/reports/temporal?pollutant_code=${pollutant}&granularity=${granularity}`
        ),
        apiRequest<CompareDatesResponse>(
          `/api/reports/compare-dates?pollutant_code=${pollutant}` +
            `&date_a_start=${dateAStart}T00:00:00Z&date_a_end=${dateAEnd}T23:59:59Z` +
            `&date_b_start=${dateBStart}T00:00:00Z&date_b_end=${dateBEnd}T23:59:59Z`
        ),
        apiRequest<WeatherCorrelationResponse>(
          `/api/weather/correlation?pollutant_code=${pollutant}`
        ),
        apiRequest<StationReportRow[]>(`/api/reports/by-station?pollutant_code=${pollutant}`),
      ]);
      setTemporal(tempRes);
      setComparison(compRes);
      setCorrelation(corrRes);
      setRanking(rankRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar análisis temporal');
    }
  }, [pollutant, granularity, dateAStart, dateAEnd, dateBStart, dateBEnd]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const barData =
    comparison?.station_comparison.map((row) => ({
      station: row.station_code,
      periodoA: row.period_a?.avg_val ?? 0,
      periodoB: row.period_b?.avg_val ?? 0,
      delta: row.delta_avg_percent,
    })) || [];

  const handleExportCsv = async (type: 'by-station' | 'by-pollutant') => {
    try {
      await apiDownloadFile(
        `/api/reports/export-csv?report_type=${type}&pollutant_code=${pollutant}`,
        `reporte_${type}_${pollutant}.csv`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al descargar CSV');
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Comparativa entre dos fechas (RF-08.2) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              Comparativa Multiperiodo por Estación ({pollutant}) — RF-08.2
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Periodo A:</span>
            <input
              type="date"
              value={dateAStart}
              onChange={(e) => setDateAStart(e.target.value)}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white"
            />
            <span className="text-slate-500">a</span>
            <input
              type="date"
              value={dateAEnd}
              onChange={(e) => setDateAEnd(e.target.value)}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white"
            />
            <span className="text-slate-400 ml-2">Periodo B:</span>
            <input
              type="date"
              value={dateBStart}
              onChange={(e) => setDateBStart(e.target.value)}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white"
            />
            <span className="text-slate-500">a</span>
            <input
              type="date"
              value={dateBEnd}
              onChange={(e) => setDateBEnd(e.target.value)}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white"
            />
          </div>
        </div>

        <div className="h-[290px] w-full">
          {barData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No hay mediciones de {pollutant} en las ventanas seleccionadas.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="station" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#f8fafc',
                  }}
                  labelStyle={{ color: '#38bdf8', fontWeight: 600 }}
                  itemStyle={{ color: '#f8fafc' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="periodoA" name="Periodo A (Prom.)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="periodoB" name="Periodo B (Prom.)" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Serie Temporal y Correlación Meteorológica */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                Evolución Temporal ({pollutant}) — RF-08.1
              </h3>
            </div>
            <select
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as 'day' | 'week' | 'month' | 'year')}
              className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs text-white"
            >
              <option value="day">Por Día</option>
              <option value="week">Por Semana</option>
              <option value="month">Por Mes</option>
              <option value="year">Por Año</option>
            </select>
          </div>

          <div className="h-[250px] w-full">
            {!temporal?.series.length ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sin serie temporal disponible para {pollutant}.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={temporal.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#f8fafc',
                    }}
                    labelStyle={{ color: '#38bdf8', fontWeight: 600 }}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="max_value" name="Máximo" stroke="#ef4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="avg_value" name="Promedio" stroke="#38bdf8" strokeWidth={2} />
                  <Line type="monotone" dataKey="min_value" name="Mínimo" stroke="#22c55e" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Correlación Clima vs Concentración */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wind className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">
                Correlación Viento / Temp. vs. {pollutant} (RF-05.7)
              </h3>
            </div>
            {correlation && (
              <div className="flex gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                  r(Temp): {correlation.pearson_temp_vs_concentration ?? 'N/A'}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300">
                  r(Viento): {correlation.pearson_wind_speed_vs_concentration ?? 'N/A'}
                </span>
              </div>
            )}
          </div>

          <div className="h-[250px] w-full">
            {!correlation?.records.length ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No hay registros meteorológicos emparejados para {pollutant}.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    type="number"
                    dataKey="wind_speed_ms"
                    name="Viento"
                    unit=" m/s"
                    stroke="#94a3b8"
                    fontSize={11}
                  />
                  <YAxis
                    type="number"
                    dataKey="pollutant_value"
                    name={pollutant}
                    stroke="#94a3b8"
                    fontSize={11}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#f8fafc',
                    }}
                    labelStyle={{ color: '#38bdf8', fontWeight: 600 }}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Scatter name="Observaciones" data={correlation.records} fill="#22d3ee" />
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Ranking de Estaciones Críticas + Exportación CSV */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">
              Ranking de Estaciones con Mayores Concentraciones ({pollutant}) — RF-07.6 / RF-09.2
            </h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleExportCsv('by-station')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 font-medium flex items-center gap-1.5 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> CSV por Estación
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv('by-pollutant')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 font-medium flex items-center gap-1.5 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> CSV Multicontaminante
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Estación</th>
                <th className="px-4 py-2.5">Muestras</th>
                <th className="px-4 py-2.5">Mín</th>
                <th className="px-4 py-2.5">Promedio</th>
                <th className="px-4 py-2.5">Máximo</th>
                <th className="px-4 py-2.5">Nivel de Riesgo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {ranking.map((row) => (
                <tr key={row.station_id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-bold text-slate-300">#{row.rank}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-mono font-bold text-sky-400 mr-1.5">{row.code}</span>
                    <span className="text-white">{row.name}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{row.samples}</td>
                  <td className="px-4 py-2.5 text-slate-300">
                    {row.min_value} {row.unit}
                  </td>
                  <td className="px-4 py-2.5 text-slate-200 font-medium">
                    {row.avg_value} {row.unit}
                  </td>
                  <td className="px-4 py-2.5 font-bold text-amber-300">
                    {row.max_value} {row.unit}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        RISK_STYLES[row.risk_category] || RISK_STYLES.sin_umbral
                      }`}
                    >
                      {row.risk_category.replace(/_/g, ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
