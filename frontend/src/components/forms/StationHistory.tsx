import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { Station, PollutantReadingItem, WeatherReadingItem } from '../../types/api';

interface Props { stations: Station[]; canEdit: boolean; onChange: () => void }
const pageSize = 25;

export function StationHistory({stations, canEdit, onChange}: Props) {
  const [choice, setChoice] = useState('');
  const station = stations.find(s => String(s.id) === choice) ?? stations[0];
  const [mode, setMode] = useState<'measurements' | 'weather'>('measurements');
  const [page, setPage] = useState(0);
  const [revision, refresh] = useState(0);
  const [rows, setRows] = useState<(PollutantReadingItem | WeatherReadingItem)[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [editStation, setEditStation] = useState(false);
  useEffect(() => {
    let current = true;
    setRows([]); setEditing(null); setMessage('');
    if (!station) return;
    setBusy(true);
    apiRequest<(PollutantReadingItem | WeatherReadingItem)[]>(`/api/${mode}?station_id=${station.id}&limit=${pageSize + 1}&offset=${page * pageSize}`)
      .then(data => {if (current) setRows(data)})
      .catch(e => {if (current) setMessage(e.message)})
      .finally(() => {if (current) setBusy(false)});
    return () => { current = false };
  }, [station?.id, mode, page, revision]);

  async function saveStation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!station) return;
    const data = new FormData(e.currentTarget);
    try {
      await apiRequest(`/api/stations/${station.id}`, {method: 'PUT', body: JSON.stringify({
        description: data.get('description'), latitude: Number(data.get('latitude')),
        longitude: Number(data.get('longitude')), elevation_msnm: Number(data.get('elevation')),
      })});
      setEditStation(false); setMessage('Estación actualizada.'); onChange();
    } catch (err) {setMessage((err as Error).message)}
  }

  async function correct(e: FormEvent<HTMLFormElement>, id: number) {
    e.preventDefault();
    const value = Number(new FormData(e.currentTarget).get('value'));
    try {
      await apiRequest(`/api/measurements/${id}`, {method: 'PUT', body: JSON.stringify({value})});
      refresh(n => n + 1); onChange();
    } catch (err) {setMessage((err as Error).message)}
  }
  return <section className="audit-panel">
    <h2>Historial por estación</h2>
    <label>Estación <select value={station?.id ?? ''} onChange={e => {setChoice(e.target.value); setPage(0); setEditStation(false)}}>
      {stations.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
    </select></label>
    <label>Registros <select value={mode} onChange={e => {setMode(e.target.value as typeof mode); setPage(0)}}>
      <option value="measurements">Contaminantes</option><option value="weather">Meteorología</option>
    </select></label>
    {canEdit && station && <button onClick={() => setEditStation(!editStation)}>Editar estación</button>}
    {editStation && station && <form onSubmit={saveStation} key={station.id}>
      <label>Latitud <input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={station.latitude}/></label>
      <label>Longitud <input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={station.longitude}/></label>
      <label>Elevación (m) <input name="elevation" type="number" step="any" min="-500" max="6500" required defaultValue={station.elevation_msnm}/></label>
      <label>Descripción <input name="description" defaultValue={station.description ?? ''}/></label>
      <button>Guardar estación</button>
    </form>}
    <div className="audit-scroll"><table><thead><tr><th>Fecha y hora local</th>{mode === 'weather'
      ? <><th>Temperatura</th><th>Viento</th><th>Dirección</th></>
      : <><th>Contaminante</th><th>Concentración</th><th></th></>}</tr></thead>
      <tbody>{rows.slice(0,pageSize).map(r => <tr key={r.id}>
        <td>{new Date(r.recorded_at).toLocaleString()}</td>
        {'temperature_c' in r ? <><td>{r.temperature_c} °C</td><td>{r.wind_speed_ms} m/s</td><td>{r.wind_direction_deg}° {r.cardinal_direction}</td></>
          : <><td>{r.pollutant_code}</td><td>{r.value} {r.unit}</td><td>{canEdit && (editing === r.id
            ? <form onSubmit={e => correct(e,r.id)}><input aria-label="Valor corregido" name="value" required type="number" min="0" step="any" defaultValue={r.value}/><button>Guardar</button><button type="button" onClick={() => setEditing(null)}>Cancelar</button></form>
            : <button onClick={() => setEditing(r.id)}>Corregir</button>)}</td></>}
      </tr>)}</tbody></table></div>
    {busy ? <small>Cargando…</small> : !rows.length && <small>Sin registros.</small>}
    <button disabled={!page || busy} onClick={() => setPage(page-1)}>Anterior</button>
    <span>Página {page+1}</span><button disabled={rows.length <= pageSize || busy} onClick={() => setPage(page+1)}>Siguiente</button>
    {message && <p role="status">{message}</p>}
  </section>
}
