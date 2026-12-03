/** RF-01, RF-03, RF-05, RF-06, RF-07: Mapa 2D Interactivo con Capa de Calor, Polígonos y Viento (Emiliano) */
import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleMarker, Marker,
  ImageOverlay,
  MapContainer,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMapEvents, useMap,
} from 'react-leaflet';
import { divIcon, Marker as LeafletMarker } from 'leaflet';
import { Layers, PenTool, Trash2, Check, X, Wind, Flame, MapPin } from 'lucide-react';
import {
  InterpolationSurfaceResponse,
  PollutantThreshold,
  Station,
  StudyPolygon,
  WindVectorNode, TerrainData, MeasuredStationNode,
} from '../../types/api';
import { apiRequest } from '../../services/apiClient';

interface Props {
  terrain: TerrainData | null;
  observed: MeasuredStationNode[];
  surfaceData: InterpolationSurfaceResponse | null;
  stations: Station[];
  polygons: StudyPolygon[];
  windVectors: WindVectorNode[];
  threshold?: PollutantThreshold;
  canDrawPolygon: boolean;
  canDeletePolygon: boolean;
  onPolygonsChanged: () => void;
}

/** Convierte un valor normalizado [0, 1] a color RGBA estilo escala térmica ambiental */
function valueToRgba(t: number): [number, number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.25) {
    const k = clamped / 0.25;
    return [Math.round(34 + (234 - 34) * k), Math.round(197 + (179 - 197) * k), Math.round(94 * (1 - k)), 195];
  }
  if (clamped < 0.55) {
    const k = (clamped - 0.25) / 0.3;
    return [Math.round(234 + (249 - 234) * k), Math.round(179 - (179 - 115) * k), Math.round(8 + (22 - 8) * k), 210];
  }
  if (clamped < 0.8) {
    const k = (clamped - 0.55) / 0.25;
    return [Math.round(249 - (249 - 239) * k), Math.round(115 - (115 - 68) * k), Math.round(22 + (68 - 22) * k), 225];
  }
  const k = (clamped - 0.8) / 0.2;
  return [Math.round(239 - (239 - 147) * k), Math.round(68 - (68 - 51) * k), Math.round(68 + (234 - 68) * k), 235];
}

function getStationColor(val: number, threshold?: PollutantThreshold): string {
  if (!threshold) {
    return val > 55 ? '#ef4444' : val > 33 ? '#f59e0b' : '#22c55e';
  }
  if (val <= threshold.good_limit) return '#22c55e';
  if (val <= threshold.moderate_limit) return '#eab308';
  if (val <= threshold.unhealthy_limit) return '#f97316';
  if (val <= threshold.critical_limit) return '#ef4444';
  return '#9333ea';
}

function FrameTerrain({terrain}: {terrain: TerrainData | null}) {
  const map = useMap();
  const west = terrain?.grid_lon[0][0];
  const south = terrain?.grid_lat[0][0];
  const east = terrain?.grid_lon[0].slice(-1)[0];
  const north = terrain?.grid_lat.slice(-1)[0][0];
  useEffect(() => {
    if (west !== undefined && south !== undefined && east !== undefined && north !== undefined)
      map.fitBounds([[south,west],[north,east]]);
  }, [map, west, south, east, north]);
  return null;
}

const PolygonClickCapture: React.FC<{
  active: boolean;
  onAddPoint: (lat: number, lon: number) => void;
}> = ({ active, onAddPoint }) => {
  useMapEvents({
    click(e) {
      if (active) {
        onAddPoint(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    },
  });
  return null;
};

export const PollutionMap2D: React.FC<Props> = ({
  surfaceData, terrain, observed,
  stations,
  polygons,
  windVectors,
  threshold,
  canDrawPolygon,
  canDeletePolygon,
  onPolygonsChanged,
}) => {
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.58);
  const [showWind, setShowWind] = useState(true);
  const [showPolygons, setShowPolygons] = useState(true);
  const [showInactive, setShowInactive] = useState(true);

  // Estado para dibujo interactivo de polígonos (RF-01.5)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [drawingMode, setDrawingMode] = useState(false);
  const [draftPoints, setDraftPoints] = useState<[number, number][]>([]); // [lat, lon]
  const [polyName, setPolyName] = useState('');
  const [polyDesc, setPolyDesc] = useState('');
  const [polyMsg, setPolyMsg] = useState('');
  const [insideCountMap, setInsideCountMap] = useState<Record<number, string[]>>({});

  // Genera DataURL de la capa de calor continua a partir de la malla interpolada
  const heatmapLayer = useMemo(() => {
    if (!surfaceData || !surfaceData.estimated_concentration.length) return null;
    const grid = surfaceData.estimated_concentration;
    const lats = surfaceData.grid_lat;
    const lons = surfaceData.grid_lon;
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    if (!rows || !cols) return null;

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minVal = Infinity;
    let maxVal = -Infinity;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lat = lats[r][c];
        const lon = lons[r][c];
        const v = grid[r][c];
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imgData = ctx.createImageData(cols, rows);
    const span = Math.max(maxVal - minVal, 1e-6);

    for (let r = 0; r < rows; r++) {
      // Invertimos Y porque en canvas y=0 está arriba (norte = maxLat)
      const canvasRow = rows - 1 - r;
      for (let c = 0; c < cols; c++) {
        const norm = (grid[r][c] - minVal) / span;
        const [red, green, blue, alpha] = valueToRgba(norm);
        const idx = (canvasRow * cols + c) * 4;
        imgData.data[idx] = red;
        imgData.data[idx + 1] = green;
        imgData.data[idx + 2] = blue;
        imgData.data[idx + 3] = alpha;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    return {
      url: canvas.toDataURL('image/png'),
      bounds: [
        [minLat, minLon],
        [maxLat, maxLon],
      ] as [[number, number], [number, number]],
    };
  }, [surfaceData]);

  const measuredIds = useMemo(
    () => new Set(observed.map((s) => s.station_id)),
    [observed]
  );

  const extraStations = useMemo(
    () => stations.filter((s) => !measuredIds.has(s.id) && (showInactive || s.is_active)),
    [stations, measuredIds, showInactive]
  );

  const handleSavePolygon = async () => {
    if (draftPoints.length < 3) {
      setPolyMsg('Marca al menos 3 vértices en el mapa para cerrar el polígono.');
      return;
    }
    if (!polyName.trim()) {
      setPolyMsg('Escribe un nombre para la zona de estudio.');
      return;
    }
    try {
      setPolyMsg('Guardando polígono...');
      // Backend espera anillo cerrado en orden [lon, lat]
      const ringLonLat: [number, number][] = draftPoints.map(([lat, lon]) => [lon, lat]);
      ringLonLat.push(ringLonLat[0]);
      await apiRequest(editingId ? `/api/stations/polygons/${editingId}` : '/api/stations/polygons', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: polyName.trim(),
          description: polyDesc.trim() || 'Zona delimitada desde el mapa 2D',
          geojson_coordinates: ringLonLat,
        }),
      });
      setDrawingMode(false);
      setEditingId(null);
      setDraftPoints([]);
      setPolyName('');
      setPolyDesc('');
      setPolyMsg('');
      onPolygonsChanged();
    } catch (err) {
      setPolyMsg(err instanceof Error ? err.message : 'Error al guardar polígono');
    }
  };

  const handleDeletePolygon = async (id: number) => {
    try {
      await apiRequest(`/api/stations/polygons/${id}`, { method: 'DELETE' });
      onPolygonsChanged();
    } catch (err) {
      setPolyMsg(err instanceof Error ? err.message : 'No se pudo eliminar el polígono');
    }
  };

  const handleInspectPolygon = async (id: number) => {
    try {
      const inside = await apiRequest<Station[]>(`/api/stations/polygons/${id}/stations`);
      setInsideCountMap((prev) => ({ ...prev, [id]: inside.map((s) => `${s.code} (${s.name})`) }));
    } catch {
      // Silencioso
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Barra de controles de capas 2D */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">
            Mapa Geoespacial 2D (Leaflet)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`px-2.5 py-1 rounded-md border flex items-center gap-1 transition ${
              showHeatmap
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Calor
          </button>

          {showHeatmap && (
            <input
              type="range"
              min={0.15}
              max={0.9}
              step={0.05}
              value={heatmapOpacity}
              onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
              title="Opacidad de la capa interpolada"
              className="w-16 accent-sky-500"
            />
          )}

          <button
            type="button"
            onClick={() => setShowWind((v) => !v)}
            className={`px-2.5 py-1 rounded-md border flex items-center gap-1 transition ${
              showWind
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            Viento ({windVectors.length})
          </button>

          <button
            type="button"
            onClick={() => setShowPolygons((v) => !v)}
            className={`px-2.5 py-1 rounded-md border flex items-center gap-1 transition ${
              showPolygons
                ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Polígonos ({polygons.length})
          </button>

          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className={`px-2.5 py-1 rounded-md border transition ${
              showInactive
                ? 'bg-slate-700 border-slate-600 text-slate-200'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            Inactivas
          </button>

          {canDrawPolygon && (
            <button
              type="button"
              onClick={() => {
                setDrawingMode((v) => !v);
                setEditingId(null);
                setDraftPoints([]);
                setPolyMsg('');
              }}
              className={`px-2.5 py-1 rounded-md border flex items-center gap-1 font-medium transition ${
                drawingMode
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-800 border-slate-700 text-emerald-300 hover:bg-slate-700'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              {drawingMode ? 'Dibujando...' : 'Dibujar Polígono'}
            </button>
          )}
        </div>
      </div>

      {/* Panel flotante para guardar polígono en modo dibujo */}
      {drawingMode && (
        <div className="px-4 py-2.5 bg-emerald-950/60 border-b border-emerald-800/70 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-emerald-300 font-medium">
            Haz clic en el mapa para agregar vértices ({draftPoints.length} marcados)
          </span>
          <input
            type="text"
            placeholder="Nombre de la zona"
            value={polyName}
            onChange={(e) => setPolyName(e.target.value)}
            className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
          />
          <input
            type="text"
            placeholder="Descripción (opcional)"
            value={polyDesc}
            onChange={(e) => setPolyDesc(e.target.value)}
            className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
          />
          <button
            type="button"
            onClick={handleSavePolygon}
            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" /> Guardar
          </button>
          <button
            type="button"
            onClick={() => setDraftPoints((pts) => pts.slice(0, -1))}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            Deshacer
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawingMode(false);
              setEditingId(null);
                setDraftPoints([]);
              setPolyMsg('');
            }}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-red-900/60 text-slate-300 flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" /> Cancelar
          </button>
          {polyMsg && <span className="text-amber-300">{polyMsg}</span>}
        </div>
      )}

      {/* Contenedor Leaflet */}
      <div className="h-[470px] w-full relative">
        <MapContainer center={[19.41, -99.14]} zoom={10} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FrameTerrain terrain={terrain} />
          <PolygonClickCapture
            active={drawingMode}
            onAddPoint={(lat, lon) => setDraftPoints((prev) => [...prev, [lat, lon]])}
          />

          {/* Capa de calor interpolada (Estimación C(x, y)) */}
          {showHeatmap && heatmapLayer && (
            <ImageOverlay
              url={heatmapLayer.url}
              bounds={heatmapLayer.bounds}
              opacity={heatmapOpacity}
            />
          )}

          {/* Polígonos de zonas de estudio guardados */}
          {showPolygons &&
            polygons.map((poly) => {
              const positions: [number, number][] = poly.geojson_coordinates.map(([lon, lat]) => [
                lat,
                lon,
              ]);
              return (
                <Polygon
                  key={poly.id}
                  positions={positions}
                  pathOptions={{
                    color: '#6366f1',
                    weight: 2,
                    fillColor: '#6366f1',
                    fillOpacity: 0.08,
                    dashArray: '6 4',
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1.5 min-w-[190px]">
                      <div className="font-bold text-indigo-300">{poly.name}</div>
                      {poly.description && <p className="text-slate-300">{poly.description}</p>}
                      <div className="flex gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleInspectPolygon(poly.id)}
                          className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px]"
                        >
                          Ver estaciones dentro
                        </button>
                        {canDrawPolygon && <button type="button" onClick={() => {
                          setEditingId(poly.id);
                          setPolyName(poly.name);
                          setPolyDesc(poly.description || '');
                          setDraftPoints(positions.slice(0, -1));
                          setDrawingMode(true);
                        }}>Editar zona</button>}
                        {canDeletePolygon && (
                          <button
                            type="button"
                            onClick={() => handleDeletePolygon(poly.id)}
                            className="px-2 py-1 rounded bg-red-600/80 hover:bg-red-600 text-white text-[11px] flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {insideCountMap[poly.id] && (
                        <div className="pt-1 border-t border-slate-700 text-[11px] text-slate-300">
                          <strong>Estaciones ({insideCountMap[poly.id].length}):</strong>{' '}
                          {insideCountMap[poly.id].length
                            ? insideCountMap[poly.id].join(', ')
                            : 'Ninguna'}
                        </div>
                      )}
                    </div>
                  </Popup>
                </Polygon>
              );
            })}

          {/* Polígono en borrador mientras se dibuja */}
          {drawingMode && draftPoints.length >= 2 && (
            <Polygon
              positions={draftPoints}
              pathOptions={{ color: '#10b981', weight: 2, fillOpacity: 0.2 }}
            />
          )}
          {drawingMode &&
            draftPoints.map((pt, idx) => (
              <Marker key={idx} position={pt} draggable
                icon={divIcon({className: 'zone-vertex', iconSize: [16,16], iconAnchor: [8,8]})}
                eventHandlers={{dragend: e => {
                  const point = (e.target as LeafletMarker).getLatLng();
                  setDraftPoints(points => points.map((old,i) => i === idx ? [point.lat, point.lng] : old));
                }}}
              />
            ))}

          {/* Vectores de viento (u, v) RF-05.7 */}
          {showWind &&
            windVectors.map((w) => {
              const scale = 0.008;
              const endLat = w.latitude + w.v * scale;
              const endLon = w.longitude + w.u * scale;
              return (
                <React.Fragment key={`wind-${w.station_code}`}>
                  <Polyline
                    positions={[
                      [w.latitude, w.longitude],
                      [endLat, endLon],
                    ]}
                    pathOptions={{ color: '#22d3ee', weight: 2.5, opacity: 0.9 }}
                  >
                    <Tooltip sticky>
                      Viento {w.station_code}: {w.wind_speed_ms} m/s ({w.wind_direction_deg}°) ·{' '}
                      {w.temperature_c}°C
                    </Tooltip>
                  </Polyline>
                  <CircleMarker
                    center={[endLat, endLon]}
                    radius={3}
                    pathOptions={{ color: '#22d3ee', fillColor: '#67e8f9', fillOpacity: 1 }}
                  />
                </React.Fragment>
              );
            })}

          {/* Estaciones con medición real (RF-06 distinción real vs estimado) */}
          {observed.map((st) => (
            <CircleMarker
              key={`measured-${st.station_id}`}
              center={[st.latitude, st.longitude]}
              radius={9}
              pathOptions={{
                color: '#ffffff',
                fillColor: getStationColor(st.measured_value, threshold),
                fillOpacity: 0.95,
                weight: 2,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-bold text-white">
                    {st.name} ({st.code})
                  </div>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                    MEDICIÓN REAL
                  </span>
                  <div>
                    {surfaceData?.pollutant ?? threshold?.display_name}:{' '}
                    <strong className="text-sky-300">
                      {st.measured_value} {surfaceData?.unit ?? threshold?.default_unit}
                    </strong>
                  </div>
                  <div className="text-slate-400">Elevación: {st.elevation_msnm} m.s.n.m.</div>
                  <div className="text-slate-400">
                    Coord: ({st.latitude.toFixed(4)}, {st.longitude.toFixed(4)})
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {/* Estaciones adicionales sin lectura de este contaminante o inactivas */}
          {extraStations.map((st) => (
            <CircleMarker
              key={`extra-${st.id}`}
              center={[st.latitude, st.longitude]}
              radius={7}
              pathOptions={{
                color: st.is_active ? '#94a3b8' : '#64748b',
                fillColor: st.is_active ? '#38bdf8' : '#334155',
                fillOpacity: 0.7,
                dashArray: st.is_active ? undefined : '3 3',
                weight: 2,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-bold">
                    {st.name} ({st.code})
                  </div>
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      st.is_active
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {st.is_active ? 'ACTIVA (sin lectura de este contaminante)' : 'INACTIVA'}
                  </span>
                  <div className="text-slate-400">Elevación: {st.elevation_msnm} m.s.n.m.</div>
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {/* Punto crítico máximo estimado por interpolación */}
          {surfaceData && (
            <CircleMarker
              center={[
                surfaceData.critical_analysis.hotspot_lat,
                surfaceData.critical_analysis.hotspot_lon,
              ]}
              radius={14}
              pathOptions={{
                color: '#ef4444',
                dashArray: '4 4',
                fillColor: '#dc2626',
                fillOpacity: 0.22,
                weight: 2.5,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-bold text-red-400">
                    Punto Crítico Máximo ({surfaceData.method.toUpperCase()})
                  </div>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                    ESTIMACIÓN INTERPOLADA
                  </span>
                  <div>
                    Valor máx:{' '}
                    <strong>
                      {surfaceData.critical_analysis.max_value} {surfaceData.unit}
                    </strong>
                  </div>
                  <div>
                    ‖∇C‖ máx: <strong>{surfaceData.critical_analysis.max_gradient_magnitude}</strong>
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          )}
        </MapContainer>
      </div>

      {/* Leyenda inferior clara */}
      <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-white inline-block" />
          Medición Real (Estación)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-slate-600 border border-dashed border-slate-300 inline-block" />
          Estación Inactiva
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500/30 border-2 border-dashed border-red-500 inline-block" />
          Máximo Estimado ({surfaceData?.method.toUpperCase() || 'KRIGING'})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-cyan-400 inline-block" />
          Vector Viento (u, v)
        </span>
      </div>
    </div>
  );
};
