"""Regression checks for offshore exclusion and truthful marker placement."""

import unittest

import numpy as np
import pandas as pd

from Backend.filters_api import _aggregate_hotspots, _load_data, _summarize
from Backend.geography import _inside_geometry, city_coordinate_mask


class GeographyTests(unittest.TestCase):
    def test_known_city_and_offshore_points(self):
        frame = pd.DataFrame([
            {"city": "Mumbai", "latitude": 19.076, "longitude": 72.8777},
            {"city": "Mumbai", "latitude": 19.0, "longitude": 72.7},
            {"city": "Chennai", "latitude": 13.05, "longitude": 80.25},
            {"city": "Chennai", "latitude": 12.9, "longitude": 80.3},
        ])
        self.assertEqual(city_coordinate_mask(frame).tolist(), [True, False, True, False])

    def test_polygon_holes_and_disjoint_islands(self):
        geometry = {"type": "MultiPolygon", "coordinates": [
            [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]],
            [[[6, 6], [8, 6], [8, 8], [6, 8], [6, 6]]],
        ]}
        result = _inside_geometry(np.array([0., .5, 1.5, 5., 7.]), np.array([0., .5, 1.5, 5., 7.]), geometry)
        self.assertEqual(result.tolist(), [True, True, False, False, True])

    def test_coastal_markers_use_accepted_source_coordinates(self):
        frame = _load_data()
        for city in ["Mumbai", "Chennai"]:
            rows = frame[frame["city"] == city]
            accepted = rows[city_coordinate_mask(rows)]
            originals = set(zip(accepted["latitude"], accepted["longitude"]))
            zones = _aggregate_hotspots(rows)
            self.assertTrue(zones)
            self.assertLess(len(accepted), len(rows))
            self.assertEqual(sum(zone["accident_count"] for zone in zones), len(accepted))
            for zone in zones:
                self.assertIn((zone["latitude"], zone["longitude"]), originals)

    def test_unmapped_records_are_reported_without_losing_city_totals(self):
        frame = _load_data()
        for city in ["Mumbai", "Chennai"]:
            rows = frame[frame["city"] == city]
            stats, _ = _summarize(rows)
            self.assertEqual(stats["total_accidents"], len(rows))
            self.assertEqual(stats["mapped_accidents"] + stats["unmapped_accidents"], len(rows))
            self.assertGreater(stats["unmapped_accidents"], 0)


if __name__ == "__main__":
    unittest.main()
