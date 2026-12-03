"""RF-05: Modelado del Viento como Campo Vectorial V(x, y) = (u, v) (Daniel)."""
import math


def wind_polar_to_cartesian(speed_ms: float, direction_deg: float) -> tuple[float, float]:
    """Convierte rapidez (m/s) y dirección meteorológica (de donde sopla el viento en grados
    desde el Norte) al vector matemático (u, v) hacia donde se desplaza la pluma.
    """
    # En meteorología, 0° es viento del Norte (se mueve hacia el Sur: v < 0)
    rad = math.radians(direction_deg)
    u = -speed_ms * math.sin(rad)
    v = -speed_ms * math.cos(rad)
    return round(u, 3), round(v, 3)
