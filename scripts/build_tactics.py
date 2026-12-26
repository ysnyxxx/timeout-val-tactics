"""Aggregate ability casts on one map into tactic spots for the app.

Input is a private, local extract of the hackathon GRID data (see
extract_casts.py). It is licensed and must never be committed. Output holds
group statistics only: no match, team, player or single-cast record, and no
spot backed by fewer than MIN_CASTS casts in MIN_SERIES matches.

Usage: python3 build_tactics.py <extract.pkl> <rosters.csv> <maps.json> <map id> <out.json>
"""
import bisect
import collections
import csv
import json
import math
import os
import pickle
import statistics
import sys

import numpy as np
from scipy.spatial import cKDTree

from map_places import PLACES, UPPER, Areas
from skill_ends import SMOKES, THROWN, find_ends

EXTRACT, ROSTERS, MAPS, MAP, OUT = sys.argv[1:6]

MIN_CASTS, MIN_SERIES, MAX_SPOTS = 12, 6, 6
RADIUS_M = 3.5          # casts grouped into one spot
AIM_WEIGHT = 4.0        # 35 degrees of aim difference counts like 2.4 m
ROUND_START_S = 15
TIME_END_S = 70          # the last 30 s of a 100 s round
FIRST_BLOOD_S = 10
RUSH_SPEED = 4.0        # m/s over the last 2 s; walking is slower
RUSH_PLAYERS, RUSH_RANGE_M = 3, 25
OUTCOME_S = 5
MIN_TIMED = 5           # uses in a phase before its usual time is given
COMBO_S, COMBO_RANGE_M = 3, 30
COMBO_CASTS, COMBO_SERIES, COMBO_LIFT = 8, 5, 1.5
SAME_M, SAME_CASTS, SAME_SERIES, SAME_SHARE = 5, 6, 4, 0.25  # uses that count as "the same place", and how many it takes
COMBO_SHARE = 0.2       # the teammate joins in at least this share of the spot's live uses

# ability id -> (label, kind). Movement and self-only abilities are left out:
# they have no placement or throw to show.
ABILITIES = {
    "gravity-well": ("Gravity Well", "control"), "nova-pulse": ("Nova Pulse", "control"),
    "nebula-dissipate": ("Nebula", "smoke"),
    "aftershock": ("Aftershock", "damage"), "fault-line": ("Fault Line", "control"),
    "flashpoint": ("Flashpoint", "flash"), "rolling-thunder": ("Rolling Thunder", "control"),
    "incendiary": ("Incendiary", "damage"), "sky-smoke": ("Sky Smoke", "smoke"),
    "stim-beacon": ("Stim Beacon", "support"), "orbital-strike": ("Orbital Strike", "damage"),
    "trademark": ("Trademark", "trap"),
    "meddle": ("Meddle", "control"), "ruse": ("Ruse", "smoke"),
    "cyber-cage": ("Cyber Cage", "smoke"), "spycam": ("Spycam", "trap"), "trapwire": ("Trapwire", "trap"),
    "neural-theft": ("Neural Theft", "recon"),
    "annihilation": ("Annihilation", "control"), "barrier-mesh": ("Barrier Mesh", "wall"),
    "gravnet": ("GravNet", "control"), "sonic-sensor": ("Sonic Sensor", "trap"),
    "haunt": ("Haunt", "recon"), "nightfall": ("Nightfall", "control"), "prowler": ("Prowler", "recon"),
    "seize": ("Seize", "control"),
    "dizzy": ("Dizzy", "flash"), "mosh-pit": ("Mosh Pit", "damage"), "thrash": ("Thrash", "control"),
    "wingman": ("Wingman", "control"),
    "cove": ("Cove", "smoke"), "high-tide": ("High Tide", "wall"), "storm-surge": ("Storm Surge", "control"),
    "reckoning": ("Reckoning", "control"),
    "contingency": ("Contingency", "wall"), "undercut": ("Undercut", "control"),
    "kill-contract": ("Kill Contract", "control"),
    "cloudburst": ("Cloudburst", "smoke"),
    "flash-drive": ("FLASH/drive", "flash"), "frag-ment": ("FRAG/ment", "damage"),
    "zero-point": ("ZERO/point", "recon"), "null-cmd": ("NULL/cmd", "control"),
    "alarmbot": ("Alarmbot", "trap"), "nanoswarm": ("Nanoswarm", "damage"), "turret": ("Turret", "trap"),
    "lockdown": ("Lockdown", "control"),
    "fast-lane": ("Fast Lane", "wall"), "relay-bolt": ("Relay Bolt", "control"),
    "dark-cover": ("Dark Cover", "smoke"), "paranoia": ("Paranoia", "flash"),
    "blaze": ("Blaze", "wall"), "curveball": ("Curveball", "flash"), "hot-hands": ("Hot Hands", "damage"),
    "boom-bot": ("Boom Bot", "recon"), "paint-shells": ("Paint Shells", "damage"),
    "leer": ("Leer", "flash"),
    "barrier-orb": ("Barrier Orb", "wall"), "slow-orb": ("Slow Orb", "control"),
    "owl-drone": ("Owl Drone", "recon"), "recon-bolt": ("Recon Bolt", "recon"),
    "shock-bolt": ("Shock Bolt", "damage"), "hunter's-fury": ("Hunter's Fury", "damage"),
    "armageddon": ("Armageddon", "damage"), "guided-salvo": ("Guided Salvo", "damage"),
    "special-delivery": ("Special Delivery", "control"), "stealth-drone": ("Stealth Drone", "recon"),
    "poison-cloud": ("Poison Cloud", "smoke"), "toxic-screen": ("Toxic Screen", "wall"),
    "snake-bite": ("Snake Bite", "damage"),
    "arc-rose": ("Arc Rose", "flash"), "razorvine": ("Razorvine", "trap"), "shear": ("Shear", "trap"),
    "steel-garden": ("Steel Garden", "control"),
    "saturate": ("Saturate", "control"), "convergent-paths": ("Convergent Paths", "control"),
    "blindside": ("Blindside", "flash"), "fakeout": ("Fakeout", "flash"),
    # No pro spots in the data, but players can place them.
    "regrowth": ("Regrowth", "support"), "trailblazer": ("Trailblazer", "recon"),
    "guiding-light": ("Guiding Light", "flash"),
    "chokehold": ("Chokehold", "control"), "crosscut": ("Crosscut", "support"), "interceptor": ("Interceptor", "trap"),
    "m-pulse": ("M-pulse", "control"), "waveform": ("Waveform", "smoke"), "bassquake": ("Bassquake", "control"),
    "flashbulb": ("Flashbulb", "flash"), "displacement": ("Displacement", "control"),
    "suspension": ("Suspension", "control"),
    "blast-pack": ("Blast Pack", "damage"), "showstopper": ("Showstopper", "damage"),
    "viper's-pit": ("Viper's Pit", "smoke"), "cosmic-divide": ("Cosmic Divide", "wall"),
}
# Named above so players can place them, but left out of the pro spots.
NO_SPOTS = {"regrowth", "trailblazer", "guiding-light", "chokehold", "crosscut", "interceptor", "m-pulse", "waveform", "bassquake",
            "flashbulb", "displacement", "suspension", "blast-pack", "showstopper", "viper's-pit", "cosmic-divide"}
# Targeted on the map screen, so the caster's aim says nothing.
NO_AIM = {"dark-cover", "sky-smoke", "ruse", "nebula-dissipate", "gravity-well", "nova-pulse",
          "orbital-strike", "guided-salvo", "armageddon", "neural-theft"}
# Things that stay on the map, so placing them before the round is a real setup.
LASTING = {"trap", "smoke", "wall", "support"} | {"nanoswarm", "arc-rose", "special-delivery"}

meta = next(m for m in json.load(open(MAPS))["maps"] if m["id"] == MAP)
A = meta["gameToAttack"]
to_svg = lambda x, y: (A[0] * x + A[1] * y + A[2], A[3] * x + A[4] * y + A[5])
active = {(r["game_id"], r["player_id"]) for r in csv.DictReader(open(ROSTERS))
          if r["title"] == "val" and r["participation_status"] == "active"}


def at(track, t):
    """Position at time t, or None when the feed has no sample close enough."""
    i = bisect.bisect_right(track, (t, math.inf, math.inf))
    before, after = (track[i - 1] if i else None), (track[i] if i < len(track) else None)
    if before and after and after[0] - before[0] <= 6:
        w = (t - before[0]) / max(after[0] - before[0], 1e-6)
        return before[1] + w * (after[1] - before[1]), before[2] + w * (after[2] - before[2])
    near = [p for p in (before, after) if p and abs(p[0] - t) < 1.5]
    return near[0][1:] if near else None


rounds = [r for r in pickle.load(open(EXTRACT, "rb"))
          if r["live"] and r["end"] and set(r["sides"].values()) == {"attacker", "defender"}]
find_ends(MAP, A, rounds)
casts, by_round = [], []
played = collections.Counter()  # finished rounds so far in each game
for ri, r in enumerate(rounds):
    overtime = played[r["gid"]] >= 24
    played[r["gid"]] += 1
    players = {p: v for p, v in r["pl"].items() if (r["gid"], p) in active}
    side_of = {p: r["sides"].get(v[1]) for p, v in players.items()}
    kills = [k for k in r["kills"] if k[2] in players]
    seen, rows = [], []
    for x in sorted(r["casts"], key=lambda c: c["t"], reverse=True):
        t, p, ab = x["t"], x["pid"], x["ab"]
        if p not in players or ab not in ABILITIES or ab in NO_SPOTS or t > r["end"]:
            continue
        label, kind = ABILITIES[ab]
        setup = t < r["live"]
        if setup:
            if kind not in LASTING and ab not in LASTING:
                continue
            # Traps get picked up and placed again; only the final placements count.
            if sum(s == (p, ab) for s in seen) >= (1 if kind != "smoke" and ab != "trapwire" else 2):
                continue
            seen.append((p, ab))
        dead = {k[2] for k in kills if k[0] <= t}
        if p in dead:
            continue
        side, team = side_of[p], players[p][1]
        mates = [q for q in players if players[q][1] == team and q not in dead]
        running = 0
        if not setup:
            for q in players:
                if side_of[q] != "attacker" or q in dead:
                    continue
                a, b = at(r["pos"][q], t - 2), at(r["pos"][q], t)
                if a and b and math.dist(a, b) / 200 >= RUSH_SPEED and math.dist(b, x["p"][:2]) <= RUSH_RANGE_M * 100:
                    running += 1
        planted = r["plant"] is not None and t >= r["plant"][0]
        when = {"setup" if setup else "postplant" if planted
                else "start" if t - r["live"] <= ROUND_START_S
                else "late" if t - r["live"] >= TIME_END_S else "mid"}
        if running >= RUSH_PLAYERS and not planted:
            when.add("rush")
        if kills and 0 <= t - kills[0][0] <= FIRST_BLOOD_S:
            when.add("firstblood")
            when.add("fb-up" if side_of.get(kills[0][2]) != side else "fb-down")
        if len(mates) == 1:
            when.add("clutch")
        if overtime:
            when.add("overtime")
        after = [k for k in kills if t < k[0] <= t + OUTCOME_S]
        rows.append(dict(
            ri=ri, sid=r["sid"], gid=r["gid"], event=r["event"], t=t, clock=t - r["live"], pid=p, team=team,
            agent=players[p][0], ab=ab, kind=kind, side="attack" if side == "attacker" else "defense",
            pos=(x["p"][0], x["p"][1]), view=x["v"], when=when,
            # Where it goes, our estimate. For the other skills the aim is all there is.
            end=tuple(x["end"][1:]) if x["end"] and x["end"][0] == "spot" else None, setup=setup,
            sinceplant=t - r["plant"][0] if planted else None,
            kill=any(side_of[k[2]] != side for k in after), loss=any(side_of[k[2]] == side for k in after)))
    rows.sort(key=lambda c: c["t"])
    by_round.append(rows)
    casts += rows

# --- teammate combos ------------------------------------------------------
# A pair counts when a teammate uses an ability within COMBO_S of this cast and
# within COMBO_RANGE_M. The comparison is the same team on the same side at the
# same clock time in the other rounds of that map, so habits like "everyone uses
# something when the barriers drop" don't pass as teamwork.
game_rounds = collections.defaultdict(list)
for ri, r in enumerate(rounds):
    game_rounds[r["gid"]].append(ri)


def partners(rows, team, pid, clock, pos):
    """The teammates' skills near this moment: the closest use in time, with `goes`, the ends of every use of it then."""
    out, ends = {}, collections.defaultdict(list)
    for c in rows:
        if c["team"] == team and c["pid"] != pid and not c["setup"] and abs(c["clock"] - clock) <= COMBO_S \
                and math.dist(c["pos"], pos) <= COMBO_RANGE_M * 100:
            k = (c["agent"], c["ab"])
            if c["end"]:
                ends[k].append(c["end"])
            if k not in out or abs(c["clock"] - clock) < abs(out[k]["clock"] - clock):
                out[k] = c
    return {k: {**c, "ends": ends[k]} for k, c in out.items()}


for c in casts:
    c["with"], c["expect"] = {}, {}
    if c["setup"]:
        continue
    c["with"] = partners(by_round[c["ri"]], c["team"], c["pid"], c["clock"], c["pos"])
    others = [ri for ri in game_rounds[c["gid"]] if ri != c["ri"]
              and rounds[ri]["sides"] == rounds[c["ri"]]["sides"]
              and rounds[ri]["end"] - rounds[ri]["live"] > c["clock"]]
    for ri in others:
        for k in partners(by_round[ri], c["team"], c["pid"], c["clock"], c["pos"]):
            c["expect"][k] = c["expect"].get(k, 0) + 1 / len(others)


def pct(n, d):
    return round(100 * n / d)


def outcome(rows):
    live = [c for c in rows if not c["setup"]]
    if len(live) < 20:
        return None
    return {"n": len(live), "killPct": pct(sum(c["kill"] for c in live), len(live)),
            "lossPct": pct(sum(c["loss"] for c in live), len(live))}


WHEN = ["setup", "start", "mid", "late", "postplant", "rush", "firstblood", "fb-up", "fb-down", "clutch", "overtime"]
counts = lambda rows: {w: n for w in WHEN if (n := sum(w in c["when"] for c in rows))}


def timing(rows):
    live = sorted(c["clock"] for c in rows if not c["setup"] and c["sinceplant"] is None)
    if len(live) < 8:
        return None
    q = statistics.quantiles(live, n=4)
    return {"n": len(live), "from": round(q[0]), "median": round(q[1]), "to": round(q[2])}


def phase_times(rows):
    """Quartiles of when a spot is used in each phase: seconds into the round,
    or seconds since the plant for "postplant". Setup has no useful time."""
    out = {}
    for w in ("start", "mid", "late", "postplant", "rush", "firstblood", "clutch", "overtime"):
        key = "sinceplant" if w == "postplant" else "clock"
        # A moment can also happen after the plant, which runs on another clock.
        t = [c[key] for c in rows if w in c["when"] and not c["setup"] and (c["sinceplant"] is not None) == (w == "postplant")]
        if len(t) >= MIN_TIMED:
            out[w] = [round(q) for q in statistics.quantiles(t, n=4, method="inclusive")]
    return out


def point(rows):
    x, y = (statistics.median(c["pos"][i] for c in rows) for i in (0, 1))
    return [round(x / 50) * 50, round(y / 50) * 50]


def gathered(points, total):
    """Where most of `points` are, given as (use, x, y): the points there, or [] when no place is clear.

    One match or a few uses can't make a place, since that would tell about a match.
    """
    if not points:
        return []
    X = np.array([p[1:] for p in points]) / 100
    tree = cKDTree(X)
    centre = X[max(tree.query_ball_point(X, SAME_M), key=len)].mean(axis=0)
    there = [points[i] for i in tree.query_ball_point(centre, SAME_M)]
    n = len({id(p[0]) for p in there})
    clear = n >= max(SAME_CASTS, SAME_SHARE * total) and len({p[0]["sid"] for p in there}) >= SAME_SERIES
    return there if clear else []


def goals(rows):
    """Where the skill goes, our estimate: up to 2 places, and in how many of the uses. Two smokes can go out at once."""
    left, out = [(c, *e) for c in rows for e in c.get("ends", [c["end"]] if c["end"] else [])], []
    while len(out) < 2 and (there := gathered(left, len(rows))):
        x, y = (round(statistics.median(p[i] for p in there) / 50) * 50 for i in (1, 2))
        out.append({"at": [x, y], "place": place((x, y))[0], "n": len({id(p[0]) for p in there})})
        left = [p for p in left if math.dist(p[1:], (x, y)) > 1.5 * SAME_M * 100]
    return out


places = dict(PLACES[MAP])
if "Attacker spawn" not in places:  # not labelled on every map: use where players stand as the round opens
    spawn = collections.defaultdict(list)
    for r in rounds:
        for p, v in r["pl"].items():
            q = at(r["pos"][p], r["buy"] + 1) if (r["gid"], p) in active else None
            if q:
                spawn[r["sides"][v[1]]].append(q)
    for side, name in (("attacker", "Attacker spawn"), ("defender", "Defender spawn")):
        x, y = to_svg(*(statistics.median(q[i] for q in spawn[side]) for i in (0, 1)))
        places[name] = (round(x), round(y), "mid")

areas = Areas(MAP)


def place(p):
    name = areas.at(*to_svg(*p))
    return name, places[name][2]


def aim(rows):
    if rows[0]["ab"] in NO_AIM:
        return None
    vx, vy, vz = (statistics.fmean(c["view"][i] for c in rows) for i in range(3))
    flat = statistics.fmean(math.hypot(*c["view"][:2]) for c in rows)
    if math.hypot(vx, vy) < 0.6 * flat:  # no common direction
        return None
    pitch = math.degrees(math.atan2(vz, flat))
    # The drawing is turned relative to game axes on some maps.
    sx, sy = A[0] * vx + A[1] * vy, A[3] * vx + A[4] * vy
    return {"deg": round(math.degrees(math.atan2(sy, sx))), "pitch": round(pitch)}


groups = collections.defaultdict(list)
for c in casts:
    groups[c["agent"], c["side"], c["ab"]].append(c)

spots = []
for (agent, side, ab), rows in sorted(groups.items()):
    k = 0 if ab in NO_AIM else AIM_WEIGHT
    X = np.array([[c["pos"][0] / 100, c["pos"][1] / 100, k * c["view"][0], k * c["view"][1]] for c in rows])
    left, taken = np.arange(len(rows)), 0
    while taken < MAX_SPOTS and len(left) >= MIN_CASTS:
        tree = cKDTree(X[left])
        n = tree.query_ball_point(X[left], RADIUS_M, return_length=True)
        centre = X[left][int(np.argmax(n))]
        for _ in range(5):
            centre = X[left][tree.query_ball_point(centre, RADIUS_M)].mean(axis=0)
        hit = np.array(tree.query_ball_point(centre, RADIUS_M), dtype=int)
        if len(hit) < MIN_CASTS:
            break
        mine = [rows[i] for i in left[hit]]
        left = np.delete(left, hit)
        if len({c["sid"] for c in mine}) < MIN_SERIES:
            continue
        taken += 1
        pos = point(mine)
        name, site = place(pos)
        combos = []
        live = [c for c in mine if not c["setup"]]
        for key in {p for c in live for p in c["with"]}:
            both = [c for c in live if key in c["with"]]
            expected = sum(c["expect"].get(key, 0) for c in live)
            if len(both) < COMBO_CASTS or len({c["sid"] for c in both}) < COMBO_SERIES \
                    or len(both) < COMBO_LIFT * max(expected, 0.5) or len(both) < COMBO_SHARE * len(live):
                continue
            pals = [c["with"][key] for c in both]
            p2 = point(pals)
            tight = statistics.median(math.dist(c["pos"], p2) for c in pals) <= 700
            goes = goals(pals)
            # Spread out, but with one place that stands out: show that one.
            if not tight and (there := gathered([(c, *c["pos"]) for c in pals], len(pals))):
                pals = [p[0] for p in there]
                p2, tight = point(pals), True
            pal_aim = aim(pals) if tight else None
            combos.append({"agent": key[0], "ability": key[1], "n": len(both),
                           "matches": len({c["sid"] for c in both}), "sharePct": pct(len(both), len(live)),
                           "times": round(len(both) / max(expected, 0.5), 1),
                           "offset": round(statistics.median(c["with"][key]["clock"] - c["clock"] for c in both), 1),
                           "at": p2 if tight else None, "place": place(p2)[0] if tight else None,
                           "aim": pal_aim, "stands": len(pals) if tight else 0, "goals": goes, "ownGoals": goals(both), "when": counts(both)})
        # Ones we can draw first: a place to stand, and an end where the skill has one.
        combos.sort(key=lambda c: (c["at"] is None, not c["goals"] and c["ability"] in SMOKES | NO_AIM | THROWN.keys(), -c["n"], c["agent"], c["ability"]))
        spots.append({"id": f"{agent}-{side}-{ab}-{taken}".replace("/", "").replace("'", ""),
                      "agent": agent, "side": side, "ability": ab, "pos": pos, "place": name, "site": site,
                      "aim": aim(mine), "goals": goals(mine), "n": len(mine), "matches": len({c["sid"] for c in mine}),
                      "when": counts(mine), "timing": timing(mine), "times": phase_times(mine),
                      "outcome": outcome(mine), "combos": combos[:3]})

# --- per ability and side: the baseline a spot is compared with ------------
base = {}
for (agent, side, ab), rows in groups.items():
    solo = [c for c in rows if not c["setup"] and not c["with"]]
    duo = [c for c in rows if c["with"]]
    base[f"{agent}|{side}|{ab}"] = {"n": len(rows), "matches": len({c["sid"] for c in rows}), "when": counts(rows),
                                    "outcome": outcome(rows), "solo": outcome(solo), "withTeammate": outcome(duo)}

events = {r["event"] for r in rounds}
years = sorted({e[-4:] for e in events if "Game Changers" in e})
source = [n for n, hit in (("VCT Americas 2025", any("VCT Americas" in e for e in events)),
                           ("Masters Toronto 2025", any("Masters" in e for e in events))) if hit]
if years:
    source.append("Game Changers " + " to ".join(dict.fromkeys((years[0], years[-1]))))
shipped = {(s["agent"], s["side"]) for s in spots}
json.dump({
    "map": MAP,
    "source": {"rounds": len(rounds), "matches": len({r["sid"] for r in rounds}), "events": source},
    "places": [{"name": n, "x": x, "y": y, "site": site, "upper": n in UPPER.get(MAP, ())}
               for n, (x, y, site) in places.items()],
    "baselines": {k: v for k, v in sorted(base.items()) if tuple(k.split("|")[:2]) in shipped},
    "spots": spots,
}, open(OUT, "w"), separators=(",", ":"))
json.dump({a: {"name": n, "kind": k} for a, (n, k) in sorted(ABILITIES.items())},
          open(os.path.join(os.path.dirname(OUT), "abilities.json"), "w"), indent=1)
print(MAP, len(rounds), "rounds", len(spots), "spots", sum(bool(s["combos"]) for s in spots), "with combos",
      len({s["agent"] for s in spots}), "agents", source)
