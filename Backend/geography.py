"""Validate coastal-city coordinates against the bundled OpenStreetMap polygons."""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

BOUNDARY_PATH = Path(__file__).resolve().parents[1] / "Data" / "coastal_city_boundaries.geojson"


@lru_cache(maxsize=1)
def _boundaries() -> dict:
    with BOUNDARY_PATH.open(encoding="utf-8") as source:
        collection = json.load(source)
    return {
        feature["properties"]["city"].casefold(): feature["geometry"]
        for feature in collection["features"]
    }


def _inside_ring(x: np.ndarray, y: np.ndarray, ring: list) -> np.ndarray:
    """Ray casting, including points on the polygon's outer boundary."""
    inside = np.zeros(len(x), dtype=bool)
    boundary = np.zeros(len(x), dtype=bool)
    x1, y1 = ring[-1]
    for x2, y2 in ring:
        dx, dy = x2 - x1, y2 - y1
        if dx or dy:
            boundary |= (
                (np.abs((x - x1) * dy - (y - y1) * dx) <= 1e-12)
                & (x >= min(x1, x2)) & (x <= max(x1, x2))
                & (y >= min(y1, y2)) & (y <= max(y1, y2))
            )
        if dy:
            inside ^= ((y1 > y) != (y2 > y)) & (x < x1 + (y - y1) * dx / dy)
        x1, y1 = x2, y2
    return inside | boundary


def _inside_geometry(x: np.ndarray, y: np.ndarray, geometry: dict) -> np.ndarray:
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    inside = np.zeros(len(x), dtype=bool)
    for polygon in polygons:
        covered = _inside_ring(x, y, polygon[0])
        for hole in polygon[1:]:
            covered &= ~_inside_ring(x, y, hole)
        inside |= covered
    return inside


def city_coordinate_mask(frame: pd.DataFrame) -> pd.Series:
    """Exclude coastal outliers without relocating or altering source records."""
    accepted = pd.Series(True, index=frame.index)
    for city, geometry in _boundaries().items():
        selected = frame["city"].str.casefold() == city
        if selected.any():
            accepted.loc[selected] = _inside_geometry(
                frame.loc[selected, "longitude"].to_numpy(dtype=float),
                frame.loc[selected, "latitude"].to_numpy(dtype=float),
                geometry,
            )
    return accepted
