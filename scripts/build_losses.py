"""Totals for the app's Sandbox screen: what pro teams usually do, and all lost maps of Cloud9 added up.

Input is the hackathon GRID data plus the private extract from extract_losses.py.
Both are licensed and must never be committed. losses.json holds only totals over
many matches. The app reads single matches from the hackathon's own repository
while it runs (src/data/lossFeed.ts), and counts them the same way as here.

With a fourth path, the single matches are written there to check the app
against. Keep that file outside this repository too.

Usage: python3 build_losses.py <path to stl-hackathon-2026-grid-starter> <rounds.pkl> <src/data folder of this repo> [<check.json>]
"""
import collections
import csv
import json
import math
import pickle
import re
import sys

from map_places import PLACES

DATA, ROUNDS, OUT = sys.argv[1:4]
CHECK = sys.argv[4] if len(sys.argv) > 4 else None
CLOUD9 = {"79", "3429"}  # Cloud9 and Cloud9 GC
NO_TACTICS = ("fracture", "icebox", "pearl", "split", "summit")  # maps whose places only this screen uses
FAST_S, LATE_S = 15, 70  # where round start ends and time end begins, as in build_tactics.py
MORE_GEAR = 5000         # credits of gear that count as clearly better guns
MIN_SEEN = 2
MOST_RESULTS = 3
SIDES = {"attacker": "attack", "defender": "defense"}


def table(path):
    return list(csv.DictReader(open(f"{DATA}/{path}", encoding="utf-8")))


series = {r["series_id"]: r for r in table("val/series.csv")}
games = {g["game_id"]: g for g in table("meta/games.csv")
         if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True" and g["winner_team_id"]}
names = {t["team_id"]: re.sub(r" \(\d+\)$", "", t["name"]) for t in table("meta/teams.csv") if t["title"] == "val"}
lineup = collections.defaultdict(dict)  # (game, team) -> player -> agent
for r in table("meta/rosters.csv"):
    if r["title"] == "val" and r["participation_status"] == "active" and r["game_id"] in games:
        lineup[r["game_id"], r["team_id"]][r["player_id"]] = r["character_name"].lower()


def league(g):
    return "gc" if "Game Changers" in series[g["series_id"]]["event"] else "vct"


def teams_of(g):
    return g["team1_id"], g["team2_id"]


def score(g, team):
    a, b = int(g["team1_score"]), int(g["team2_score"])
    return [a, b] if team == g["team1_id"] else [b, a]


def geometry(name):
    text = open(f"{OUT}/maps/{name}Geometry.ts", encoding="utf-8").read()
    offset = re.search(r"offset: \{ x: (\S+), y: (\S+) \}", text)
    return (json.loads(re.search(r"gridToMap: (\[.*?\])", text).group(1)),
            float(re.search(r"scale: ([\d.]+)", text).group(1)), float(offset.group(1)), float(offset.group(2)))


GEOMETRY = {m: geometry(m) for m in {g["map"].lower() for g in games.values() if CLOUD9 & set(teams_of(g))}}


def place_at(name, x, y):
    """The named place closest to a GRID position."""
    (a, b, c, d, e, f), scale, ox, oy = GEOMETRY[name]
    u, v = (a * x + b * y + c - ox) / scale, (d * x + e * y + f - oy) / scale
    return min(PLACES[name].items(), key=lambda p: math.dist((u, v), p[1][:2]))[0]


rounds = collections.defaultdict(list)
for r in pickle.load(open(ROUNDS, "rb")):
    if r["gid"] in games and r["live"] and r["end"] and set(r["sides"].values()) == set(SIDES):
        rounds[r["gid"]].append(r)


def read_round(r, number, team):
    """One round as `team` saw it: side, won, and each thing that happened as key -> did it go well."""
    other = next(t for t in r["sides"] if t != team)
    side, won = SIDES[r["sides"][team]], r["win"] == team
    ours, theirs = set(lineup[r["gid"], team]), set(lineup[r["gid"], other])
    # Kills after the round is decided don't tell why it was won or lost.
    kills = sorted((k for k in r["kills"] if k[2] in ours | theirs and r["live"] <= k[0] <= r["end"]), key=lambda k: k[0])
    seen = {}
    if number in (0, 1, 12, 13):
        seen["pistol"] = won
    if kills:
        first = kills[0][2] in theirs
        seen["firstkill"] = first
        seen["ahead" if first else "behind"] = won
    if side == "attack":
        seen["plant"] = r["plant"] is not None
        if r["plant"]:
            seen["postplant"] = won
    else:
        seen["hold"] = r["plant"] is None
        if r["plant"]:
            seen["retake"] = won
    up, down = set(ours), set(theirs)
    for k in kills:
        (up if k[2] in ours else down).discard(k[2])
        if up and len(up) - len(down) >= 2:
            seen["twoup"] = won
        if len(up) == 1 and down:
            seen["clutch"] = won
    if r["gear"] and None not in (r["gear"].get(team), r["gear"].get(other)) and r["gear"][team] - r["gear"][other] >= MORE_GEAR:
        seen["gear"] = won
    return side, won, seen, [k for k in kills if k[2] in ours], bool(kills) and kills[0][2] in ours


def tally(rs, team):
    out = collections.defaultdict(lambda: {"attack": [0, 0], "defense": [0, 0]})
    for i, r in enumerate(rs):
        side, won, seen, _, _ = read_round(r, i, team)
        for key, good in {"round": won, **seen}.items():
            out[key][side][0] += good
            out[key][side][1] += 1
    return out


# --- what pros in each league usually do ---------------------------------
usual = {k: collections.defaultdict(lambda: {"attack": [0, 0], "defense": [0, 0]}) for k in ("vct", "gc")}
# Rounds won with and without a first kill, a plant, or a site kept clean.
worth = {k: collections.defaultdict(lambda: [[0, 0], [0, 0]]) for k in ("vct", "gc")}
for gid, rs in rounds.items():
    kind = league(games[gid])
    for team in teams_of(games[gid]):
        for i, r in enumerate(rs):
            side, won, seen, _, _ = read_round(r, i, team)
            for key, good in {"round": won, **seen}.items():
                usual[kind][key][side][0] += good
                usual[kind][key][side][1] += 1
                if key in ("firstkill", "plant", "hold"):
                    worth[kind][key][good][0] += won
                    worth[kind][key][good][1] += 1


def rate(pair):
    return round(pair[0] / pair[1], 3) if pair[1] else 0


def comp(gid, team):
    return sorted(lineup[gid, team].values())


def result(g, team):
    other = next(t for t in teams_of(g) if t != team)
    return {"team": names[team], "against": names[other], "date": g["started_at"][:10],
            "score": score(g, team), "agents": comp(g["game_id"], team)}


matches = []
for gid, g in games.items():
    for team in CLOUD9 & set(teams_of(g)):
        if g["winner_team_id"] == team:
            continue
        rs = rounds[gid]
        other = next(t for t in teams_of(g) if t != team)
        name = g["map"].lower()
        # A round missing from the feed would make every count wrong without a sign of it.
        if len(rs) != sum(score(g, team)) or sum(r["win"] == team for r in rs) != score(g, team)[0]:
            print("SKIPPED, feed is not complete:", g["series_id"], name, len(rs), score(g, team))
            continue
        deaths = {"attack": collections.Counter(), "defense": collections.Counter()}
        first = {"attack": collections.Counter(), "defense": collections.Counter()}
        first_agents, planted, planted_lost = collections.Counter(), collections.Counter(), collections.Counter()
        lost_at = collections.Counter()
        streak = longest = 0
        for i, r in enumerate(rs):
            side, won, _, died, died_first = read_round(r, i, team)
            streak = 0 if won else streak + 1
            longest = max(longest, streak)
            for n, (_, _, who, x, y) in enumerate(died):
                if n == 0 and died_first:
                    first_agents[lineup[gid, team][who]] += 1
                if x is None:
                    continue
                spot = place_at(name, x, y)
                deaths[side][spot] += 1
                if n == 0 and died_first:
                    first[side][spot] += 1
            if side == "defense" and r["plant"] and r["plant"][1] is not None:
                sites = {k: v for k, v in PLACES[name].items() if k.endswith(" Site")}
                (a, b, c, d, e, f), scale, ox, oy = GEOMETRY[name]
                _, x, y = r["plant"]
                at = ((a * x + b * y + c - ox) / scale, (d * x + e * y + f - oy) / scale)
                site = min(sites, key=lambda s: math.dist(at, sites[s][:2]))[0].lower()
                planted[site] += 1
                planted_lost[site] += not won
            if not won:
                after = r["end"] - r["live"]
                lost_at["postplant" if r["plant"] else "start" if after <= FAST_S else "late" if after >= LATE_S else "mid"] += 1
        in_series = [x for x in games.values() if x["series_id"] == g["series_id"]]
        same_map = sorted((x for x in games.values() if x["map"] == g["map"] and x is not g and league(x) == league(g)),
                          key=lambda x: x["started_at"], reverse=True)
        matches.append({
            "id": f"{g['series_id']}-{name}", "team": team, "league": league(g),
            "event": series[g["series_id"]]["event"], "stage": series[g["series_id"]]["stage"], "date": g["started_at"][:10],
            "map": name, "against": {"id": other, "name": names[other]}, "score": score(g, team),
            "series": [sum(x["winner_team_id"] == t for x in in_series) for t in (team, other)],
            "agents": comp(gid, team), "enemies": comp(gid, other),
            "facts": {k: v for k, v in sorted(tally(rs, team).items())},
            "streak": longest, "lostAt": lost_at,
            "plants": {s: [n, planted_lost[s]] for s, n in sorted(planted.items())},
            "places": {side: [[p, n, first[side][p]] for p, n in deaths[side].most_common() if n >= MIN_SEEN]
                       for side in ("attack", "defense")},
            "firstDown": next(([a, n] for a, n in first_agents.most_common(1) if n >= MIN_SEEN), None),
            "ourWins": [result(x, team) for x in same_map if x["winner_team_id"] == team][:MOST_RESULTS],
            "beatThem": [result(x, x["winner_team_id"]) for x in same_map
                         if other in teams_of(x) and x["winner_team_id"] not in (other, team)][:MOST_RESULTS],
        })
matches.sort(key=lambda m: m["date"], reverse=True)



def added(team):
    """All lost maps of one Cloud9 team added up."""
    mine = [m["facts"] for m in matches if m["team"] == team]
    return {"maps": len(mine), "facts": {
        k: {side: [sum(f[k][side][i] for f in mine if k in f) for i in (0, 1)] for side in ("attack", "defense")}
        for k in sorted({k for f in mine for k in f})}}


out = {
    "usual": {kind: {k: {side: rate(v) for side, v in sides.items()} for k, sides in sorted(usual[kind].items())} for kind in usual},
    "worth": {kind: {k: round(rate(v[1]) - rate(v[0]), 3) for k, v in sorted(worth[kind].items())} for kind in worth},
    "source": {kind: {"maps": sum(league(games[g]) == kind for g in rounds)} for kind in usual},
    "teams": {team: added(team) for team in sorted(CLOUD9)},
}
if CHECK:
    json.dump(matches, open(CHECK, "w", encoding="utf-8"), ensure_ascii=False)
json.dump(out, open(f"{OUT}/losses.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump({m: [{"name": k, "x": x, "y": y, "site": s, "upper": False} for k, (x, y, s) in PLACES[m].items()] for m in NO_TACTICS},
          open(f"{OUT}/maps/places.json", "w", encoding="utf-8"), separators=(",", ":"))
print(len(matches), "lost maps", collections.Counter(m["league"] for m in matches))
print(json.dumps({k: out[k] for k in ("usual", "worth", "source")}))
