# Plan de Ejecución del Equipo (Marco, Daniel y Emiliano)

## 1. Roles Oficiales y Frontera de Archivos

1. **Marco — Base de Datos, Seguridad (RBAC) y Backend Operativo (+ AWS RDS PostgreSQL con SSL y SG restringido)**
   * Carpetas exclusivas: `database/`, `backend/app/core/`, `backend/app/models/`, `backend/app/routers/{auth,stations,measurements,weather,reports}.py`.
   * Requerimientos: **RF-01 (API)**, **RF-03**, **RF-04**, **RF-05 (API)**, **RF-08 (API)**, **RF-09 (datos)**, **RF-10**.
2. **Daniel — Motor Matemático (Cálculo de Varias Variables), DEM e Interpolación (+ AWS EC2 + Elastic IP + Certbot HTTPS)**
   * Carpetas exclusivas: `backend/app/math_engine/`, `backend/app/schemas/analysis.py`, `backend/app/routers/analysis.py`, `backend/Dockerfile`, `backend/nginx.conf.example`.
   * Requerimientos: **RF-02 (DEM y malla 3D)**, **RF-05.7 (vectores viento)**, **RF-06 (IDW y Kriging)**, **RF-07 (gradiente $\nabla C$, máximos e integral doble)**.
3. **Emiliano — Frontend Geoespacial 2D, Visor 3D Interactivo y Reportes PDF (+ AWS S3 privado con OAC + CloudFront HTTPS)**
   * Carpetas exclusivas: `frontend/` completo.
   * Requerimientos: **RF-01 (Mapa Leaflet y polígonos)**, **RF-02 (Visor Plotly 3D)**, **RF-06.8 (superposición 3D)**, **RF-06.9 y RF-09 (exportación PNG/PDF)**, **RF-08 (UI comparativa)**, **RF-10 (UI por roles)**.

---

## 2. Checklist de Tareas por Integrante

### Marco
- [ ] `M-01`: Levantar PostgreSQL local / RDS y ejecutar `database/schema.sql` + `database/seed_data.sql`.
- [ ] `M-02`: Verificar login JWT y permisos de los 4 roles (*admin*, *tecnico*, *analista*, *consulta*).
- [ ] `M-03`: Completar CRUD de estaciones, activación/desactivación y polígonos de estudio.
- [ ] `M-04`: Completar importador masivo CSV/Excel de contaminantes (PM2.5, PM10, NO2, SO2, CO, O3) y clima con validación de rangos.
- [ ] `M-05`: Completar endpoints de agregación temporal (día/semana/mes/año) y comparativa entre fechas.
- [ ] `M-06`: Desplegar Base de Datos en **Amazon RDS PostgreSQL** y grabar video paso a paso con cámara.

### Daniel
- [ ] `D-01`: Integrar recorte real DEM (o malla topográfica de alta resolución del Valle de México) en `dem_processor.py`.
- [ ] `D-02`: Validar endpoint `/api/analysis/terrain-3d` entregando mallas `grid_x`, `grid_y`, `elevation_z` y estaciones 3D.
- [ ] `D-03`: Afinar interpoladores **IDW** y **Ordinary Kriging** (`interpolation.py`) distinguiendo mediciones reales vs. estimaciones.
- [ ] `D-04`: Validar detector de puntos críticos, gradiente numérico $\nabla C(x,y)$ y promedio integral sobre polígonos (`critical_zones.py`).
- [ ] `D-05`: Validar conversión de viento a campo vectorial $(u, v)$ (`wind_vectors.py`).
- [ ] `D-06`: Desplegar Backend FastAPI en **Amazon EC2** conectado al RDS de Marco y grabar video paso a paso con cámara.

### Emiliano
- [ ] `E-01`: Conectar `AuthContext` con `/api/auth/login` y restringir vistas según los 4 roles.
- [ ] `E-02`: Completar mapa 2D en `PollutionMap2D.tsx` con estaciones activas/inactivas, dibujo de polígonos y capa de calor.
- [ ] `E-03`: Conectar formularios manuales y `CsvUploader.tsx` para carga de coordenadas y mediciones.
- [ ] `E-04`: Integrar `TerrainViewer3D.tsx` (Plotly 3D `surface` + `scatter3d`) superponiendo la concentración interpolada sobre el terreno.
- [ ] `E-05`: Implementar vista de comparación entre fechas y exportación PNG/PDF en `PdfExporter.tsx`.
- [ ] `E-06`: Desplegar Frontend en **AWS Amplify** (o S3 + CloudFront) conectado al EC2 de Daniel y grabar video paso a paso con cámara.

---

## 3. Entregables de Video para el Domingo (Google Drive)

1. **Video 1 — Marketing (3 a 5 min máx.):** Enfoque comercial/ejecutivo (Emiliano 1:15 min + Daniel 1:30 min + Marco 1:30 min).
2. **Video 2 — Diseño, Código e Implementación (15 a 20 min):** Explicación técnica de arquitectura, código en el IDE y sustento de Cálculo de Varias Variables (~5:45 min cada uno).
3. **Video 3 — Despliegue en AWS (Sin límite de tiempo, rostro en esquina obligatorio):**
   * `01_Despliegue_BD_AWS_RDS_Marco.mp4`
   * `02_Despliegue_Backend_AWS_EC2_Daniel.mp4`
   * `03_Despliegue_Frontend_AWS_Emiliano.mp4`
