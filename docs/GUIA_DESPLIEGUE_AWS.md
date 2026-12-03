# Guía de Despliegue Seguro en AWS Academy Learner Lab (Paso a Paso para Videos)

> **Regla de oro para el video:** Mostrar explícitamente en cámara cómo configuran las **reglas de IPs conocidas (`/32`)**, el encadenamiento de **Security Groups**, los **certificados SSL/TLS** (en RDS y en HTTPS) y el ocultamiento de puertos internos. Eso demuestra dominio real de seguridad en la nube.

---

## Reglas Generales para AWS Academy Learner Lab
1. **Región obligatoria:** Trabajar siempre en **`us-east-1` (N. Virginia)**.
2. **Misma cuenta del equipo:** Desplegar RDS, EC2 y S3/CloudFront en el mismo Learner Lab para que compartan la misma **VPC** y puedan encadenar *Security Groups*.
3. **Cuidado del crédito virtual:** Usar `db.t3.micro` en RDS y `t3.small` en EC2, y asignar una **Elastic IP** a EC2 para que su IP pública no cambie cuando se reinicie el reloj de 4 horas del laboratorio.

---

## Matriz de Seguridad de Red (Principio de Mínimo Privilegio)

| Capa / Servicio | Security Group | Puerto | Origen Permitido (Inbound) | Justificación de Seguridad |
| :--- | :--- | :---: | :--- | :--- |
| **BD PostgreSQL (Marco)** | `monitoreo-rds-sg` | `5432` | `monitoreo-ec2-sg` + `<IP_MARCO>/32` | **Prohibido `0.0.0.0/0`**. Solo el servidor EC2 y la IP conocida de administración pueden tocar la BD. |
| **SSH Servidor (Daniel)** | `monitoreo-ec2-sg` | `22` | `<IP_DANIEL>/32` (**My IP**) | Evita ataques de fuerza bruta SSH desde internet; exige llave `.pem` (`chmod 400`). |
| **Web / API (Daniel)** | `monitoreo-ec2-sg` | `80`, `443` | `0.0.0.0/0` | Tráfico público recibido únicamente por **Nginx** con TLS; `80` redirige a `443`. |
| **Uvicorn Interno** | *(Loopback local)* | `8000` | `127.0.0.1` (Cerrado en AWS) | El contenedor FastAPI nunca se expone directo a internet (`127.0.0.1:8000:8000`). |

---

## Video 1: Base de Datos Segura en Amazon RDS + SSL — **Marco**

1. **Crear Security Group `monitoreo-rds-sg` (EC2 -> Security Groups):**
   * *Inbound Rule 1:* `PostgreSQL (5432)` -> Source: **`My IP`** (detecta automáticamente tu IP pública `/32` conocida para correr migraciones).
   * *(En cuanto Daniel cree `monitoreo-ec2-sg`, agregar Inbound Rule 2: `PostgreSQL (5432)` -> Source: `monitoreo-ec2-sg`).*
2. **Crear Instancia RDS PostgreSQL (`monitoreo-contaminacion-db`):**
   * Engine: **PostgreSQL 16** | Template: **Free tier / Dev-Test** (`db.t3.micro`, Single-AZ).
   * Desactivar *Performance Insights* y *Enhanced Monitoring* (evita bloqueos de roles IAM en Learner Lab).
   * VPC Security Group: Seleccionar `monitoreo-rds-sg`.
   * Encriptación en reposo (*Enable encryption*): **Activada**.
3. **Descargar Certificado Oficial de AWS RDS y Conectar con Cifrado SSL (`verify-full`):**
   ```bash
   # Descargar bundle oficial de certificados raíz de Amazon RDS
   curl -sS https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o database/rds-global-bundle.pem

   # Crear BD y cargar esquema usando canal cifrado TLS verificando certificado
   psql "host=<RDS_ENDPOINT>.rds.amazonaws.com port=5432 dbname=postgres user=monitoreo_admin sslmode=verify-full sslrootcert=database/rds-global-bundle.pem" -c "CREATE DATABASE monitoreo_aire;"
   psql "host=<RDS_ENDPOINT>.rds.amazonaws.com port=5432 dbname=monitoreo_aire user=monitoreo_admin sslmode=verify-full sslrootcert=database/rds-global-bundle.pem" -f database/schema.sql
   psql "host=<RDS_ENDPOINT>.rds.amazonaws.com port=5432 dbname=monitoreo_aire user=monitoreo_admin sslmode=verify-full sslrootcert=database/rds-global-bundle.pem" -f database/seed_data.sql
   ```
4. **Demostración en el video:** Mostrar la conexión SSL activa (`SSL connection (protocol: TLSv1.3...)`), listar tablas con `\dt` y consultar las estaciones cargadas.

---

## Video 2: Servidor Backend EC2 + Elastic IP + Certificado HTTPS (Let's Encrypt) — **Daniel**

1. **Crear Security Group `monitoreo-ec2-sg`:**
   * `SSH (22)` -> Source: **`My IP`** (`<IP_CONOCIDA_DANIEL>/32`).
   * `HTTP (80)` -> Source: `0.0.0.0/0`.
   * `HTTPS (443)` -> Source: `0.0.0.0/0`.
   * *(No abrir el puerto 8000).*
2. **Lanzar EC2 Ubuntu 24.04 (`t3.small`) y fijar Elastic IP:**
   * Usar la llave del laboratorio (`labsuser.pem` / `vockey.pem`) o crear `monitoreo-key.pem`.
   * Ir a **EC2 -> Elastic IPs -> Allocate Elastic IP -> Associate** con `monitoreo-backend-ec2`.
   * Con tu Elastic IP (ejemplo `54.160.20.30`), tu dominio DNS automático para certificado es `54-160-20-30.sslip.io` (con guiones).
3. **Proteger llave SSH, conectar y desplegar en `127.0.0.1:8000`:**
   ```bash
   chmod 400 monitoreo-key.pem
   ssh -i monitoreo-key.pem ubuntu@<ELASTIC_IP>

   sudo apt update && sudo apt install -y docker.io nginx certbot python3-certbot-nginx git curl
   git clone https://github.com/angelcobos380-art/Monitoreo_ContaminacionAire.git app && cd app/backend

   # Descargar certificado raíz RDS dentro del servidor EC2
   curl -sS https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o rds-global-bundle.pem
   ```
4. **Crear archivo `.env` protegido (`chmod 600`) con SSL hacia RDS y CORS restringido:**
   ```bash
   cat <<EOF > .env
   DATABASE_URL=postgresql://monitoreo_admin:<PASSWORD>@<RDS_ENDPOINT>.rds.amazonaws.com:5432/monitoreo_aire?sslmode=require
   JWT_SECRET_KEY=$(openssl rand -hex 32)
   CORS_ORIGINS=https://<DOMINIO_CLOUDFRONT_EMILIANO>.cloudfront.net,http://localhost:5173
   EOF
   chmod 600 .env

   sudo docker build -t monitoreo-api .
   # Escucha SOLO en 127.0.0.1:8000 (inaccesible sin pasar por Nginx HTTPS)
   sudo docker run -d --name api --restart always -p 127.0.0.1:8000:8000 --env-file .env monitoreo-api
   ```
5. **Emitir Certificado SSL/TLS Gratuito con Certbot + Nginx:**
   ```bash
   sudo cp nginx.conf.example /etc/nginx/sites-available/default
   # Reemplazar server_name por <IP-CON-GUIONES>.sslip.io en /etc/nginx/sites-available/default
   sudo sed -i "s/server_name _;/server_name <IP-CON-GUIONES>.sslip.io;/" /etc/nginx/sites-available/default
   sudo nginx -t && sudo systemctl reload nginx

   # Generar certificado HTTPS válido y redirección automática 80 -> 443
   sudo certbot --nginx -d <IP-CON-GUIONES>.sslip.io --non-interactive --agree-tos -m analista@monitoreo.mx --redirect
   ```
6. **Demostración en el video:** Abrir `https://<IP-CON-GUIONES>.sslip.io/docs`, mostrar el candado HTTPS válido en el navegador y ejecutar la interpolación Kriging conectada por SSL a RDS.

---

## Video 3: Frontend en Amazon S3 + Certificado HTTPS CloudFront — **Emiliano**

*(En AWS Academy Learner Lab usamos **S3 + CloudFront** en lugar de Amplify para evitar bloqueos de roles IAM y contar con certificado HTTPS oficial de Amazon).*

1. **Compilar Frontend apuntando al dominio HTTPS del Backend de Daniel:**
   ```bash
   cd frontend
   echo "VITE_API_URL=https://<IP-CON-GUIONES>.sslip.io" > .env
   npm install && npm run build
   ```
2. **Crear Bucket privado/controlado en Amazon S3:**
   * Nombre único: `monitoreo-aire-front-2026-<equipo>`.
   * Región: `us-east-1`.
   * Subir el contenido de la carpeta `frontend/dist/` a la raíz del bucket.
3. **Crear Distribución CloudFront con Certificado TLS de AWS y Origin Access Control (OAC):**
   * Ir a **CloudFront -> Create distribution**.
   * *Origin domain:* seleccionar el bucket S3 creado.
   * *Origin access:* elegir **Origin access control settings (recommended)** (mantiene el bucket S3 cerrado al público directo; solo CloudFront puede leerlo) y copiar la política que CloudFront genera en **S3 -> Permissions -> Bucket Policy**.
   * *Viewer protocol policy:* **Redirect HTTP to HTTPS** (activa el certificado SSL/TLS `*.cloudfront.net`).
   * *Default root object:* `index.html`.
   * *(En Error Pages, mapear `403`/`404` -> `/index.html` con código `200` para rutas SPA de React).*
4. **Actualizar `CORS_ORIGINS` en EC2 (si aún no tenía el dominio CloudFront)** con `https://<ID>.cloudfront.net` y reiniciar contenedor `sudo docker restart api`.
5. **Demostración final End-to-End en el video:** Abrir `https://<ID>.cloudfront.net` mostrando el candado SSL, iniciar sesión con JWT, visualizar estaciones reales desde RDS, rotar el modelo 3D interpolado en EC2 y descargar el reporte PDF.
