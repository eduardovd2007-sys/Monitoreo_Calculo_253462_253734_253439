import unittest
import numpy as np
from app.math_engine.ascii_dem import read_ascii_grid, resample_grid


class TestAsciiDEM(unittest.TestCase):
    header = b"ncols 2\nnrows 2\nxllcorner -100\nyllcorner 19\ncellsize 0.1\nNODATA_value -9999\n"

    def test_orientation_and_bilinear_height(self):
        grid = read_ascii_grid(self.header + b"30 40\n10 20")
        x, y, z = resample_grid(grid, 3)
        np.testing.assert_allclose(z, [[10, 15, 20], [20, 25, 30], [30, 35, 40]])
        self.assertAlmostEqual(x[0, 0], -99.95)
        self.assertAlmostEqual(y[-1, 0], 19.15)

    def test_incomplete_or_invalid_rasters(self):
        for rows in [b"1 2", b"1 2\n3 -9999", b"nan 2\n3 4", b"1 2\n3 x"]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                read_ascii_grid(self.header + rows)

    def test_projected_coordinates_rejected(self):
        with self.assertRaises(ValueError):
            read_ascii_grid(self.header.replace(b"-100", b"390000") + b"1 2\n3 4")
