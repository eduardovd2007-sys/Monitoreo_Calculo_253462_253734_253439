/** RF-10.1: Pantalla de Inicio de Sesión con Cuentas de Prueba por Rol (Responsable: Emiliano) */
import React, { useState } from 'react';
import { ShieldCheck, Wind, Lock, Mail, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Administrador', email: 'admin@monitoreo.mx', desc: 'Control total + Usuarios y Umbrales' },
  { label: 'Técnico', email: 'tecnico@monitoreo.mx', desc: 'Estaciones, Mediciones, Clima y CSV' },
  { label: 'Analista', email: 'analista@monitoreo.mx', desc: 'Polígonos, Mapas 2D/3D, Comparativas' },
  { label: 'Consulta', email: 'consulta@monitoreo.mx', desc: 'Visualización 2D/3D y Reportes PDF' },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@monitoreo.mx');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      setSubmitting(true);
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de inicio de sesión');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/60 via-slate-950 to-slate-950">
      <div className="w-full max-w-md bg-slate-900/90 backdrop-blur border border-slate-800 rounded-2xl shadow-2xl p-7">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
            <Wind className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Monitoreo Atmosférico 2D/3D
            </h1>
            <p className="text-xs text-slate-400">
              Plataforma Geoespacial — Cálculo de Varias Variables
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@monitoreo.mx"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-lg shadow-sky-900/30"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Autenticando JWT...
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                Iniciar Sesión
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2.5">
            Selecciona una cuenta
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('');
                }}
                className={`text-left p-2.5 rounded-lg border transition ${
                  email === acc.email
                    ? 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                    : 'bg-slate-800/50 border-slate-700/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="text-xs font-semibold">{acc.label}</div>
                <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{acc.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
