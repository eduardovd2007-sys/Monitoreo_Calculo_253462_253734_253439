import { useState, useEffect } from 'react';
import { apiRequest, apiDownloadFile } from '../../services/apiClient';

interface Zone { zone_id: number; zone: string; stations: number; samples: number; unit: string; max_value: number | null; peak_station: string | null; risk: string }
export function ZoneReport({pollutant}: {pollutant: string}) {
  const [rows, setRows] = useState<Zone[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let current = true;
    setRows([]); setMessage('Cargando zonas…');
    apiRequest<Zone[]>('/api/reports/by-zone?pollutant_code='+pollutant)
      .then(data => {if(current){setRows(data); setMessage(data.length ? '' : 'Dibuja una zona en el mapa para generar el reporte.')}})
      .catch(e => {if(current) setMessage(e.message)});
    return () => {current=false};
  }, [pollutant]);
  return <section className="audit-panel">
    <h2>Zonas con mayor concentración de {pollutant}</h2>
    <small>Máximo medido por estaciones dentro del polígono o sobre su borde, en todo el historial.</small>
    <button disabled={!rows.length} onClick={() => apiDownloadFile('/api/reports/export-csv?report_type=by-zone&pollutant_code='+pollutant,'zonas.csv').catch(e => setMessage(e.message))}>Descargar CSV</button>
    <div className="audit-scroll"><table><thead><tr>{['Zona','Estaciones con datos','Mediciones','Máximo','Estación del máximo','Nivel'].map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.zone_id}><td>{r.zone}</td><td>{r.stations}</td><td>{r.samples}</td><td>{r.max_value === null ? 'Sin datos' : r.max_value+' '+r.unit}</td><td>{r.peak_station ?? '—'}</td><td>{r.risk.replace(/_/g,' ')}</td></tr>)}</tbody></table></div>
    {message && <p role="status">{message}</p>}
  </section>
}
