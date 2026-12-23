"""Build src/data/maps/<map>Geometry.ts from a local clone of Icarus.

    pip install shapely svgpathtools
    python scripts/build_map_geometry.py ../icarus ascent

Source: https://github.com/SunkenInTime/icarus (Apache-2.0). See NOTICE.

The drawing decides WHERE a line is. Icarus's height model decides whether it
blocks sight: each line is tested at standing eye height above the floor beside
it (the `ground` plane) and one storey, 3 m, higher (the `elevated` plane).
Lines that block neither, such as floor markings and low ledges, are drawn but
are not walls.
"""

import gzip
import json
import math
import re
import sys
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Point, Polygon
from svgpathtools import parse_path

EYE = 1.75
STOREY = 3.0
SIZE = 1000
PIECE = 1.0  # SVG units per tested piece
NEAR = 0.8  # how far a height-model wall may sit from the drawn line


def attr(tag, name):
    found = re.search(rf'\s{name}="([^"]*)"', tag)
    return found.group(1) if found else None


def segments(d):
    """Straight segments of a path; curves become short chords."""
    out = []
    for part in parse_path(d):
        n = 1 if type(part).__name__ in ("Line", "Close") else 6
        pts = [part.point(i / n) for i in range(n + 1)]
        out += [((p.real, p.imag), (q.real, q.imag)) for p, q in zip(pts, pts[1:]) if abs(p - q) > 1e-6]
    return out


def rings_polygon(rings):
    shape = Polygon()
    for ring in rings:
        shape = shape.symmetric_difference(Polygon(list(zip(ring[::2], ring[1::2]))).buffer(0))
    return shape


class Heights:
    def __init__(self, model):
        g = model["ground"]
        v = g["vertices"]
        self.vertices = [v[i : i + 3] for i in range(0, len(v), 3)]
        t = g["triangles"]
        self.triangles = [t[i : i + 3] for i in range(0, len(t), 3)]
        self.ground_tree = STRtree([Polygon([self.vertices[k][:2] for k in tri]) for tri in self.triangles])
        self.bands, shapes = [], []
        for wall in model["walls"]:
            shapes.append(rings_polygon(wall["rings"]))
            base = wall["floorElevationMeters"]
            self.bands.append([(lo + base, math.inf if hi is None else hi + base) for lo, hi in wall["bands"]])
        self.wall_tree = STRtree(shapes)

    def floor(self, x, y):
        for i in self.ground_tree.query(Point(x, y), predicate="intersects"):
            a, b, c = (self.vertices[k] for k in self.triangles[i])
            det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(det) < 1e-9:
                continue
            u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det
            w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det
            return u * a[2] + w * b[2] + (1 - u - w) * c[2]
        return None

    def blocks(self, p, q):
        """(ground, elevated) for one short piece of a drawn line."""
        mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        length = math.dist(p, q)
        nx, ny = -(q[1] - p[1]) / length, (q[0] - p[0]) / length
        floors = [f for s in (-2, 2) if (f := self.floor(mx + nx * s, my + ny * s)) is not None]
        if not floors:
            return (False, False)
        near = self.wall_tree.query(Point(mx, my).buffer(NEAR), predicate="intersects")
        eye = min(floors) + EYE
        return tuple(any(lo <= h <= hi for i in near for lo, hi in self.bands[i]) for h in (eye, eye + STOREY))


def merge(pieces):
    """Join neighbouring collinear pieces that block the same planes."""
    out = []
    for p, q, planes in pieces:
        if out:
            a, b, last = out[-1]
            cross = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
            if last == planes and math.dist(b, p) < 1e-6 and abs(cross) < 1e-3 * math.dist(a, q):
                out[-1] = (a, q, planes)
                continue
        out.append((p, q, planes))
    return out


def main(icarus, name):
    maps = Path(icarus) / "assets" / "maps"
    svg = (maps / f"{name}_map.svg").read_text()
    width, height = map(float, re.search(r'viewBox="0 0 (\S+) (\S+)"', svg).groups())
    heights = Heights(json.loads(gzip.decompress((maps / f"{name}_svg_height_attack.json.gz").read_bytes())))

    floor, sites, lines, thin, circles = [], [], [], [], []
    for tag in dict.fromkeys(re.findall(r"<(?:path|circle)\s[^>]*>", re.sub(r"<mask.*?</mask>", "", svg, flags=re.S))):
        d, fill, stroke = attr(tag, "d"), attr(tag, "fill"), attr(tag, "stroke")
        if tag.startswith("<circle"):
            circles.append([float(attr(tag, k)) for k in ("cx", "cy", "r")])
        elif fill == "#271406":
            floor.append(d)
        elif fill == "#F08234":
            sites.append(d)
        elif stroke == "#B27C40":
            (thin if attr(tag, "stroke-width") else lines).append(d)

    found = {}
    for d in floor + lines + thin:
        pieces = []
        for p, q in segments(d):
            n = max(1, math.ceil(math.dist(p, q) / PIECE))
            at = [(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n) for i in range(n + 1)]
            pieces += [(a, b, heights.blocks(a, b)) for a, b in zip(at, at[1:])]
        for a, b, planes in merge(pieces):
            if any(planes):
                key = tuple(sorted((tuple(round(c, 2) for c in a), tuple(round(c, 2) for c in b))))
                if key[0] != key[1]:
                    found[key] = planes

    scale = 2
    offset = ((SIZE - width * scale) / 2, (SIZE - height * scale) / 2)
    text = Path(icarus, "lib/replay/replay_map_projection.dart").read_text().split("_nativeToAttackSvg =")[1]
    a, b, c, d, e, f = [float(v) for v in re.search(rf"MapValue\.{name}: _Affine\(([^)]*)\)", text).group(1).split(",") if v.strip()]
    grid = [a / 100 * scale, -b / 100 * scale, c * scale + offset[0], d / 100 * scale, -e / 100 * scale, f * scale + offset[1]]
    planes_code = {(True, True): 3, (True, False): 1, (False, True): 2}
    walls = [[*p, *q, planes_code[k]] for (p, q), k in found.items()]

    out = Path(__file__).parent.parent / "src" / "data" / "maps" / f"{name}Geometry.ts"
    out.parent.mkdir(exist_ok=True)
    js = json.dumps
    out.write_text(
        f"""/**
 * GENERATED by scripts/build_map_geometry.py - do not edit by hand.
 *
 * {name.title()} floor plan and walls, adapted from Icarus
 * (https://github.com/SunkenInTime/icarus), Copyright 2026 Dara Adedeji,
 * Apache License 2.0. See NOTICE. The map design belongs to Riot Games.
 */

import type {{ MapGeometry }} from './types.ts'

export const {name.upper()}_GEOMETRY: MapGeometry = {{
  scale: {scale},
  offset: {{ x: {offset[0]:g}, y: {offset[1]:g} }},
  unitsPerMeter: {math.hypot(a, d) * scale:.4f},
  gridToMap: {js([round(v, 8) for v in grid])},
  floor: {js(" ".join(floor))},
  sites: {js(sites)},
  lines: {js(" ".join(lines))},
  thinLines: {js(" ".join(thin))},
  circles: {js(circles)},
  // [x1, y1, x2, y2, planes]; planes: 1 ground, 2 elevated, 3 both
  walls: [
"""
        + "".join(f"    {js(w)},\n" for w in walls)
        + "  ],\n}\n"
    )
    print(name, "walls", len(walls), {k: sum(w[4] == k for w in walls) for k in (1, 2, 3)})


main(*sys.argv[1:])
