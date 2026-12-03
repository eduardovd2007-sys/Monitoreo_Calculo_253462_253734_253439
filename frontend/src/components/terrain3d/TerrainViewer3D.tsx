/** RF-02 y RF-06.8: Modelo 3D del Terreno z = h(x, y) con Contaminación C(x, y) Superpuesta (Emiliano) */
import React, { useMemo, useState } from 'react';
import Plot from 'react-plotly.js';
import { Mountain, Layers, Eye } from 'lucide-react';
import { InterpolationSurfaceResponse, TerrainData } from '../../types/api';

interface Props {
  terrain: TerrainData | null;
  surfaceData: InterpolationSurfaceResponse | null;
}

type ColorscaleOption = 'Jet' | 'Turbo' | 'Viridis' | 'Hot' | 'Earth';

export const TerrainViewer3D: React.FC<Props> = ({ surfaceData, terrain }) => {
  const [overlayMode, setOverlayMode] = useState<'pollution' | 'terrain'>('pollution');
  const [colorscale, setColorscale] = useState<ColorscaleOption>('Jet');
  const [opacity, setOpacity] = useState<number>(0.92);
  const [showContours, setShowContours] = useState<boolean>(true);

  const mesh = terrain ?? surfaceData;
  const pollution = overlayMode === 'pollution' && surfaceData !== null;
  const stations = terrain?.stations ?? surfaceData?.measured_stations ?? [];
  const hotspotElevation = useMemo(() => {
    if (!surfaceData || !surfaceData.elevation_z.length) return 2300;
    const targetLat = surfaceData.critical_analysis.hotspot_lat;
    const targetLon = surfaceData.critical_analysis.hotspot_lon;
    let bestDist = Infinity;
    let bestElev = 2300;
    for (let r = 0; r < surfaceData.grid_lat.length; r++) {
      for (let c = 0; c < surfaceData.grid_lat[r].length; c++) {
        const d =
          Math.hypot(
            surfaceData.grid_lat[r][c] - targetLat,
            surfaceData.grid_lon[r][c] - targetLon
          );
        if (d < bestDist) {
          bestDist = d;
          bestElev = surfaceData.elevation_z[r][c];
        }
      }
    }
    return bestElev;
  }, [surfaceData]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Barra de controles 3D */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95">
        <div className="flex items-center gap-2">
          <Mountain className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">
            Visor Topográfico 3D (Plotly)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex rounded-md overflow-hidden border border-slate-700">
            <button
              type="button"
              onClick={() => setOverlayMode('pollution')}
              className={`px-2.5 py-1 transition ${
                overlayMode === 'pollution'
                  ? 'bg-sky-600 text-white font-medium'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Terreno + C(x,y)
            </button>
            <button
              type="button"
              onClick={() => setOverlayMode('terrain')}
              className={`px-2.5 py-1 transition ${
                overlayMode === 'terrain'
                  ? 'bg-sky-600 text-white font-medium'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Solo Terreno z=h(x,y)
            </button>
          </div>

          <select
            value={colorscale}
            onChange={(e) => setColorscale(e.target.value as ColorscaleOption)}
            className="px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200"
            title="Escala de color"
          >
            <option value="Jet">Jet</option>
            <option value="Turbo">Turbo</option>
            <option value="Viridis">Viridis</option>
            <option value="Hot">Hot</option>
            <option value="Earth">Earth</option>
          </select>

          <button
            type="button"
            onClick={() => setShowContours((v) => !v)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1 transition ${
              showContours
                ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Curvas
          </button>

          <label className="flex items-center gap-1.5 text-slate-400">
            <Eye className="w-3.5 h-3.5" />
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="w-16 accent-sky-500"
              title="Opacidad de la superficie 3D"
            />
          </label>
        </div>
      </div>

      {/* Área Plotly */}
      <div className="h-[470px] w-full bg-slate-950/60 flex items-center justify-center">
        {!mesh ? (
          <div className="text-sm text-slate-400 animate-pulse">
            Terreno no disponible.
          </div>
        ) : (
          <Plot
            data={[
              {
                type: 'surface',
                name:
                  pollution
                    ? `Estimación ${surfaceData.method.toUpperCase()} C(x, y)`
                    : 'Elevación z = h(x, y)',
                x: mesh.grid_lon,
                y: mesh.grid_lat,
                z: mesh.elevation_z,
                surfacecolor:
                  pollution
                    ? surfaceData.estimated_concentration
                    : mesh.elevation_z,
                colorscale: !pollution ? 'Earth' : colorscale,
                colorbar: {
                  title:
                    pollution
                      ? `${surfaceData.pollutant} (${surfaceData.unit})`
                      : 'Elevación (m.s.n.m.)',
                  thickness: 14,
                  len: 0.75,
                },
                opacity,
                contours: {
                  z: {
                    show: showContours,
                    usecolormap: true,
                    highlightcolor: '#38bdf8',
                    project: { z: true },
                  },
                },
              } as never,
              {
                type: 'scatter3d',
                mode: 'markers+text',
                name: 'Estaciones de monitoreo',
                x: stations.map((s) => s.longitude),
                y: stations.map((s) => s.latitude),
                z: stations.map((s) => s.elevation_msnm),
                text: stations.map((s) => {
                  const node = surfaceData?.measured_stations.find(n => n.code === s.code);
                  return node && pollution ? `${s.code}: ${node.measured_value} ${surfaceData.unit} (medido)` : s.code;
                }),
                textposition: 'top center',
                textfont: { size: 10, color: '#f8fafc' },
                marker: {
                  size: 6,
                  color: '#ffffff',
                  line: { color: '#0f172a', width: 2 },
                },
                hovertemplate:
                  '<b>%{text}</b><br>Lon: %{x:.4f}<br>Lat: %{y:.4f}<br>Elev: %{z:.0f} m<extra>Estación</extra>',
              } as never,
              ...(surfaceData && pollution ? [{
                type: 'scatter3d',
                mode: 'markers+text',
                name: 'Punto Crítico Estimado',
                x: [surfaceData.critical_analysis.hotspot_lon],
                y: [surfaceData.critical_analysis.hotspot_lat],
                z: [hotspotElevation + 90],
                text: [`MÁX: ${surfaceData.critical_analysis.max_value} ${surfaceData.unit}`],
                textposition: 'top center',
                textfont: { size: 11, color: '#f87171' },
                marker: {
                  size: 8,
                  symbol: 'diamond',
                  color: '#ef4444',
                  line: { color: '#ffffff', width: 2 },
                },
              } as never] : []),
            ]}
            layout={{
              title: {
                text:
                  pollution
                    ? `Superficie 3D z=h(x,y) + ${surfaceData.method.toUpperCase()} (${surfaceData.pollutant})`
                    : 'Modelo Digital de Elevación 3D z = h(x,y)',
                font: { size: 13, color: '#e2e8f0' },
              },
              autosize: true,
              margin: { l: 0, r: 0, t: 36, b: 0 },
              paper_bgcolor: '#0f172a',
              plot_bgcolor: '#0f172a',
              font: { color: '#cbd5e1', size: 11 },
              legend: {
                orientation: 'h',
                y: -0.02,
                x: 0.02,
                font: { size: 10 },
              },
              scene: {
                xaxis: { title: { text: 'Longitud (x)' }, gridcolor: '#334155', zerolinecolor: '#475569' },
                yaxis: { title: { text: 'Latitud (y)' }, gridcolor: '#334155', zerolinecolor: '#475569' },
                zaxis: { title: { text: 'Elevación m.s.n.m. (z)' }, gridcolor: '#334155', zerolinecolor: '#475569' },
                camera: { eye: { x: 1.55, y: 1.55, z: 1.05 } },
              },
            }}
            config={{
              responsive: true,
              displaylogo: false,
              toImageButtonOptions: {
                format: 'png',
                filename: `terreno_3d_${surfaceData?.pollutant || 'topografia'}`,
                height: 800,
                width: 1200,
                scale: 2,
              },
            }}
            style={{ width: '100%', height: '100%' }}
            useResizeHandler
          />
        )}
      </div>

      {/* Pie informativo */}
      <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>Arrastra para rotar · Scroll para zoom · Usa el ícono de cámara para exportar PNG</span>
        <span>
          {terrain?.source} · Malla: {mesh ? `${mesh.grid_lon.length}×${mesh.grid_lon[0]?.length || 0}` : '—'} nodos
        </span>
      </div>
    </div>
  );
};
