"""Lectura de ESRI ASCII Grid en coordenadas WGS84 y alturas en metros."""
import io
import numpy as np


def read_ascii_grid(raw: bytes) -> dict:
    lines = io.StringIO(raw.decode("utf-8-sig"))
    headers = {}
    keys = {"ncols", "nrows", "cellsize", "xllcenter", "yllcenter",
            "xllcorner", "yllcorner", "nodata_value"}
    data = []
    for line in lines:
        parts = line.split()
        if not parts:
            continue
        key = parts[0].lower()
        if not data and key in keys:
            if len(parts) != 2 or key in headers:
                raise ValueError("Cabecera DEM no válida")
            headers[key] = float(parts[1])
        else:
            data.append(line)
    if not {"nrows", "ncols", "cellsize"} <= headers.keys():
        raise ValueError("Faltan dimensiones o cellsize")
    rows, cols = headers["nrows"], headers["ncols"]
    if not (rows.is_integer() and cols.is_integer() and min(rows, cols) >= 2
            and rows * cols <= 1_000_000):
        raise ValueError("Se requieren al menos 2 × 2 y hasta un millón de celdas")
    step = headers["cellsize"]
    if "xllcorner" in headers and "yllcorner" in headers:
        west = headers["xllcorner"] + step / 2
        south = headers["yllcorner"] + step / 2
    elif "xllcenter" in headers and "yllcenter" in headers:
        west, south = headers["xllcenter"], headers["yllcenter"]
    else:
        raise ValueError("Falta el origen del ráster")
    east, north = west + (cols - 1) * step, south + (rows - 1) * step
    if not (step > 0 and -180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError("El DEM debe estar en grados WGS84")
    z = np.loadtxt(data, comments=None, ndmin=2)
    if z.shape != (int(rows), int(cols)) or not np.isfinite(z).all():
        raise ValueError("Dimensiones o elevaciones inválidas")
    if "nodata_value" in headers and (z == headers["nodata_value"]).any():
        raise ValueError("Recorta o rellena las celdas NODATA antes de importar")
    return {"bounds": [west, east, south, north], "z": z[::-1].tolist()}


def resample_grid(grid, size):
    west, east, south, north = grid["bounds"]
    z = np.asarray(grid["z"])
    ny, nx = z.shape
    xs, ys = np.linspace(west, east, size), np.linspace(south, north, size)
    source_x, source_y = np.linspace(west, east, nx), np.linspace(south, north, ny)
    horizontal = np.array([np.interp(xs, source_x, row) for row in z])
    heights = np.array([np.interp(ys, source_y, col) for col in horizontal.T]).T
    lon, lat = np.meshgrid(xs, ys)
    return lon, lat, heights
