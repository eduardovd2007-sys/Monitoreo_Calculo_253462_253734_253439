# Sistema de Monitoreo de Contaminación del Aire

Proyecto de **Cálculo de Varias Variables**. La plataforma combina mediciones de estaciones atmosféricas con interpolación espacial para explorar la concentración de contaminantes en el Valle de México. El mapa 2D ubica las estaciones y el visor 3D muestra cómo se distribuye la concentración sobre el relieve.

## Integrantes

| Integrante | Matrícula | Área de trabajo |
| --- | --- | --- |
| Eduardo Daniel Vázquez Díaz | 253462 | Motor matemático, interpolación y despliegue de la API |
| Ángel Marco Martínez Cobos | 253734 | Base de datos, autenticación y API de estaciones y mediciones |
| Rey Emiliano Romero Suarez | 253439 | Interfaz web, mapas 2D y 3D y exportación de reportes |

## Recorrido por la aplicación

- **Mapa 2D y visor 3D.** Selecciona el contaminante, el periodo y la malla. Compara las lecturas por estación con la superficie interpolada y explora el relieve, el viento y los polígonos de estudio.
- **Análisis temporal y reportes.** Compara concentraciones a lo largo del tiempo, identifica máximos por zona y exporta resultados en PDF, PNG o CSV según la vista.
- **Datos y carga masiva.** Administra estaciones y lecturas, consulta el historial meteorológico e importa datos de ejemplo o un modelo de elevación ESRI ASCII Grid.
- **Administración.** Gestiona usuarios, roles y umbrales. El sistema distingue los perfiles de administrador, técnico, analista y consulta.

[Ver el video de presentación (3 min 30 s)](media/Monitoreo_Atmosferico_3min30.mp4) · [Abrir la aplicación en AWS Learner Lab](https://98-91-164-125.sslip.io/)

## Ejecutar en local

Con Git y Docker Compose instalados, ejecuta lo siguiente desde una terminal.

```bash
git clone https://github.com/eduardovd2007-sys/Monitoreo_Calculo_253462_253734_253439.git
cd Monitoreo_Calculo_253462_253734_253439
docker compose up --build
```

Abre [la interfaz local](http://localhost:5173) o [la documentación interactiva de la API](http://localhost:8000/docs). En el primer arranque con un volumen vacío, PostgreSQL carga el esquema y los datos iniciales de la carpeta `database/`. Para detener los servicios y conservar los datos, ejecuta `docker compose down`. Las credenciales de ejemplo de Compose son para desarrollo local.

## Organización del proyecto

| Carpeta | Contenido |
| --- | --- |
| `frontend/` | React, TypeScript, Vite, Leaflet y Plotly |
| `backend/` | API FastAPI, autenticación, motor matemático y pruebas |
| `database/` | Esquema PostgreSQL, datos iniciales y archivos de importación |
| `docs/` | Contratos de la API, fundamento matemático y guía de despliegue |
| `media/` | Video de presentación de la plataforma |

## Despliegue y documentación

En AWS Learner Lab, Nginx sirve la interfaz por HTTPS y reenvía las peticiones de la API al contenedor en EC2. La API se conecta a PostgreSQL en Amazon RDS con verificación del certificado. La disponibilidad de la demostración depende de que el laboratorio esté activo.

- [Fundamento matemático](docs/FUNDAMENTO_MATEMATICO.md)
- [Contratos de la API](docs/CONTRATOS_API.md)
- [Guía de despliegue en AWS](docs/GUIA_DESPLIEGUE_AWS.md)
- [Plan de trabajo del equipo](PLAN_EQUIPO.md)
