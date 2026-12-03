/** RF-01.3, RF-04.8, RF-05: Carga Masiva CSV / Excel / GeoJSON con Reporte de Validación (Emiliano) */
import React, { useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';

interface Props {
  endpoint: '/api/analysis/terrain-3d/import' | '/api/stations/import-csv' | '/api/measurements/import-csv' | '/api/weather/import-csv';
  label: string;
  accept?: string;
  helperText?: string;
  onSuccess: () => void;
}

interface ImportApiResponse {
  imported_cells?: number;
  imported_stations?: number;
  imported_measurements?: number;
  imported_weather_readings?: number;
  skipped_existing?: number;
  rejected_rows?: number;
  errors?: string[];
}

export const CsvUploader: React.FC<Props> = ({
  endpoint,
  label,
  accept = '.csv,.xlsx,.xls',
  helperText,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportApiResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      setLoading(true);
      setErrorMsg('');
      setResult(null);
      const data = await apiRequest<ImportApiResponse>(endpoint, {
        method: 'POST',
        body: formData,
      });
      setResult(data);
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al importar archivo');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const importedCount =
    result?.imported_cells ??
    result?.imported_stations ??
    result?.imported_measurements ??
    result?.imported_weather_readings ??
    0;

  return (
    <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        <Upload className="w-4 h-4 text-sky-400" />
        <span>{label}</span>
      </div>
      {helperText && <p className="text-xs text-slate-400">{helperText}</p>}

      <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-slate-700 hover:border-sky-500/60 bg-slate-950/60 cursor-pointer text-xs text-slate-300 transition">
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>Procesando archivo...</span>
          </>
        ) : (
          <>
            <Upload className="w-4 h-4 text-slate-400" />
            <span>Seleccionar archivo ({accept})</span>
          </>
        )}
        <input
          type="file"
          accept={accept}
          onChange={handleFileChange}
          disabled={loading}
          className="hidden"
        />
      </label>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
          <div className="flex items-center gap-1.5 text-emerald-300 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Importados: <strong>{importedCount}</strong>
              {result.skipped_existing ? ` · Omitidos: ${result.skipped_existing}` : ''}
              {result.rejected_rows ? ` · Rechazados: ${result.rejected_rows}` : ''}
            </span>
          </div>
          {result.errors && result.errors.length > 0 && (
            <ul className="list-disc pl-4 text-amber-300 text-[11px] max-h-24 overflow-y-auto">
              {result.errors.slice(0, 6).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
