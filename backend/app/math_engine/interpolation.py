"""RF-06: Interpolación Espacial de Campos Escalares C(x, y) mediante IDW y Kriging (Daniel).

Distingue explícitamente las mediciones puntuales reales C(x_i, y_i) de la malla continua
estimada en zonas sin sensores directos.
"""
import numpy as np


def interpolate_idw(
    station_lons: np.ndarray,
    station_lats: np.ndarray,
    station_values: np.ndarray,
    grid_lon: np.ndarray,
    grid_lat: np.ndarray,
    power: float = 2.0,
) -> np.ndarray:
    """Ponderación por Distancia Inversa (IDW):
    C(x, y) = sum_i w_i(x,y) * C_i / sum_i w_i(x,y), con w_i = 1 / d((x,y), (x_i,y_i))^p
    """
    dx = grid_lon[..., np.newaxis] - station_lons[np.newaxis, np.newaxis, :]
    dy = grid_lat[..., np.newaxis] - station_lats[np.newaxis, np.newaxis, :]
    distances = np.sqrt(dx**2 + dy**2)
    distances = np.where(distances < 1e-9, 1e-9, distances)

    weights = 1.0 / (distances**power)
    interpolated = np.sum(weights * station_values[np.newaxis, np.newaxis, :], axis=-1) / np.sum(weights, axis=-1)
    return np.round(interpolated, 3)


def interpolate_kriging(
    station_lons: np.ndarray,
    station_lats: np.ndarray,
    station_values: np.ndarray,
    grid_lon: np.ndarray,
    grid_lat: np.ndarray,
) -> np.ndarray:
    """Calcula Kriging ordinario sobre la malla de consulta."""
    from pykrige.ok import OrdinaryKriging

    model = OrdinaryKriging(
        station_lons, station_lats, station_values, variogram_model="spherical",
        verbose=False, enable_plotting=False, pseudo_inv=True,
    )
    values, _ = model.execute("grid", grid_lon[0, :], grid_lat[:, 0])
    return np.round(np.asarray(values, dtype=float), 3)
