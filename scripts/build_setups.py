"""How often pro teams won with a setup, such as 4 players on B and KAY/O on A. For the chat in the app's Sandbox.

Input is the hackathon GRID data plus the private extract from extract_setups.py. Both are licensed and must
never be committed. setups.json holds only totals over many rounds: how many, and how many were won.

A setup is where the living players of a team stand 10 seconds after the barriers drop on defense, and 20 seconds
after on attack. A place belongs to A, B, C or the middle, as in map_places.py. Players in a spawn are not counted.
Keys: "a1b4" is at least 1 player on A and 4 on B. "kay/o@a" is KAY/O on A, "kay/o@a|b4" also has 4 or more on B.

Usage: python3 build_setups.py <path to stl-hackathon-2026-grid-starter> <setups.pkl> <maps.json> <setups.json>
"""
import collections
import csv
import itertools
import json
import pickle
import sys

from map_places import PLACES, Areas

DATA, EXTRACT, MAPS, OUT = sys.argv[1:5]
CLOUD9 = {"79": "vct", "3429": "gc"}  # Cloud9 and Cloud9 GC
SIDES = {"attacker": "attack", "defender": "defense"}
LOOK_S = {"attack": 20, "defense": 10}
SKILL_S = 30              # skills used this soon after the barriers drop
MIN_ROUNDS = 8            # below this the app would call it a low sample
MIN_OWN, MIN_OWN_MAPS = 3, 2  # for Cloud9 alone, so no number is about one match
MIN_MAPS = 8              # for agent picks
LANES = ("a", "b", "c", "mid")


def table(path):
    return list(csv.DictReader(open(f"{DATA}/{path}", encoding="utf-8")))


games = {g["game_id"]: g for g in table("meta/games.csv")
         if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True" and g["winner_team_id"]}
lineup = collections.defaultdict(dict)  # (game, team) -> player -> agent
for r in table("meta/rosters.csv"):
    if r["title"] == "val" and r["participation_status"] == "active" and r["game_id"] in games:
        lineup[r["game_id"], r["team_id"]][r["player_id"]] = r["character_name"].lower()
to_drawing = {m["id"]: m["gameToAttack"] for m in json.load(open(MAPS))["maps"]}
areas = {m: Areas(m) for m in PLACES}


def lane(name, x, y):
    m = to_drawing[name]
    place = areas[name].at(m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5])
    return None if place.endswith("spawn") else PLACES[name][place][2]


def needs(counts):
    """Every "at least" that these players meet, as keys. The empty one is first."""
    for some in itertools.product(*(range(counts[z] + 1) for z in LANES)):
        yield "".join(f"{z}{n}" for z, n in zip(LANES, some) if n)


def setup_keys(where, agents):
    """All keys one team's round counts for. `where` is player -> lane."""
    counts = collections.Counter(z for z in where.values() if z)
    keys = {k for k in needs(counts) if k}
    for p, z in where.items():
        if z:
            # "1 on A" says nothing new next to an agent on A.
            keys |= {f"{agents[p]}@{z}" + (f"|{k}" if k else "") for k in needs(counts) if f"{z}1" not in k}
    return keys


class Tally:
    def __init__(self):
        self.rounds, self.won, self.maps = collections.Counter(), collections.Counter(), collections.defaultdict(set)

    def add(self, keys, won, gid):
        self.rounds.update(keys)
        if won:
            self.won.update(keys)
        for k in keys:
            if len(self.maps[k]) < MIN_OWN_MAPS:
                self.maps[k].add(gid)

    def total(self, least, maps=1):
        return {k: [n, self.won[k]] for k, n in sorted(self.rounds.items()) if n >= least and len(self.maps[k]) >= maps}


pros, own = collections.defaultdict(Tally), collections.defaultdict(Tally)
for r in pickle.load(open(EXTRACT, "rb")):
    g = games.get(r["gid"])
    if g is None or g["map"].lower() not in PLACES or not (r["live"] and r["end"]) or set(r["sides"].values()) != set(SIDES):
        continue
    name = g["map"].lower()
    for team, side in ((t, SIDES[s]) for t, s in r["sides"].items()):
        agents, won, keys = lineup[r["gid"], team], r["win"] == team, set()
        if len(agents) != 5:
            continue
        _, t, at = r["at"].get(LOOK_S[side], (None, None, None))
        if at and t < min(r["end"], r["plant"] or r["end"]):
            gone = {}
            for when, who, dead in sorted([(*k, True) for k in r["kills"]] + [(*k, False) for k in r["revives"]]):
                if when <= t:
                    gone[who] = dead
            where = {p: lane(name, *at[p]) for p in agents if p in at and not gone.get(p)}
            keys = setup_keys(where, agents) | {"all"}
        until = min(r["live"] + SKILL_S, r["plant"] or r["end"], r["end"])
        keys |= {f"{agents[p]}:{skill}@{z}" for t, p, skill, x, y in r["casts"]
                 if p in agents and r["live"] <= t <= until and (z := lane(name, x, y))}
        if not keys:
            continue
        pros[name, side].add(keys, won, r["gid"])
        if team in CLOUD9:
            own[name, side, CLOUD9[team]].add(keys, won, r["gid"])

picks = collections.defaultdict(Tally)
for gid, g in games.items():
    if g["map"].lower() in PLACES:
        for team in (g["team1_id"], g["team2_id"]):
            five = sorted(set(lineup[gid, team].values()))
            if len(five) == 5:
                keys = {*five, *("+".join(two) for two in itertools.combinations(five, 2))}
                picks[g["map"].lower()].add(keys, g["winner_team_id"] == team, gid)

out = {name: {
    "maps": sum(g["map"].lower() == name for g in games.values()),
    "picks": picks[name].total(MIN_MAPS),
    **{side: {"pros": pros[name, side].total(MIN_ROUNDS),
              **{mine: own[name, side, mine].total(MIN_OWN, MIN_OWN_MAPS) for mine in CLOUD9.values()}} for side in LOOK_S},
} for name in sorted(PLACES)}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(out, f, separators=(",", ":"))
    f.write("\n")
for name, m in out.items():
    print(name, m["maps"], "maps,", *(f"{side}: {m[side]['pros'].get('all')} rounds, {len(m[side]['pros'])} setups;" for side in LOOK_S))
