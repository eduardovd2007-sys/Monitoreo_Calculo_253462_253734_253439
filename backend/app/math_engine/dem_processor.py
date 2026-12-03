"""RF-02: Procesamiento de Modelos Digitales de Elevación (DEM) z = h(x, y) (Daniel).

Modela la superficie topográfica tridimensional del terreno a partir de una malla
importada (CSV/ASCII DEM) o genera un relieve paramétrico realista de cuenca montañosa
(inspirado en el Valle de México: ~2240 m.s.n.m. en planicie y laderas de >2600 m).
"""
import numpy as np


def generate_terrain_mesh(
    lon_min: float = -99.32,
    lon_max: float = -98.98,
    lat_min: float = 19.24,
    lat_max: float = 19.58,
    grid_size: int = 45,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Construye las matrices (X, Y, Z) donde Z = h(X, Y) en m.s.n.m."""
    lons = np.linspace(lon_min, lon_max, grid_size)
    lats = np.linspace(lat_min, lat_max, grid_size)
    grid_lon, grid_lat = np.meshgrid(lons, lats)

    # Base de la cuenca lacustre (~2240 m.s.n.m.) + cordilleras perimetrales suaves
    base = 2240.0
    sierra_poniente = 420.0 * np.exp(-(((grid_lon + 99.30) / 0.08) ** 2 + ((grid_lat - 19.36) / 0.16) ** 2))
    ajusco_sur = 520.0 * np.exp(-(((grid_lon + 99.21) / 0.13) ** 2 + ((grid_lat - 19.24) / 0.07) ** 2))
    guadalupe_norte = 260.0 * np.exp(-(((grid_lon + 99.13) / 0.06) ** 2 + ((grid_lat - 19.56) / 0.04) ** 2))

    elevation_z = base + sierra_poniente + ajusco_sur + guadalupe_norte
    return grid_lon, grid_lat, np.round(elevation_z, 2)


def sample_elevation_at_point(lon: float, lat: float) -> float:
    """Evalúa h(x_0, y_0) para estimar m.s.n.m. en cualquier coordenada."""
    _, _, z = generate_terrain_mesh(lon, lon, lat, lat, grid_size=1)
    return float(z[0, 0])
