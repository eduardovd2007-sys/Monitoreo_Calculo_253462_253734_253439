/** RF-10 y RF-04.10/RF-07.2: Panel de Administración (Usuarios, Roles y Umbrales) (Emiliano) */
import React, { useCallback, useEffect, useState } from 'react';
import { Shield, UserPlus, Sliders, Save } from 'lucide-react';
import { PollutantThreshold, User, UserRole } from '../../types/api';
import { apiRequest } from '../../services/apiClient';

interface Props {
  currentUserId: number;
  thresholds: PollutantThreshold[];
  onThresholdsUpdated: () => void;
}

const ROLES: UserRole[] = ['administrador', 'tecnico', 'analista', 'consulta'];

export const AdminPanel: React.FC<Props> = ({
  currentUserId,
  thresholds,
  onThresholdsUpdated,
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  // Nuevo usuario
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('analista');

  // Edición local de umbrales
  const [editableThresholds, setEditableThresholds] = useState<Record<string, PollutantThreshold>>({});

  useEffect(() => {
    const map: Record<string, PollutantThreshold> = {};
    thresholds.forEach((t) => {
      map[t.pollutant_code] = { ...t };
    });
    setEditableThresholds(map);
  }, [thresholds]);

  const loadUsers = useCallback(async () => {
    try {
      const data = await apiRequest<User[]>('/api/auth/users');
      setUsers(data);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudieron cargar los usuarios');
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setStatusMsg('');
      await apiRequest('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
        }),
      });
      setFullName('');
      setEmail('');
      setStatusMsg('Usuario creado correctamente.');
      loadUsers();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al crear usuario');
    }
  };

  const [passwordTarget, setPasswordTarget] = useState<number | null>(null);
  const handleRoleChange = async (userId: number, newRole: UserRole) => {
    try {
      setStatusMsg('');
      await apiRequest(`/api/auth/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      });
      setStatusMsg('Rol actualizado correctamente.');
      loadUsers();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al cambiar rol');
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      setStatusMsg('');
      await apiRequest(`/api/auth/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      loadUsers();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al actualizar estado');
    }
  };

  const handleSaveThreshold = async (code: string) => {
    const t = editableThresholds[code];
    if (!t) return;
    try {
      setStatusMsg('');
      await apiRequest(`/api/measurements/thresholds/${code}`, {
        method: 'PUT',
        body: JSON.stringify({
          min_valid: Number(t.min_valid),
          max_valid: Number(t.max_valid),
          good_limit: Number(t.good_limit),
          moderate_limit: Number(t.moderate_limit),
          unhealthy_limit: Number(t.unhealthy_limit),
          critical_limit: Number(t.critical_limit),
        }),
      });
      setStatusMsg(`Umbral de ${code} actualizado correctamente.`);
      onThresholdsUpdated();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al guardar umbral');
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs text-sky-300">
          {statusMsg}
        </div>
      )}

      {/* Gestión de Usuarios y Roles (RF-10) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form
          onSubmit={handleCreateUser}
          className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <UserPlus className="w-4 h-4 text-sky-400" />
            Crear Usuario (RF-10.2)
          </div>
          <input
            required
            placeholder="Nombre completo"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          />
          <input
            required
            type="email"
            placeholder="correo@monitoreo.mx"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Contraseña inicial"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                Rol: {r}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
          >
            Registrar Usuario
          </button>
        </form>

        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              Usuarios y Control de Roles RBAC ({users.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950/70 text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Usuario</th>
                  <th className="px-4 py-2.5">Rol</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-white">{u.full_name}</div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={u.role}
                        disabled={u.id === currentUserId}
                        onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                        className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-xs text-white disabled:opacity-50"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.is_active
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {u.is_active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={u.id === currentUserId}
                        onClick={() => handleToggleActive(u)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-[11px]"
                      >
                        {u.is_active ? 'Desactivar' : 'Reactivar'}
                      </button>
                      <button type="button" className="ml-2 text-sky-300" onClick={() => setPasswordTarget(u.id)}>Restablecer contraseña</button>
                      {passwordTarget === u.id && <form className="audit-panel" onSubmit={async e => {
                        e.preventDefault();
                        const newPassword = String(new FormData(e.currentTarget).get('password'));
                        try {
                          await apiRequest(`/api/auth/users/${u.id}/password`, {method: 'PATCH', body: JSON.stringify({new_password: newPassword})});
                          setPasswordTarget(null); setStatusMsg('Contraseña actualizada para ' + u.email);
                        } catch (err) {setStatusMsg((err as Error).message)}
                      }}>
                        <input aria-label="Nueva contraseña" type="password" autoComplete="new-password" name="password" minLength={6} maxLength={72} required/>
                        <button>Guardar</button><button type="button" onClick={() => setPasswordTarget(null)}>Cancelar</button>
                      </form>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Umbrales Normativos (RF-04.10 y RF-07.2) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-white">
            Umbrales de Riesgo y Rangos Válidos por Contaminante (RF-04.10 / RF-07.2)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-3 py-2.5">Contaminante</th>
                <th className="px-3 py-2.5">Unidad</th>
                <th className="px-3 py-2.5">Buena ≤</th>
                <th className="px-3 py-2.5">Moderada ≤</th>
                <th className="px-3 py-2.5">Dañina GS ≤</th>
                <th className="px-3 py-2.5">Crítica ≤</th>
                <th className="px-3 py-2.5">Máx Válido</th>
                <th className="px-3 py-2.5 text-right">Guardar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {Object.values(editableThresholds).map((t) => (
                <tr key={t.pollutant_code} className="hover:bg-slate-800/40">
                  <td className="px-3 py-2 font-semibold text-sky-300">{t.pollutant_code}</td>
                  <td className="px-3 py-2 text-slate-400">{t.default_unit}</td>
                  {(['good_limit', 'moderate_limit', 'unhealthy_limit', 'critical_limit', 'max_valid'] as const).map(
                    (field) => (
                      <td key={field} className="px-3 py-2">
                        <input
                          type="number"
                          step="0.001"
                          value={t[field]}
                          onChange={(e) =>
                            setEditableThresholds((prev) => ({
                              ...prev,
                              [t.pollutant_code]: {
                                ...prev[t.pollutant_code],
                                [field]: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-20 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-white"
                        />
                      </td>
                    )
                  )}
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleSaveThreshold(t.pollutant_code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      <Save className="w-3.5 h-3.5" /> Guardar
                    </button>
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
