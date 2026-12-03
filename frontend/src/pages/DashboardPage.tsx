/** Panel Principal Integrado 2D + 3D + Análisis Temporal + Gestión + RBAC (Emiliano) */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Database,
  Globe2,
  LogOut,
  RefreshCw,
  Shield,
  Wind,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import {
  InterpolationSurfaceResponse,
  PollutantThreshold,
  Station,
  StudyPolygon, TerrainData, MeasuredStationNode,
  WindVectorNode,
} from '../types/api';
import { PollutionMap2D } from '../components/map2d/PollutionMap2D';
import { TerrainViewer3D } from '../components/terrain3d/TerrainViewer3D';
import { PdfExporter } from '../components/reports/PdfExporter';
import { TemporalComparisonPanel } from '../components/reports/TemporalComparisonPanel';
import { DataManagementPanel } from '../components/forms/DataManagementPanel';
import { StationHistory } from '../components/forms/StationHistory';
import { ZoneReport } from '../components/reports/ZoneReport';
import { AdminPanel } from '../components/admin/AdminPanel';

type TabKey = 'maps' | 'temporal' | 'data' | 'admin';

const ROLE_BADGE_COLORS: Record<string, string> = {
  administrador: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  tecnico: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  analista: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  consulta: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

export const DashboardPage: React.FC = () => {
  const { user, logout, hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('maps');
  const [pollutant, setPollutant] = useState('PM25');
  const [method, setMethod] = useState<'kriging' | 'idw'>('kriging');
  const [gridSize, setGridSize] = useState<number>(40);

  const [observed, setObserved] = useState<MeasuredStationNode[]>([]);
  const [terrain, setTerrain] = useState<TerrainData | null>(null);
  const [period, setPeriod] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const revision = useRef(0);
  const [surfaceData, setSurfaceData] = useState<InterpolationSurfaceResponse | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [polygons, setPolygons] = useState<StudyPolygon[]>([]);
  const [windVectors, setWindVectors] = useState<WindVectorNode[]>([]);
  const [thresholds, setThresholds] = useState<PollutantThreshold[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canManageData = hasRole('administrador', 'tecnico');
  const canDrawPolygon = hasRole('administrador', 'analista', 'tecnico');
  const canDeletePolygon = hasRole('administrador', 'analista');
  const isAdmin = hasRole('administrador');

  const loadAllData = useCallback(async () => {
    const id = ++revision.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const [stRes, polyRes, windRes, thRes, terrainRes] = await Promise.all([
        apiRequest<Station[]>('/api/stations'),
        apiRequest<StudyPolygon[]>('/api/stations/polygons'),
        apiRequest<WindVectorNode[]>(`/api/analysis/wind-field?${period}`).catch(() => []),
        apiRequest<PollutantThreshold[]>('/api/measurements/thresholds').catch(() => []),
        apiRequest<TerrainData>(`/api/analysis/terrain-3d?grid_size=${gridSize}`),
      ]);
      if (id !== revision.current) return;
      setSurfaceData(null);
      setObserved([]);
      setTerrain(terrainRes);
      setStations(stRes);
      setPolygons(polyRes);
      setWindVectors(windRes);
      setThresholds(thRes);

      try {
        const surfRes = await apiRequest<InterpolationSurfaceResponse>(
          `/api/analysis/interpolation?pollutant=${pollutant}&method=${method}&grid_size=${gridSize}&${period}`
        );
        if (id === revision.current) setSurfaceData(surfRes);
      } catch (interpErr) {
        if (id !== revision.current) return;
        const points = await apiRequest<MeasuredStationNode[]>(`/api/analysis/observed-stations?pollutant_code=${pollutant}&${period}`).catch(() => []);
        if (id !== revision.current) return;
        setObserved(points);
        setSurfaceData(null);
        setErrorMsg(
          interpErr instanceof Error
            ? interpErr.message
            : 'No hay suficientes estaciones con mediciones para interpolar este contaminante.'
        );
      }
    } catch (err) {
      if (id !== revision.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Error de conexión con la API');
    } finally {
      if (id === revision.current) setLoading(false);
    }
  }, [pollutant, method, gridSize, period]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const activeThreshold = thresholds.find((t) => t.pollutant_code === pollutant);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Navbar superior */}
      <header className="sticky top-0 z-30 bg-slate-900/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
                Sistema de Monitoreo de Contaminación del Aire
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>{user?.full_name}</span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${
                    ROLE_BADGE_COLORS[user?.role || 'consulta']
                  }`}
                >
                  {user?.role}
                </span>
              </div>
            </div>
          </div>

          {/* Controles globales */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pollutant}
              onChange={(e) => setPollutant(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              title="Seleccionar contaminante"
            >
              <option value="PM25">PM2.5</option>
              <option value="PM10">PM10</option>
              <option value="O3">Ozono (O3)</option>
              <option value="NO2">NO2</option>
              <option value="SO2">SO2</option>
              <option value="CO">CO</option>
            </select>

            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'kriging' | 'idw')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              title="Método de interpolación espacial"
            >
              <option value="kriging">Ordinary Kriging</option>
              <option value="idw">IDW (Distancia Inversa)</option>
            </select>

            <select
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              title="Resolución de malla 3D"
            >
              <option value={25}>Malla 25×25</option>
              <option value={40}>Malla 40×40</option>
              <option value={55}>Malla 55×55</option>
            </select>

            <button
              type="button"
              onClick={loadAllData}
              disabled={loading}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
              title="Recargar datos"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            </button>

            <PdfExporter
              targetElementId="capture-area"
              reportTitle={`Reporte_${pollutant}_${method}`}
              surfaceData={surfaceData}
              generatedBy={`${user?.full_name} (${user?.role})`}
            />

            <button
              type="button"
              onClick={logout}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/60 border border-slate-700 text-xs text-slate-200 flex items-center gap-1 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>

        {/* Pestañas de navegación por rol (RF-10) */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto border-t border-slate-800/70">
          <button
            type="button"
            onClick={() => setActiveTab('maps')}
            className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              activeTab === 'maps'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe2 className="w-4 h-4" />
            Mapa 2D y Visor 3D
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('temporal')}
            className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
              activeTab === 'temporal'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Análisis Temporal y Reportes
          </button>

          {canManageData && (
            <button
              type="button"
              onClick={() => setActiveTab('data')}
              className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
                activeTab === 'data'
                  ? 'border-sky-500 text-sky-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Database className="w-4 h-4" />
              Datos y Carga Masiva
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'border-sky-500 text-sky-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Shield className="w-4 h-4" />
              Administración (RBAC y Umbrales)
            </button>
          )}
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
            <Activity className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Pestaña 1: Mapa 2D + Visor 3D + KPIs de Cálculo Multivariable */}
        {activeTab === 'maps' && (
          <>
            <form className="audit-panel" onSubmit={e => {
              e.preventDefault();
              const query = new URLSearchParams();
              if (start) query.set('start_date', new Date(start).toISOString());
              if (end) query.set('end_date', new Date(end).toISOString());
              setPeriod(query.toString());
            }}>
              <strong>Periodo del mapa</strong>
              <label>Desde <input type="datetime-local" value={start} max={end || undefined} onChange={e => setStart(e.target.value)} /></label>
              <label>Hasta <input type="datetime-local" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} /></label>
              <button>Aplicar</button>
              <button type="button" onClick={() => {setStart(''); setEnd(''); setPeriod('');}}>Últimas lecturas</button>
              <small>Última medición de cada estación dentro del intervalo · hora local.</small>
            </form>
            {surfaceData && (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Máximo Global C(x, y)
                  </div>
                  <div className="text-2xl font-bold text-red-400 mt-1">
                    {surfaceData.critical_analysis.max_value}{' '}
                    <span className="text-sm font-normal text-slate-400">{surfaceData.unit}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Mínimo: {surfaceData.critical_analysis.min_value} {surfaceData.unit}
                  </div>
                </div>

                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Promedio Integral ∬ C dA / Área
                  </div>
                  <div className="text-2xl font-bold text-sky-400 mt-1">
                    {surfaceData.critical_analysis.spatial_mean_integral}{' '}
                    <span className="text-sm font-normal text-slate-400">{surfaceData.unit}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Media aritmética malla: {surfaceData.critical_analysis.arithmetic_mean}
                  </div>
                </div>

                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Magnitud Máx. Gradiente ‖∇C‖
                  </div>
                  <div className="text-2xl font-bold text-amber-400 mt-1">
                    {surfaceData.critical_analysis.max_gradient_magnitude}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Tasa de cambio espacial más brusca
                  </div>
                </div>

                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Coordenada Punto Crítico
                  </div>
                  <div className="text-base font-bold text-white font-mono mt-2">
                    ({surfaceData.critical_analysis.hotspot_lat},{' '}
                    {surfaceData.critical_analysis.hotspot_lon})
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {surfaceData.measured_stations.length} estaciones reales ·{' '}
                    {surfaceData.method.toUpperCase()}
                  </div>
                </div>
              </section>
            )}

            <div id="capture-area" className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <PollutionMap2D
                observed={surfaceData?.measured_stations ?? observed}
                terrain={terrain}
                surfaceData={surfaceData}
                stations={stations}
                polygons={polygons}
                windVectors={windVectors}
                threshold={activeThreshold}
                canDrawPolygon={canDrawPolygon}
                canDeletePolygon={canDeletePolygon}
                onPolygonsChanged={loadAllData}
              />
              <TerrainViewer3D terrain={terrain} surfaceData={surfaceData} />
            </div>
          </>
        )}

        {/* Pestaña 2: Análisis Temporal, Correlación y Ranking */}
        {activeTab === 'temporal' && <><TemporalComparisonPanel pollutant={pollutant} /><ZoneReport pollutant={pollutant} /><StationHistory stations={stations} canEdit={canManageData} onChange={loadAllData} /></>}

        {/* Pestaña 3: Registro Manual y Carga Masiva (Admin / Técnico) */}
        {activeTab === 'data' && canManageData && (
          <DataManagementPanel
            stations={stations}
            thresholds={thresholds}
            isAdmin={isAdmin}
            onDataChanged={loadAllData}
          />
        )}

        {/* Pestaña 4: Administración de Usuarios, Roles y Umbrales (Solo Admin) */}
        {activeTab === 'admin' && isAdmin && user && (
          <AdminPanel
            currentUserId={user.id}
            thresholds={thresholds}
            onThresholdsUpdated={loadAllData}
          />
        )}
      </main>
    </div>
  );
};
