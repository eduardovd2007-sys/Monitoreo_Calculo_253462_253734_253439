"""RF-07: Gradiente ∇C, Puntos Críticos (Máximos) e Integral Doble de Concentración Media (Daniel)."""
import numpy as np


def analyze_scalar_field(
    grid_lon: np.ndarray,
    grid_lat: np.ndarray,
    concentration_c: np.ndarray,
) -> dict:
    """Calcula derivadas parciales numéricas, magnitud del gradiente, extremo global
    y valor promedio mediante integración doble numérica (regla del trapecio 2D).
    """
    dlat = float(abs(grid_lat[1, 0] - grid_lat[0, 0])) if grid_lat.shape[0] > 1 else 1.0
    dlon = float(abs(grid_lon[0, 1] - grid_lon[0, 0])) if grid_lon.shape[1] > 1 else 1.0

    # Derivadas parciales: dC/dy (latitud) y dC/dx (longitud)
    dc_dy, dc_dx = np.gradient(concentration_c, dlat, dlon)
    gradient_norm = np.sqrt(dc_dx**2 + dc_dy**2)

    # Extremo máximo absoluto dentro de la región compacta D
    max_idx = np.unravel_index(np.argmax(concentration_c), concentration_c.shape)
    hotspot_lon = float(grid_lon[max_idx])
    hotspot_lat = float(grid_lat[max_idx])

    # Integral doble numérica: Promedio = (1 / Área(D)) * ∬_D C(x, y) dx dy
    integral_x = np.trapezoid(concentration_c, x=grid_lon[0, :], axis=1)
    double_integral = float(np.trapezoid(integral_x, x=grid_lat[:, 0]))
    domain_area = float((grid_lon[0, -1] - grid_lon[0, 0]) * (grid_lat[-1, 0] - grid_lat[0, 0]))
    spatial_mean = double_integral / domain_area if domain_area > 0 else float(np.mean(concentration_c))

    return {
        "max_value": round(float(np.max(concentration_c)), 3),
        "min_value": round(float(np.min(concentration_c)), 3),
        "arithmetic_mean": round(float(np.mean(concentration_c)), 3),
        "spatial_mean_integral": round(float(spatial_mean), 3),
        "hotspot_lon": round(hotspot_lon, 5),
        "hotspot_lat": round(hotspot_lat, 5),
        "max_gradient_magnitude": round(float(np.max(gradient_norm)), 3),
    }
