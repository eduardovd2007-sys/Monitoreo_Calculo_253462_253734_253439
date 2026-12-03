/** RF-01, RF-03, RF-04, RF-05: Gestión de Estaciones, Mediciones, Clima y Carga Masiva (Emiliano) */
import React, { useState } from 'react';
import { PlusCircle, Power, Trash2, Radio, Thermometer, Droplets } from 'lucide-react';
import { PollutantThreshold, Station } from '../../types/api';
import { apiRequest } from '../../services/apiClient';
import { CsvUploader } from './CsvUploader';

interface Props {
  stations: Station[];
  thresholds: PollutantThreshold[];
  isAdmin: boolean;
  onDataChanged: () => void;
}

export const DataManagementPanel: React.FC<Props> = ({
  stations,
  thresholds,
  isAdmin,
  onDataChanged,
}) => {
  // Form Estación
  const [description, setDescription] = useState('');
  const [stCode, setStCode] = useState('');
  const [stName, setStName] = useState('');
  const [stLat, setStLat] = useState('19.4326');
  const [stLon, setStLon] = useState('-99.1332');
  const [stElev, setStElev] = useState('2240');
  const [stRef, setStRef] = useState('');
  const [stFeedback, setStFeedback] = useState('');

  // Form Medición
  const [mStationId, setMStationId] = useState<string>(stations[0]?.id?.toString() || '');
  const [mPollutant, setMPollutant] = useState('PM25');
  const [mValue, setMValue] = useState('42.5');
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [mFeedback, setMFeedback] = useState('');

  // Form Clima
  const [wStationId, setWStationId] = useState<string>(stations[0]?.id?.toString() || '');
  const [wTemp, setWTemp] = useState('22.0');
  const [wSpeed, setWSpeed] = useState('3.5');
  const [wSpeedUnit, setWSpeedUnit] = useState<'m/s' | 'km/h'>('m/s');
  const [wDirDeg, setWDirDeg] = useState('210');
  const [wDate, setWDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [wFeedback, setWFeedback] = useState('');

  const selectedThreshold = thresholds.find((t) => t.pollutant_code === mPollutant);

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setStFeedback('');
      await apiRequest('/api/stations', {
        method: 'POST',
        body: JSON.stringify({
          description,
          code: stCode.trim().toUpperCase(),
          name: stName.trim(),
          location_reference: stRef.trim() || undefined,
          latitude: Number(stLat),
          longitude: Number(stLon),
          elevation_msnm: Number(stElev),
        }),
      });
      setDescription('');
      setStCode('');
      setStName('');
      setStRef('');
      setStFeedback('Estación registrada correctamente.');
      onDataChanged();
    } catch (err) {
      setStFeedback(err instanceof Error ? err.message : 'Error al registrar estación');
    }
  };

  const handleToggleStation = async (id: number) => {
    try {
      await apiRequest(`/api/stations/${id}/toggle`, { method: 'PATCH' });
      onDataChanged();
    } catch (err) {
      setStFeedback(err instanceof Error ? err.message : 'Error al cambiar estado');
    }
  };

  const handleDeleteStation = async (id: number) => {
    try {
      await apiRequest(`/api/stations/${id}`, { method: 'DELETE' });
      onDataChanged();
    } catch (err) {
      setStFeedback(err instanceof Error ? err.message : 'Error al eliminar estación');
    }
  };

  const handleCreateMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStationId = Number(mStationId || stations[0]?.id);
    if (!targetStationId) {
      setMFeedback('Selecciona una estación válida.');
      return;
    }
    try {
      setMFeedback('');
      await apiRequest('/api/measurements', {
        method: 'POST',
        body: JSON.stringify({
          station_id: targetStationId,
          pollutant_code: mPollutant,
          value: Number(mValue),
          unit: selectedThreshold?.default_unit || 'ug/m3',
          recorded_at: new Date(mDate).toISOString(),
        }),
      });
      setMFeedback('Medición registrada y validada correctamente.');
      onDataChanged();
    } catch (err) {
      setMFeedback(err instanceof Error ? err.message : 'Error al registrar medición');
    }
  };

  const handleCreateWeather = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStationId = Number(wStationId || stations[0]?.id);
    if (!targetStationId) {
      setWFeedback('Selecciona una estación válida.');
      return;
    }
    try {
      setWFeedback('');
      await apiRequest('/api/weather', {
        method: 'POST',
        body: JSON.stringify({
          station_id: targetStationId,
          temperature_c: Number(wTemp),
          wind_speed: Number(wSpeed),
          wind_speed_unit: wSpeedUnit,
          wind_direction_deg: Number(wDirDeg),
          recorded_at: new Date(wDate).toISOString(),
        }),
      });
      setWFeedback('Variable meteorológica registrada correctamente.');
      onDataChanged();
    } catch (err) {
      setWFeedback(err instanceof Error ? err.message : 'Error al registrar clima');
    }
  };

  return (
    <div className="space-y-6">
      {/* Carga Masiva CSV / Excel / GeoJSON */}
      <section>
        <h2 className="text-sm font-semibold text-slate-200 mb-3">
          Carga Masiva de Archivos (RF-01.3, RF-04.8, RF-05)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <CsvUploader endpoint="/api/analysis/terrain-3d/import" label="Importar terreno DEM" accept=".asc,.grd,.txt" helperText="ESRI ASCII Grid en grados WGS84, elevaciones en metros, sin celdas vacías." onSuccess={onDataChanged} />
          <CsvUploader
            endpoint="/api/stations/import-csv"
            label="Importar Estaciones"
            accept=".csv,.xlsx,.xls,.geojson,.json"
            helperText="Columnas: code, name, latitude, longitude, elevation_msnm (o GeoJSON)"
            onSuccess={onDataChanged}
          />
          <CsvUploader
            endpoint="/api/measurements/import-csv"
            label="Importar Mediciones"
            accept=".csv,.xlsx,.xls"
            helperText="Columnas: station_code, pollutant_code, value, unit, recorded_at"
            onSuccess={onDataChanged}
          />
          <CsvUploader
            endpoint="/api/weather/import-csv"
            label="Importar Clima y Viento"
            accept=".csv,.xlsx,.xls"
            helperText="Columnas: station_code, temperature_c, wind_speed_ms, wind_direction_deg, recorded_at"
            onSuccess={onDataChanged}
          />
        </div>
      </section>

      {/* Formularios Manuales */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Nueva Estación */}
        <form
          onSubmit={handleCreateStation}
          className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Radio className="w-4 h-4 text-sky-400" />
            Nueva Estación (RF-03)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="Código (ej. CUA)"
              value={stCode}
              onChange={(e) => setStCode(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              required
              placeholder="Nombre"
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
          </div>
          <input className="w-full bg-slate-800 p-2 rounded" placeholder="Descripción de la estación" value={description} onChange={e => setDescription(e.target.value)} />
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              type="number"
              step="0.0001"
              placeholder="Latitud"
              value={stLat}
              onChange={(e) => setStLat(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              required
              type="number"
              step="0.0001"
              placeholder="Longitud"
              value={stLon}
              onChange={(e) => setStLon(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              required
              type="number"
              step="1"
              placeholder="Elev. msnm"
              value={stElev}
              onChange={(e) => setStElev(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
          </div>
          <input
            placeholder="Ubicación / Referencia (opcional)"
            value={stRef}
            onChange={(e) => setStRef(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-3.5 h-3.5" /> Registrar Estación
          </button>
          {stFeedback && <p className="text-xs text-sky-300">{stFeedback}</p>}
        </form>

        {/* Nueva Medición */}
        <form
          onSubmit={handleCreateMeasurement}
          className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Droplets className="w-4 h-4 text-amber-400" />
            Registrar Medición (RF-04)
          </div>
          <select
            value={mStationId || stations[0]?.id || ''}
            onChange={(e) => setMStationId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          >
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name} {!s.is_active ? '(Inactiva)' : ''}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={mPollutant}
              onChange={(e) => setMPollutant(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            >
              <option value="PM25">PM2.5</option>
              <option value="PM10">PM10</option>
              <option value="O3">Ozono (O3)</option>
              <option value="NO2">NO2</option>
              <option value="SO2">SO2</option>
              <option value="CO">CO</option>
            </select>
            <input
              required
              type="number"
              step="0.001"
              value={mValue}
              onChange={(e) => setMValue(e.target.value)}
              placeholder={`Valor (${selectedThreshold?.default_unit || 'ug/m3'})`}
              className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
          </div>
          {selectedThreshold && (
            <p className="text-[11px] text-slate-400">
              Rango válido: [{selectedThreshold.min_valid}, {selectedThreshold.max_valid}]{' '}
              {selectedThreshold.default_unit}
            </p>
          )}
          <input
            required
            type="datetime-local"
            value={mDate}
            onChange={(e) => setMDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-3.5 h-3.5" /> Guardar Medición
          </button>
          {mFeedback && <p className="text-xs text-amber-300">{mFeedback}</p>}
        </form>

        {/* Nuevo Clima */}
        <form
          onSubmit={handleCreateWeather}
          className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Thermometer className="w-4 h-4 text-cyan-400" />
            Registrar Clima y Viento (RF-05)
          </div>
          <select
            value={wStationId || stations[0]?.id || ''}
            onChange={(e) => setWStationId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          >
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              type="number"
              step="0.1"
              value={wTemp}
              onChange={(e) => setWTemp(e.target.value)}
              placeholder="Temp °C"
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              required
              type="number"
              step="0.1"
              value={wSpeed}
              onChange={(e) => setWSpeed(e.target.value)}
              placeholder="Viento"
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <select
              value={wSpeedUnit}
              onChange={(e) => setWSpeedUnit(e.target.value as 'm/s' | 'km/h')}
              className="px-2 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            >
              <option value="m/s">m/s</option>
              <option value="km/h">km/h</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="number"
              min={0}
              max={360}
              value={wDirDeg}
              onChange={(e) => setWDirDeg(e.target.value)}
              placeholder="Dirección (0-360°)"
              className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              required
              type="datetime-local"
              value={wDate}
              onChange={(e) => setWDate(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-3.5 h-3.5" /> Guardar Clima
          </button>
          {wFeedback && <p className="text-xs text-cyan-300">{wFeedback}</p>}
        </form>
      </section>

      {/* Tabla de Estaciones */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Catálogo de Estaciones de Monitoreo ({stations.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Código</th>
                <th className="px-4 py-2.5">Nombre</th>
                <th className="px-4 py-2.5">Coordenadas (Lat, Lon)</th>
                <th className="px-4 py-2.5">Elevación</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {stations.map((st) => (
                <tr key={st.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-mono font-bold text-sky-400">{st.code}</td>
                  <td className="px-4 py-2.5 text-white">
                    {st.name}
                    {st.location_reference && (
                      <div className="text-[10px] text-slate-400">{st.location_reference}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-300 font-mono">
                    {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">{st.elevation_msnm} m.s.n.m.</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        st.is_active
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {st.is_active ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleStation(st.id)}
                      title="Activar / Desactivar estación"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                    >
                      <Power className="w-3.5 h-3.5" />
                      {st.is_active ? 'Desactivar' : 'Activar'}
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStation(st.id)}
                        title="Eliminar estación"
                        className="inline-flex items-center px-2 py-1 rounded bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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
