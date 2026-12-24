"""Which part of the map belongs to which named place, and the borders between them.

Every spot of the floor belongs to the place with the shortest WALK to it, so a
place never reaches through a wall. The marked plant area belongs to its site,
except around another place whose own point lies on it. The game only gives a point for each place, not its edges, so the borders
are this app's estimate.

Every script and the app look places up in this file, so a percentage for
"A Link" covers exactly the area drawn on the map.

Output, src/data/maps/areas/<map>.json, in drawing units:
  names    the places
  rows     for each strip of the map, one unit high: how many strips in a row are
           the same, then [place, width] pairs from left to right. Spots outside the
           floor take the closest floor, since a player can lean over an edge.
  borders  the borders as one SVG path

    pip install numpy scipy shapely svgpathtools
    python scripts/build_map_areas.py
"""
import collections
import itertools
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.geometry import LineString
from shapely.ops import linemerge
from svgpathtools import parse_path

from map_places import PLACES

MAPS = Path(__file__).parent.parent / "src" / "data" / "maps"
FINE = 2          # squares per drawing unit
SMOOTH = 0.8      # how far a drawn border may lie from the real one, in drawing units
SHORTEST = 3      # borders shorter than this are corners touching, in drawing units
STEPS = ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1))


def inside(d, size):
    """The squares inside an SVG path."""
    out = np.zeros(size, bool)
    for ring in parse_path(d).continuous_subpaths():
        points = []
        for part in ring:
            n = 1 if type(part).__name__ in ("Line", "Close") else 6
            points += [part.point(i / n) for i in range(n)]
        if len(points) > 2:
            layer = Image.new("1", size[::-1])
            ImageDraw.Draw(layer).polygon([(p.real * FINE, p.imag * FINE) for p in points], fill=1)
            out ^= np.array(layer)
    return out


def closest_walk(floor, centres):
    """For each square of the floor, the index of the place with the shortest walk."""
    h, w = floor.shape
    ys, xs = np.nonzero(floor)
    number = -np.ones(floor.shape, int)
    number[ys, xs] = np.arange(len(ys))
    a, b, far = [], [], []
    for dy, dx in STEPS:
        one = number[: h - dy, max(0, -dx) : w - max(0, dx)]
        two = number[dy:, max(0, dx) : w + min(0, dx)]
        ok = (one >= 0) & (two >= 0)
        a.append(one[ok])
        b.append(two[ok])
        far.append(np.full(ok.sum(), np.hypot(dy, dx)))
    graph = coo_matrix((np.concatenate(far), (np.concatenate(a), np.concatenate(b))), (len(ys), len(ys))).tocsr()
    start = [int(np.argmin((xs - x * FINE) ** 2 + (ys - y * FINE) ** 2)) for x, y in centres]
    _, _, source = dijkstra(graph, directed=False, indices=start, min_only=True, return_predecessors=True)
    place = {s: i for i, s in enumerate(start)}
    out = -np.ones(floor.shape, int)
    out[ys, xs] = [place.get(s, -1) for s in source]
    return out


def borders(owner, floor):
    """Lines between squares of different places, joined and smoothed."""
    lines = collections.defaultdict(list)
    for y, x in zip(*np.nonzero((owner[:, 1:] != owner[:, :-1]) & floor[:, 1:] & floor[:, :-1])):
        lines[tuple(sorted((owner[y, x], owner[y, x + 1])))].append(((x + 1, y), (x + 1, y + 1)))
    for y, x in zip(*np.nonzero((owner[1:] != owner[:-1]) & floor[1:] & floor[:-1])):
        lines[tuple(sorted((owner[y, x], owner[y + 1, x])))].append(((x, y + 1), (x + 1, y + 1)))
    path = []
    for pair in sorted(lines):
        merged = linemerge([LineString(e) for e in lines[pair]])
        for line in getattr(merged, "geoms", [merged]):
            line = line.simplify(SMOOTH * FINE)
            if line.length >= SHORTEST * FINE:
                path.append("M" + "L".join(f"{x / FINE:g} {y / FINE:g}" for x, y in line.coords))
    return "".join(path)


def build(name):
    text = (MAPS / f"{name}Geometry.ts").read_text()
    floor_path = re.search(r'floor: "([^"]*)"', text).group(1)
    sites = json.loads(re.search(r"sites: (\[.*?\]),\n", text, re.S).group(1))
    x0, x1, y0, y1 = parse_path(floor_path).bbox()
    size = (int(y1 + 4) * FINE, int(x1 + 4) * FINE)
    floor = inside(floor_path, size)
    names = list(PLACES[name])
    centres = np.array([PLACES[name][n][:2] for n in names], float)
    owner = closest_walk(floor, centres)
    for d in sites:
        area = inside(d, size) & floor
        middle = np.argwhere(area).mean(axis=0)[::-1] / FINE
        site = min((i for i, n in enumerate(names) if n.endswith(" Site")), key=lambda i: np.hypot(*(centres[i] - middle)))
        others = [i for i, (x, y) in enumerate(centres) if i != site and area[int(y * FINE), int(x * FINE)]]
        owner[area & ~np.isin(owner, others)] = site
    # A floor no place can walk to, and everything outside the floor, take the closest known square.
    near = ndimage.distance_transform_edt(owner < 0, return_distances=False, return_indices=True)
    cut_off = floor & (owner < 0)
    owner = owner[tuple(near)]
    rows = []
    for strip in owner[::FINE, ::FINE]:
        runs = [v for k, g in itertools.groupby(strip.tolist()) for v in (k, len(list(g)))]
        if rows and rows[-1][1:] == runs:
            rows[-1][0] += 1
        else:
            rows.append([1, *runs])
    out = MAPS / "areas" / f"{name}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps({"names": names, "rows": rows, "borders": borders(owner, floor)}, separators=(",", ":")))
    print(name, len(names), "places,", out.stat().st_size // 1024, "KB,", f"{100 * cut_off.sum() / floor.sum():.1f}% of the floor is cut off")
    return owner, floor, names, centres


if __name__ == "__main__":
    for m in PLACES:
        build(m)
