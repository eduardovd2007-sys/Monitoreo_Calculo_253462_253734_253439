# Contratos JSON de la API (Acuerdo Marco – Daniel – Emiliano)

Todos los endpoints cuelgan de `/api`. Autenticación mediante header `Authorization: Bearer <token>`.

## 1. Autenticación y Roles (`Marco` -> `Emiliano`)
* **`POST /api/auth/login`**
  * Request: `{ "email": "admin@monitoreo.mx", "password": "secret" }`
  * Response:
    ```json
    {
      "access_token": "eyJhbG...",
      "token_type": "bearer",
      "user": {
        "id": 1,
        "full_name": "Marco Admin",
        "email": "admin@monitoreo.mx",
        "role": "administrador"
      }
    }
    ```
  * Valores válidos de `role`: `"administrador"`, `"tecnico"`, `"analista"`, `"consulta"`.

## 2. Estaciones y Polígonos (`Marco` -> `Emiliano` & `Daniel`)
* **`GET /api/stations`**
  * Response:
    ```json
    [
      {
        "id": 1,
        "code": "MER",
        "name": "Merced",
        "description": "Estación Centro-Oriente SINAICA",
        "latitude": 19.4246,
        "longitude": -99.1196,
        "elevation_msnm": 2245.0,
        "is_active": true
      }
    ]
    ```

## 3. Terreno 3D e Interpolación Espacial (`Daniel` -> `Emiliano`)
* **`GET /api/analysis/interpolation`**
  * Query params: `pollutant=PM25&method=idw|kriging&timestamp=2026-11-28T12:00:00&grid_size=50`
  * Response:
    ```json
    {
      "pollutant": "PM25",
      "unit": "ug/m3",
      "method": "kriging",
      "grid_lon": [[-99.30, -99.29], [-99.30, -99.29]],
      "grid_lat": [[19.25, 19.25], [19.26, 19.26]],
      "elevation_z": [[2280.5, 2275.0], [2290.1, 2282.4]],
      "estimated_concentration": [[42.1, 45.8], [39.4, 44.0]],
      "measured_stations": [
        {
          "station_id": 1,
          "code": "MER",
          "name": "Merced",
          "longitude": -99.1196,
          "latitude": 19.4246,
          "elevation_msnm": 2245.0,
          "measured_value": 58.4,
          "is_measured": true
        }
      ],
      "critical_analysis": {
        "max_value": 64.2,
        "min_value": 18.5,
        "spatial_mean_integral": 38.9,
        "hotspot_lon": -99.1210,
        "hotspot_lat": 19.4280,
        "max_gradient_magnitude": 14.7
      }
    }
    ```
