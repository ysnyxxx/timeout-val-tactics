"""Where a skill most likely ends up. An ESTIMATE: GRID has no landing location for any skill.

GRID does have where the player stood and which way they looked. That is enough for:

  Omen's Dark Cover   Aimed at the spot itself, so the aim gives the line but not the distance.
                      Pros smoke the same few spots from many places, so their lines cross there.
                      `SmokeSpots` finds the crossings, and a smoke counts for one only when the
                      line points at it clearly better than at any other. Checked: the two halves
                      of the matches give the same spots.
  Thrown skills       Flown through the air with one speed and gravity per throw class. Speed,
                      gravity and tilt were fitted to 4,566 hits in the GRID feed (first damage of a
                      fire or grenade): half the hits are within 5.3 m of the estimate and three in
                      four within 7.9 m, while the player hit can stand 4.5 m from the middle anyway.

For other aimed skills only the direction is kept, and nothing for skills placed on the map
screen (such as Ruse and Sky Smoke) or right next to the player (such as traps). Arrows fly
further when charged and the feed does not say how long, so they only get a direction too.
"""
import math
import numpy as np
from scipy import ndimage

from build_map_areas import FINE, MAPS, inside

SMOKES = {"dark-cover"}
# speed m/s, gravity m/s2
SLOW, FAST = (20, 6.86), (24, 6.86)
# skill -> throw class, longest time in the air before it drops
THROWN = {
    "snake-bite": (FAST, None), "incendiary": (FAST, None), "razorvine": (FAST, None), "meddle": (FAST, None),
    "slow-orb": (FAST, None), "storm-surge": (FAST, None), "m-pulse": (FAST, None), "saturate": (FAST, 1),
    "hot-hands": (SLOW, 1.5), "nanoswarm": (SLOW, None), "frag-ment": (SLOW, None), "mosh-pit": (SLOW, None),
    "poison-cloud": (SLOW, None), "gravnet": (SLOW, None), "seize": (SLOW, 1.5), "haunt": (SLOW, 1.5),
    "chokehold": (SLOW, None), "displacement": (SLOW, None),
}
# Aimed, but the end is unknown or follows from the direction alone. The app knows which.
AIMED = {
    "aftershock", "flashpoint", "fault-line", "rolling-thunder", "stim-beacon", "cyber-cage", "annihilation",
    "barrier-mesh", "nightfall", "prowler", "dizzy", "thrash", "wingman", "high-tide", "reckoning", "flashbulb",
    "suspension", "contingency", "undercut", "kill-contract", "cloudburst", "flash-drive", "zero-point", "bassquake",
    "fast-lane", "relay-bolt", "paranoia", "blaze", "curveball", "boom-bot", "paint-shells", "blast-pack",
    "showstopper", "trailblazer", "guiding-light", "owl-drone", "recon-bolt", "shock-bolt", "hunter's-fury",
    "special-delivery", "stealth-drone", "toxic-screen", "convergent-paths", "blindside", "fakeout",
}
EYE_M, WALL_M, STEP_M, FAR_M = 1.5, 6, 0.5, 80
NEAR_SMOKE_M, SPREAD_M, SPREAD_AIM, OTHER = 5, 1.2, 0.015, 3 / (2 * math.pi)
MIN_SMOKE_SHARE, SURE, MIN_SMOKES = 0.02, 0.6, 300
SAME_END_M, SAME_AIM_DEG, SAME_FROM_M, MOST, AIM_M = 5, 10, 5, 3, 30


class Field:
    """The floor and its height on one map, in drawing units."""

    def __init__(self, name, matrix, casts):
        self.matrix = np.array(matrix[:6], float).reshape(2, 3)
        self.metre = math.hypot(matrix[0], matrix[3]) * 100
        drawing = (MAPS / f"{name}Geometry.ts").read_text().split('floor: "')[1].split('"')[0]
        size = math.ceil(max(float(v) for v in _numbers(drawing))) + 20
        self.floor = inside(drawing, (size * FINE, size * FINE))
        # Players stand on the floor, so the middle height of the casts is the height of the floor.
        n = int(size / self.metre) + 2
        heights = [[[] for _ in range(n)] for _ in range(n)]
        for (x, y), c in zip(self.to_map([c["p"][:2] for c in casts]) / self.metre, casts):
            if 0 <= x < n and 0 <= y < n:
                heights[int(y)][int(x)].append(c["p"][2])
        height = np.array([[np.median(v) if len(v) > 2 else np.nan for v in row] for row in heights])
        near = ndimage.distance_transform_edt(np.isnan(height), return_distances=False, return_indices=True)
        self.height = height[tuple(near)] / 100

    def to_map(self, points):
        return np.asarray(points, float) @ self.matrix[:, :2].T + self.matrix[:, 2]

    def to_grid(self, points):
        return (np.asarray(points, float) - self.matrix[:, 2]) @ np.linalg.inv(self.matrix[:, :2]).T

    def on_floor(self, p):
        i = np.clip((p * FINE).astype(int), 0, len(self.floor) - 1)
        return self.floor[i[..., 1], i[..., 0]]

    def ground(self, p):
        i = np.clip((p / self.metre).astype(int), 0, len(self.height) - 1)
        return self.height[i[..., 1], i[..., 0]]


def _numbers(path):
    return "".join(c if c.isdigit() or c in ".-" else " " for c in path).split()


def throw_ends(field, ability, casts):
    """Where each throw lands, in GRID units. None when the throw can't be followed."""
    (speed, gravity), air = THROWN[ability]
    at, view = np.array([c["p"] for c in casts], float), np.array([c["v"] for c in casts], float)
    flat = np.maximum(np.hypot(view[:, 0], view[:, 1]), 1e-6)
    pitch = np.arcsin(np.clip(view[:, 2], -1, 1))
    # The game throws a bit above the crosshair, less so for a high throw.
    up = np.clip(pitch + np.radians(np.where((speed == FAST[0]) & (pitch > math.radians(35)), 5, 10)), -1.5, 1.5)
    far = np.arange(STEP_M, FAR_M, STEP_M)[None]
    across = speed * np.cos(up)[:, None]
    z = at[:, 2:] / 100 + EYE_M + far * np.tan(up)[:, None] - gravity * (far / across) ** 2 / 2
    if air is not None:
        z = np.where(far > air * across, -math.inf, z)
    path = at[:, None, :2] + (view[:, :2] / flat[:, None])[:, None] * far[..., None] * 100
    drawn = field.to_map(path)
    floor, ground = field.on_floor(drawn), field.ground(drawn)
    lands = floor & (z <= ground)
    wall = ~floor & (z < ground + WALL_M) & (far > 1)
    stop = lands | wall
    first = stop.argmax(1)
    out = []
    for i, k in enumerate(first):
        # Fast throws aimed a bit up go over some walls and not others, and the heights are not in the data.
        unsure = speed == FAST[0] and 15 <= math.degrees(pitch[i]) < 35
        ok = stop[i, k] and not unsure and flat[i] > 0.1
        out.append(path[i, k - 1 if wall[i, k] and k > 0 else k] if ok else None)
    return out


class SmokeSpots:
    """The spots where the aim lines of all pros' Omen smokes cross, for one side of a map."""

    def __init__(self, field, casts):
        self.field, self.at = field, np.empty((0, 2))
        if len(casts) < MIN_SMOKES:
            return
        p, v = self._lines(casts)
        m = field.metre
        # Each 3 m square counts by the root of its casts, so one popular place can't make a spot alone.
        _, square, many = np.unique(np.floor(p / (3 * m)).astype(int), axis=0, return_inverse=True, return_counts=True)
        weight = 1 / np.sqrt(many[square.ravel()])
        size = len(field.floor) // FINE
        heat, far = np.zeros((size, size)), np.arange(NEAR_SMOKE_M * m, FAR_M * m)
        for i in range(0, len(p), 2000):
            x = (p[i:i + 2000, None] + v[i:i + 2000, None] * far[None, :, None]).astype(int)
            ok = ((x >= 0) & (x < size)).all(2)
            np.add.at(heat, (x[ok][:, 1], x[ok][:, 0]), np.repeat(weight[i:i + 2000, None], len(far), 1)[ok])
        heat = np.where(field.floor[::FINE, ::FINE], ndimage.gaussian_filter(heat, m), 0)
        top = (heat == ndimage.maximum_filter(heat, int(5 * m) | 1)) & (heat > 1.2 * heat[heat > 0].mean())
        ys, xs = np.nonzero(top)
        best = np.argsort(-heat[ys, xs], kind="stable")[:60]
        self.at = np.stack([xs[best], ys[best]], 1) + 0.5
        self.share, self.rest = np.full(len(best), 0.8 / max(len(best), 1)), 0.2
        # Give every line to the spots it may point at, then move each spot to where its lines cross.
        across = np.stack([-v[:, 1], v[:, 0]], 1)
        for _ in range(40):
            sure, spread = self._chance(p, v)
            keep, moved = sure.sum(0) >= 5, self.at.copy()
            for k in np.flatnonzero(keep):
                w = sure[:, k] * weight / spread[:, k] ** 2
                a = (across[:, :, None] * across[:, None] * w[:, None, None]).sum(0)
                b = (across * (w * (across * p).sum(1))[:, None]).sum(0)
                hold = 0.02 * np.linalg.eigvalsh(a)[1]
                moved[k] = np.linalg.solve(a + np.eye(2) * hold, b + hold * self.at[k])
            share = sure.sum(0) / len(p)
            self.rest = max(1 - share.sum(), 0.05)
            used = []
            for k in np.argsort(-share, kind="stable"):
                if not keep[k]:
                    continue
                same = next((j for j in used if math.dist(moved[j], moved[k]) < 3 * m), None)
                if same is None:
                    used.append(k)
                else:
                    share[same] += share[k]
            self.at, self.share = moved[used], share[used]
            if not used:
                return

    def _lines(self, casts):
        p = self.field.to_map([c["p"][:2] for c in casts])
        v = np.array([c["v"][:2] for c in casts], float) @ self.field.matrix[:, :2].T
        return p, v / np.maximum(np.hypot(v[:, 0], v[:, 1]), 1e-9)[:, None]

    def _chance(self, p, v):
        d = (self.at[None] - p[:, None]) / self.field.metre
        ahead = (d * v[:, None]).sum(2)
        beside = d[..., 1] * v[:, None, 0] - d[..., 0] * v[:, None, 1]
        spread = np.sqrt(SPREAD_M ** 2 + (SPREAD_AIM * ahead) ** 2)
        fit = np.exp(-(beside / spread) ** 2 / 2) / spread * ahead / math.sqrt(2 * math.pi)
        fit[(ahead < NEAR_SMOKE_M) | (ahead > FAR_M)] = 0
        fit = fit * self.share
        return fit / (fit.sum(1) + self.rest * OTHER)[:, None], spread

    def ends(self, casts):
        """The spot each smoke went to, in GRID units, or None when the line does not say clearly."""
        if len(self.at) == 0 or not casts:
            return [None] * len(casts)
        sure, _ = self._chance(*self._lines(casts))
        best, spots = sure.argmax(1), self.field.to_grid(self.at)
        return [spots[k] if sure[i, k] > SURE and self.share[k] >= MIN_SMOKE_SHARE else None for i, k in enumerate(best)]


def find_ends(name, matrix, rounds):
    """Adds `end` to every cast on a map: ('spot' | 'way', x, y) in GRID units, or None."""
    casts = [(c, r["sides"].get(r["pl"][c["pid"]][1])) for r in rounds for c in r["casts"] if c["pid"] in r["pl"]]
    field = Field(name, matrix, [c for c, _ in casts])
    for r in rounds:
        for c in r["casts"]:
            c["end"] = None
    for side in ("attacker", "defender"):
        smokes = [c for c, s in casts if s == side and c["ab"] in SMOKES and math.hypot(*c["v"][:2]) > 0.2]
        for c, end in zip(smokes, SmokeSpots(field, smokes).ends(smokes)):
            c["end"] = None if end is None else ("spot", *end)
    for ability in THROWN:
        throws = [c for c, _ in casts if c["ab"] == ability]
        for i in range(0, len(throws), 2000):
            for c, end in zip(throws[i:i + 2000], throw_ends(field, ability, throws[i:i + 2000])):
                c["end"] = None if end is None else ("spot", *end)
    for c, _ in casts:
        flat = math.hypot(*c["v"][:2])
        if c["ab"] in AIMED and flat > 0.2:
            c["end"] = ("way", *(c["p"][i] + AIM_M * 100 * c["v"][i] / flat for i in (0, 1)))


def group(uses):
    """The ends one player used in 2 or more rounds from one place, most used first.

    `uses` holds (round, window, from x, from y, end). Gives [from x, from y, end x, end y, rounds,
    one per window], in whole metres. For a 'way' the end only marks the direction.
    """
    left, out = [u for u in uses if u[4] is not None], []
    while left and len(out) < MOST:
        start, end = np.array([u[2:4] for u in left]) / 100, np.array([u[4][1:] for u in left]) / 100
        if left[0][4][0] == "way":
            aim = np.arctan2(*(end - start).T[::-1])
            turn = np.abs((aim[:, None] - aim[None] + math.pi) % (2 * math.pi) - math.pi)
            same = (turn <= math.radians(SAME_AIM_DEG)) & (np.linalg.norm(start[:, None] - start[None], axis=2) <= SAME_FROM_M)
        else:
            same = np.linalg.norm(end[:, None] - end[None], axis=2) <= SAME_END_M
        counts = [len({left[j][0] for j in np.flatnonzero(row)}) for row in same]
        best = int(np.argmax(counts))
        if counts[best] < 2:
            break
        mine = np.flatnonzero(same[best])
        a = np.median(start[mine], 0)
        if left[0][4][0] == "way":
            to = (end - start)[mine].mean(0)
            b = a + AIM_M * to / np.hypot(*to)
        else:
            b = np.median(end[mine], 0)
        windows = [len({left[j][0] for j in mine if left[j][1] == w}) for w in range(6)]
        out.append([*(int(round(v)) for v in (*a, *b)), counts[best], *windows])
        left = [u for j, u in enumerate(left) if not same[best][j]]
    return out
