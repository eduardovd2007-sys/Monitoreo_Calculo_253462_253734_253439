/** Contexto de Sesión y Permisos para los 4 Roles del RF-10 (Responsable: Emiliano) */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ProfileResponse, User, UserRole } from '../types/api';
import { apiRequest } from '../services/apiClient';

interface AuthContextValue {
  user: User | null;
  permissions: string[];
  loadingSession: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  administrador: [
    'gestionar_usuarios',
    'asignar_roles',
    'configurar_umbrales',
    'crud_estaciones_y_poligonos',
    'registrar_y_editar_mediciones',
    'generar_mapas_y_analisis',
    'exportar_reportes',
  ],
  tecnico: [
    'crud_estaciones_y_poligonos',
    'registrar_y_editar_mediciones',
    'registrar_variables_meteorologicas',
    'importar_csv_excel',
  ],
  analista: [
    'delimitar_poligonos',
    'generar_mapas_y_analisis',
    'comparar_periodos',
    'exportar_reportes',
  ],
  consulta: ['visualizar_mapas_2d_3d', 'consultar_indicadores', 'exportar_reportes'],
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('auth_user');
      return saved ? (JSON.parse(saved) as User) : null;
    } catch {
      return null;
    }
  });
  const [permissions, setPermissions] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('auth_user');
      if (!saved) return [];
      const parsed = JSON.parse(saved) as User;
      return DEFAULT_ROLE_PERMISSIONS[parsed.role] || [];
    } catch {
      return [];
    }
  });
  const [loadingSession, setLoadingSession] = useState<boolean>(false);

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    setUser(null);
    setPermissions([]);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    let active = true;
    setLoadingSession(true);
    apiRequest<ProfileResponse>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        localStorage.setItem('auth_user', JSON.stringify(res.user));
        setUser(res.user);
        setPermissions(res.permissions);
      })
      .catch(() => {
        if (active) clearLocalSession();
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, [clearLocalSession]);

  const login = async (email: string, password: string) => {
    const data = await apiRequest<{ access_token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('auth_token', data.access_token);
    localStorage.setItem('auth_user', JSON.stringify(data.user));
    setUser(data.user);
    setPermissions(DEFAULT_ROLE_PERMISSIONS[data.user.role] || []);

    try {
      const profile = await apiRequest<ProfileResponse>('/api/auth/me');
      setPermissions(profile.permissions);
    } catch {
      // Mantiene permisos por defecto si /me no responde
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignora si el token ya expiró
    } finally {
      clearLocalSession();
    }
  };

  const hasRole = useCallback(
    (...roles: UserRole[]) => (user ? roles.includes(user.role) : false),
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, permissions, loadingSession, login, logout, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
