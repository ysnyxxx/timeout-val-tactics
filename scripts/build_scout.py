"""One team at a time: where they use skills, and who holds the Operator or Odin where.

Input is the hackathon GRID data plus the private extracts from
extract_casts.py. Both are licensed and must never be committed. Output holds
totals per team only: no match, no round, no exact position and no exact time.
A spot is listed only when a player used it in 2 or more rounds, a patch only
when the team played 3 or more maps on it, and a line-up from 2 maps. Under
3 maps every count of wins is left out, for maps and for rounds, because it
would tell how each match ended.

Everything is counted in rounds, not casts: a skill used twice at one place in
one round counts once. The place is where the player STOOD. GRID does not say
where a skill landed. The last list of each skill is our estimate of where it
goes, see skill_ends.py.

Teams: those already in <out dir>/index.json. Delete that file to take every team in
<teams.json> with enough maps.

Usage: python3 build_scout.py <path to stl-hackathon-2026-grid-starter> <maps.json> <teams.json> <tactics dir> <out dir> <map>=<extract.pkl>...
"""
import bisect
import collections
import csv
import json
import math
import os
import pickle
import sys

from map_places import Areas
from skill_ends import find_ends, group

DATA, MAPS, TEAMS, TACTICS, OUT = sys.argv[1:6]
EXTRACTS = dict(a.split("=", 1) for a in sys.argv[6:])

MIN_MAPS, MIN_PATCH_MAPS, MIN_COMP_MAPS, MIN_WON_MAPS, MIN_SPOT, MIN_KEY_ROUNDS = 4, 3, 2, 3, 2, 10
CELL_CM = 300
STEP_S = 2
PRICE = {"operator": 4700, "odin": 3200}  # valorant-api.com, read 24 December 2026
# Seconds since the barriers drop. Window 0 is before that, the last one after the plant.
WINDOWS = (20, 40, 60)
AFTER_PLANT = 5
PATCHES = (("10.00", "10.05"), ("10.06", "10.11"), ("11.00", "11.06"), ("11.07", "11.11"),
           ("12.00", "12.05"), ("12.06", "12.11"), ("13.00", "13.05"))
GUNS = ("operator", "odin")
SITES = {"A Site": "a", "B Site": "b", "C Site": "c"}

ABILITIES = json.load(open(f"{TACTICS}/abilities.json"))
# Things that stay on the map, so placing them before the round is a real setup. Same as build_tactics.py.
LASTING_KINDS, LASTING = {"trap", "smoke", "wall", "support"}, {"nanoswarm", "arc-rose", "special-delivery"}


def table(name):
    return [r for r in csv.DictReader(open(f"{DATA}/meta/{name}.csv")) if r["title"] == "val"]


games = {g["game_id"]: g for g in table("games") if g["session_valid"] == "True"}
player_name = {p["player_id"]: p["name"] for p in table("players")}
active = {(r["game_id"], r["player_id"]) for r in table("rosters") if r["participation_status"] == "active"}
teams = {t["id"]: t for t in json.load(open(TEAMS))["teams"]}
if os.path.exists(f"{OUT}/index.json"):
    listed = {t["id"] for t in json.load(open(f"{OUT}/index.json"))}
    teams = {i: t for i, t in teams.items() if i in listed}
matrix = {m["id"]: m["gameToAttack"] for m in json.load(open(MAPS))["maps"]}


def patch_group(patch):
    return next((i for i, (a, b) in enumerate(PATCHES) if a <= patch <= b), None)


def window(t, live, plant):
    if plant is not None and t >= plant:
        return AFTER_PLANT
    return 0 if t < live else 1 + bisect.bisect_right(WINDOWS, t - live)


def at(track, t):
    """Position at time t, or None when the feed has no sample close enough."""
    i = bisect.bisect_right(track, (t, math.inf, math.inf))
    before, after = (track[i - 1] if i else None), (track[i] if i < len(track) else None)
    if before and after and after[0] - before[0] <= 6:
        w = (t - before[0]) / max(after[0] - before[0], 1e-6)
        return before[1] + w * (after[1] - before[1]), before[2] + w * (after[2] - before[2])
    near = [p for p in (before, after) if p and abs(p[0] - t) < 1.5]
    return near[0][1:] if near else None


def cell(p):
    return math.floor(p[0] / CELL_CM), math.floor(p[1] / CELL_CM)


class Slice:
    """Totals over some of a team's maps."""

    def __init__(self):
        self.games, self.won_games = set(), set()
        self.rounds = collections.defaultdict(lambda: [0, 0])      # side -> [rounds, won]
        self.agent = collections.defaultdict(lambda: [0, 0])       # side, player, agent -> [rounds, won]
        self.used = collections.Counter()                          # key -> rounds with the skill
        self.place = collections.defaultdict(lambda: [0] * 8)      # key, place -> [rounds, won, one per window]
        self.cells = collections.defaultdict(lambda: [0] * 7)      # key, cell -> [rounds, one per window]
        self.ends = collections.defaultdict(lambda: collections.defaultdict(list))  # key -> place -> [round, window, x, y, estimated end]
        self.gun = collections.defaultdict(lambda: [0] * 4)        # gun, side, player, agent -> [rounds, won, bought, kept]
        self.gun_place = collections.defaultdict(lambda: [0] * 8)  # gun key, place -> [rounds, won, one per window]
        self.gun_cells = collections.defaultdict(lambda: [0] * 7)
        self.gun_all = collections.defaultdict(lambda: [0] * 7)    # gun, side, cell -> [rounds, one per window], all players
        self.gun_front = collections.defaultdict(lambda: [0] * 7)  # gun key -> [rounds held far forward, one per window]
        self.gun_team = collections.defaultdict(lambda: [0] * 6)   # gun, side -> [had it, won with it, could pay, had it then, times carried on, new holder]
        self.plants = collections.defaultdict(lambda: [0, 0, 0])   # side, site -> [plants, rounds the team won, plants in the first 40 s]


def compact(s, places, names):
    """JSON-ready rows. Players and places become numbers."""
    hide = len(s.games) < MIN_WON_MAPS
    # The same row with its count of wins, at place i, left out when there are too few maps.
    kept = lambda v, i=1: [None if hide and j == i else x for j, x in enumerate(v)]
    who = lambda k: [k[0], names.index(k[1]), *k[2:]]
    uses, seen = [], collections.defaultdict(list)
    heat = collections.defaultdict(list)
    for (key, place), v in s.place.items():
        if v[0] >= MIN_SPOT:
            seen[key].append([places.index(place), *kept(v)])
    for (key, c), v in s.cells.items():
        if v[0] >= MIN_SPOT:
            heat[key].append([*c, *v[1:]])
    for key, n in s.used.items():
        if s.agent[key[:3]][0] >= MIN_KEY_ROUNDS and seen[key]:
            ends = [[places.index(p), *e] for p, us in s.ends[key].items() for e in group(us)]
            uses.append([*who(key), n, sorted(seen[key], key=lambda x: (-x[1], x[0])), sorted(heat[key]), sorted(ends, key=lambda e: (-e[5], e[:5]))])
    guns = []
    for key, v in s.gun.items():
        spots = sorted(([places.index(p), *kept(x)] for (k, p), x in s.gun_place.items() if k == key and x[0] >= MIN_SPOT), key=lambda x: (-x[1], x[0]))
        cells = sorted([*c, *x[1:]] for (k, c), x in s.gun_cells.items() if k == key and x[0] >= MIN_SPOT)
        # Rounds alive with the gun in each part of the round, which the shares are counted from.
        alive = [sum(x[2 + w] for (k, _), x in s.gun_place.items() if k == key) for w in range(6)]
        guns.append([key[0], *who(key[1:]), *kept(v), alive, s.gun_front[key], spots, cells])
    return {
        "maps": len(s.games), "won": None if hide else len(s.won_games),
        "rounds": {side: kept(v) for side, v in s.rounds.items()},
        "agents": sorted([*who(k), *kept(v)] for k, v in s.agent.items()),
        "uses": sorted(uses, key=lambda u: (-u[4], u[:4])),
        "guns": sorted(guns, key=lambda g: (-g[4], g[:4])),
        "gunTeam": {f"{g}-{side}": kept(v) for (g, side), v in s.gun_team.items()},
        "gunCells": {f"{g}-{side}": sorted([*c, *x[1:]] for (gg, ss, c), x in s.gun_all.items() if (gg, ss) == (g, side) and x[0] >= MIN_SPOT)
                     for g, side in s.gun_team},
        "plants": {f"{side}-{site}": kept(v) for (side, site), v in sorted(s.plants.items())},
    }


out = collections.defaultdict(dict)
front_report = {}
for MAP, path in EXTRACTS.items():
    A = matrix[MAP]
    PLACES = [(p["name"], p["x"], p["y"]) for p in json.load(open(f"{TACTICS}/{MAP}.json"))["places"]]
    names_of_places = [p[0] for p in PLACES]
    areas = Areas(MAP)

    def place(p):
        return areas.at(A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5])

    rounds = collections.defaultdict(list)
    for r in pickle.load(open(path, "rb")):
        if r["live"] and r["end"] and set(r["sides"].values()) == {"attacker", "defender"} and r["gid"] in games:
            rounds[r["gid"]].append(r)
    find_ends(MAP, A, [r for rs in rounds.values() for r in rs])

    # --- which teams, patches and line-ups -------------------------------
    team_games = collections.defaultdict(list)
    lineup = {}
    for gid, rs in rounds.items():
        for t in rs[0]["sides"]:
            if t in teams:
                team_games[t].append(gid)
                lineup[t, gid] = tuple(sorted(a.lower() for p, (a, tt) in rs[0]["pl"].items() if tt == t and (gid, p) in active))
    slices = {}
    for t, gs in team_games.items():
        if len(gs) < MIN_MAPS:
            continue
        slices[t, "all"] = Slice()
        by = collections.Counter(("patch", patch_group(games[g]["patch"])) for g in gs)
        by.update(("comp", lineup[t, g]) for g in gs if len(lineup[t, g]) == 5)
        for k, n in by.items():
            # A team that never changed its agents still has that line-up in the list.
            if (n >= MIN_COMP_MAPS) if k[0] == "comp" else (n >= MIN_PATCH_MAPS and k[1] is not None and n < len(gs)):
                slices[t, k] = Slice()

    # --- how far forward: distance to both spawns -------------------------
    spawn = {}
    for side in ("attacker", "defender"):
        xs = [at(r["pos"][p], r["buy"] + 3) for rs in rounds.values() for r in rs[:1]
              for p, (_, t) in r["pl"].items() if (r["gid"], p) in active and r["sides"].get(t) == side]
        xs = [x for x in xs if x]
        spawn[side] = (sorted(x[0] for x in xs)[len(xs) // 2], sorted(x[1] for x in xs)[len(xs) // 2])

    def forward(p, side):
        own, other = spawn[side], spawn["attacker" if side == "defender" else "defender"]
        return math.dist(p, own) / (math.dist(p, own) + math.dist(p, other))

    # --- walk through every round ----------------------------------------
    gun_steps = []
    for gid, rs in rounds.items():
        last_holder = {}
        for r in rs:
            live, end, plant = r["live"], r["end"], (r["plant"][0] if r["plant"] else None)
            pl = {p: (a.lower(), t) for p, (a, t) in r["pl"].items() if (gid, p) in active}
            dead = {}
            for k in sorted(r["kills"], key=lambda k: k[0]):
                dead.setdefault(k[2], k[0])
            for t, side in r["sides"].items():
                mine = [slices[k] for k in ((t, "all"), (t, ("patch", patch_group(games[gid]["patch"]))),
                                            (t, ("comp", lineup.get((t, gid))))) if k in slices]
                if not mine:
                    continue
                won = r["win"] == t
                s_id = "attack" if side == "attacker" else "defense"
                squad = {p: a for p, (a, tt) in pl.items() if tt == t}
                for s in mine:
                    s.games.add(gid)
                    if games[gid]["winner_team_id"] == t:
                        s.won_games.add(gid)
                    s.rounds[s_id][0] += 1
                    s.rounds[s_id][1] += won
                    for p, a in squad.items():
                        v = s.agent[s_id, player_name[p], a]
                        v[0] += 1
                        v[1] += won
                    if plant and r["plant"][1] is not None:
                        spot = min((q for q in PLACES if q[0] in SITES), key=lambda q: math.dist(
                            q[1:], (A[0] * r["plant"][1] + A[1] * r["plant"][2] + A[2], A[3] * r["plant"][1] + A[4] * r["plant"][2] + A[5])))
                        v = s.plants[s_id, SITES[spot[0]]]
                        v[0] += 1
                        v[1] += won
                        v[2] += plant - live <= 40
                # Skills. Backwards, since only the last placement before the round counts.
                seen, by_key = collections.Counter(), collections.defaultdict(list)
                for x in sorted(r["casts"], key=lambda c: -c["t"]):
                    p, ab, when = x["pid"], x["ab"], x["t"]
                    if p not in squad or ab not in ABILITIES or when > end or dead.get(p, math.inf) <= when:
                        continue
                    kind = ABILITIES[ab]["kind"]
                    if when < live:
                        if kind not in LASTING_KINDS and ab not in LASTING:
                            continue
                        if seen[p, ab] >= (1 if kind != "smoke" and ab != "trapwire" else 2):
                            continue
                        seen[p, ab] += 1
                    by_key[s_id, player_name[p], squad[p], ab].append((window(when, live, plant), x["p"][:2], x["end"]))
                for key, xs in by_key.items():
                    for s in mine:
                        s.used[key] += 1
                        for w, q, goal in xs:
                            s.ends[key][place(q)].append(((gid, r["n"]), w, *q, goal))
                        for name in {place(q) for _, q, _ in xs}:
                            v = s.place[key, name]
                            v[0] += 1
                            v[1] += won
                            for w in {w for w, q, _ in xs if place(q) == name}:
                                v[2 + w] += 1
                        for c in {cell(q) for _, q, _ in xs}:
                            v = s.cells[key, c]
                            v[0] += 1
                            for w in {w for w, q, _ in xs if cell(q) == c}:
                                v[1 + w] += 1
                # Operator and Odin.
                gear0, gear1 = r["gear0"], r["gear1"] or {}
                for gun in GUNS:
                    # The feed only lists guns in full states, so a holder at the barrier drop
                    # is counted as holding it until they die. Guns picked up later are not seen.
                    held = {p: min(end, dead.get(p, math.inf)) for p in squad if gun in gear1.get(p, ((), 0))[0]}
                    start = set(held)
                    # Sorted, so two players who held it equally long always give the same one.
                    main = max(sorted(start), key=lambda p: held[p], default=None)
                    pays = any(gun in g[0] or (g[1] or 0) >= PRICE[gun] for p, g in gear0.items() if p in squad)
                    before = last_holder.get((t, gun))
                    for s in mine:
                        v = s.gun_team[gun, s_id]
                        v[0] += bool(start)
                        v[1] += bool(start) and won
                        v[2] += pays
                        v[3] += pays and bool(start)
                        if main and before and before[1] == s_id:
                            v[4] += 1
                            v[5] += before[0] != main
                    if main:
                        last_holder[t, gun] = (main, s_id)
                    for p, until in held.items():
                        key = (gun, s_id, player_name[p], squad[p])
                        kept = gun in gear0.get(p, ((), 0))[0]
                        steps = collections.defaultdict(list)
                        when = live + 1
                        while when < until:
                            q = at(r["pos"][p], when)
                            if q:
                                steps[window(when, live, plant)].append(q)
                            when += STEP_S
                        if not steps:
                            continue
                        spent = {w: collections.Counter(map(place, qs)).most_common(1)[0][0] for w, qs in steps.items()}
                        spent_cell = {w: collections.Counter(map(cell, qs)).most_common(1)[0][0] for w, qs in steps.items()}
                        lead = {w: sorted(forward(q, side) for q in qs)[len(qs) // 2] for w, qs in steps.items()}
                        gun_steps.append((mine, key, lead))
                        for s in mine:
                            v = s.gun[key]
                            v[0] += 1
                            v[1] += won
                            v[3 if kept else 2] += 1
                            for name in set(spent.values()):
                                x = s.gun_place[key, name]
                                x[0] += 1
                                x[1] += won
                                for w, n in spent.items():
                                    x[2 + w] += n == name
                            for c in set(spent_cell.values()):
                                x = s.gun_cells[key, c]
                                x[0] += 1
                                y = s.gun_all[gun, s_id, c]
                                y[0] += 1
                                for w, n in spent_cell.items():
                                    x[1 + w] += n == c
                                    y[1 + w] += n == c
    # Forward = further from their own spawn than two in three holders of that gun, all teams together.
    marks = {}
    for gun in GUNS:
        for side in ("attack", "defense"):
            for w in range(1, 6):
                xs = sorted(lead[w] for _, k, lead in gun_steps if k[0] == gun and k[1] == side and w in lead)
                if len(xs) >= 30:
                    marks[gun, side, w] = xs[2 * len(xs) // 3]
    for mine, key, lead in gun_steps:
        fwd = {w for w, x in lead.items() if x > marks.get((key[0], key[1], w), math.inf)}
        for s in mine:
            v = s.gun_front[key]
            v[0] += bool(fwd)
            for w in fwd:
                v[1 + w] += 1

    for t in sorted({k[0] for k in slices}):
        whole = slices[t, "all"]
        names = sorted({k[1] for k in whole.agent})
        last = {p["name"] for r in teams[t]["rosters"] if r.get("latest") for p in r["players"]}
        rows = {"players": names, "current": [i for i, n in enumerate(names) if n in last], "places": names_of_places, "all": compact(whole, names_of_places, names), "patches": [], "comps": [], "once": []}
        last_used = {}
        for (tt, k), s in slices.items():
            if tt != t or k == "all":
                continue
            data = compact(s, names_of_places, names)
            if k[0] == "patch":
                rows["patches"].append({"from": PATCHES[k[1]][0], "to": PATCHES[k[1]][1], "data": data})
            else:
                rows["comps"].append({"agents": list(k[1]), "data": data})
                last_used[k[1]] = max(games[g]["started_at"] for g in s.games)
        rows["patches"].sort(key=lambda p: p["from"])
        # Most used first, and the newest of two used as often.
        rows["comps"].sort(key=lambda c: last_used[tuple(c["agents"])], reverse=True)
        rows["comps"].sort(key=lambda c: -c["data"]["maps"])
        # Rosters used on one map: only which agents, newest first. Counts of one map would be the story of one match.
        times = collections.Counter(lineup[t, g] for g in team_games[t] if len(lineup[t, g]) == 5)
        newest = sorted(team_games[t], key=lambda g: games[g]["started_at"], reverse=True)
        rows["once"] = [list(lineup[t, g]) for g in newest if times.get(lineup[t, g]) == 1]
        out[t][MAP] = rows
    print(MAP, len(rounds), "maps", sum(k[1] == "all" for k in slices), "teams", flush=True)

os.makedirs(OUT, exist_ok=True)
index = []
for t, maps in out.items():
    json.dump({"id": t, "maps": maps}, open(f"{OUT}/{t}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    index.append({"id": t, "name": teams[t]["name"], "league": teams[t]["league"], "to": teams[t]["to"],
                  "maps": sorted(([m, v["all"]["maps"]] for m, v in maps.items()), key=lambda x: (-x[1], x[0]))})
index.sort(key=lambda x: x["name"].lower())
json.dump(index, open(f"{OUT}/index.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(index), "teams", sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) // 1024, "KB")
