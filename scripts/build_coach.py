"""Totals for the coach in the app's Sandbox: what teams of each league usually do around a death, and what it changes.

Input is the hackathon GRID data plus the private extract from extract_fights.py. Both are licensed and
must never be committed. coach.json holds only totals over all maps of a league. The app counts single lost
maps the same way while it runs (src/data/deaths.ts), so a change here belongs there too.

With a fourth path, the counts of Cloud9's lost maps are written there to check the app against.
Keep that file outside this repository too.

Usage: python3 build_coach.py <path to stl-hackathon-2026-grid-starter> <fights.pkl> <src/data folder of this repo> [<check.json>]
"""
import collections
import csv
import json
import pickle
import re
import sys

DATA, FIGHTS, OUT = sys.argv[1:4]
CHECK = sys.argv[4] if len(sys.argv) > 4 else None
CLOUD9 = {"79", "3429"}  # Cloud9 and Cloud9 GC
TRADE_S, FIGHT_S, ENOUGH_ALIVE = 5, 6, 4
SIDES = {"attacker": "attack", "defender": "defense"}

on_map = set()
for skills in re.findall(r"^  '?[\w/]+'?: \[(.*)\],$", open(f"{OUT}/agentSkills.ts", encoding="utf-8").read(), re.M):
    on_map |= {a or b for a, b in re.findall(r"'([^']+)'|\"([^\"]+)\"", skills)}


def table(path):
    return list(csv.DictReader(open(f"{DATA}/{path}", encoding="utf-8")))


series = {r["series_id"]: r for r in table("val/series.csv")}
games = {g["game_id"]: g for g in table("meta/games.csv")
         if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True" and g["winner_team_id"]}
lineup = collections.defaultdict(set)  # (game, team) -> players
for r in table("meta/rosters.csv"):
    if r["title"] == "val" and r["participation_status"] == "active" and r["game_id"] in games:
        lineup[r["game_id"], r["team_id"]].add(r["player_id"])

rounds = collections.defaultdict(list)
for r in pickle.load(open(FIGHTS, "rb")):
    if r["gid"] in games and r["live"] and r["end"] and set(r["sides"].values()) == set(SIDES):
        rounds[r["gid"]].append(r)


def count_round(r, team):
    """Each habit of one round as (key, did it happen, did it go well after). The last is None when it changes nothing."""
    other = next(t for t in r["sides"] if t != team)
    ours, theirs = lineup[r["gid"], team], lineup[r["gid"], other]
    attack, won = SIDES[r["sides"][team]] == "attack", r["win"] == team
    kills = sorted((k for k in r["kills"] if k[2] in ours | theirs and r["live"] <= k[0] <= r["end"]), key=lambda k: k[0])
    alive, at_plant = {p: True for p in ours | theirs}, None
    came_back = {}
    back = sorted((b for b in r["revives"] if b[1] in ours | theirs), key=lambda b: b[0])

    def revive(until):
        while back and back[0][0] <= until:
            t, who = back.pop(0)
            alive[who], came_back[who] = True, t

    def left():
        return sum(alive[p] for p in ours)

    for i, (t, by, who, gun, helpers) in enumerate(kills):
        if r["plant"] and at_plant is None and t >= r["plant"]:
            revive(r["plant"])
            at_plant = left()
        revive(t)
        mine = left()
        alive[who] = False
        if who not in ours or by not in theirs:
            continue
        traded = any(k[2] == by and t <= k[0] <= t + TRADE_S and k[1] in ours for k in kills)
        if mine > 1:
            yield "traded", traded, won if i == 0 else None
        taken = [h for h in r["hits"] if h[2] == who and h[1] in theirs and came_back.get(who, r["live"]) <= h[0] <= t]
        last = next((h[3] for h in reversed(taken) if h[1] == by), None)
        yield "reply", sum(h[4] for h in r["hits"] if h[1] == who and h[2] == by and 0 <= t - h[0] <= FIGHT_S) > 0, None
        yield "helped", any(p in theirs and all(h[1] != p for h in taken) for p in helpers), None
        yield "skillhit", (gun or last) in on_map or any(h[3] in on_map for h in taken), None
        yield "operator", gun == "operator", None
    if r["plant"]:
        if at_plant is None:
            revive(r["plant"])
            at_plant = left()
        yield ("plantalive" if attack else "siteleft"), at_plant >= ENOUGH_ALIVE, won


def rate(pair):
    return round(pair[0] / pair[1], 3) if pair[1] else 0


out = {}
check = {}
for kind in ("vct", "gc"):
    # How often it happens in maps a team won and in maps it lost, and what follows with and without it.
    by_map = collections.defaultdict(lambda: {True: [0, 0], False: [0, 0]})
    after = collections.defaultdict(lambda: {True: [0, 0], False: [0, 0]})
    maps = 0
    for gid, rs in rounds.items():
        g = games[gid]
        if ("gc" if "Game Changers" in series[g["series_id"]]["event"] else "vct") != kind:
            continue
        maps += 1
        for team in (g["team1_id"], g["team2_id"]):
            mine = collections.defaultdict(lambda: [0, 0])
            for r in rs:
                for key, seen, good in count_round(r, team):
                    for pair in (by_map[key][g["winner_team_id"] == team], mine[key]):
                        pair[0] += seen
                        pair[1] += 1
                    if good is not None:
                        after[key][seen][0] += good
                        after[key][seen][1] += 1
            if team in CLOUD9 and g["winner_team_id"] != team:
                check[f"{g['series_id']}-{g['map'].lower()}"] = mine
    out[kind] = {"maps": maps, "habits": {
        key: {"usual": rate([a + b for a, b in zip(two[True], two[False])]), "of": two[True][1] + two[False][1],
              "won": rate(two[True]), "lost": rate(two[False]),
              **({"with": [rate(after[key][True]), after[key][True][1]], "without": [rate(after[key][False]), after[key][False][1]]}
                 if key in after else {})}
        for key, two in sorted(by_map.items())}}

json.dump(out, open(f"{OUT}/coach.json", "w", encoding="utf-8"), separators=(",", ":"))
if CHECK:
    json.dump(check, open(CHECK, "w"))
for kind, v in out.items():
    print(kind, v["maps"], "maps")
    for key, h in v["habits"].items():
        print("  ", key, h)
