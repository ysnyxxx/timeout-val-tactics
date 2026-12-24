"""Team records, usual line-ups and playing style for the app's Teams screen.

Input is the hackathon GRID data plus the private extracts from
extract_casts.py. Both are licensed and must never be committed. Output holds
totals per team only: no match, round or single-event record.

Win rates and agents cover every finished map in the data. Style covers the maps
that have an extract.

Usage: python3 build_teams.py <path to stl-hackathon-2026-grid-starter> <out.json> <map>=<extract.pkl>...
"""
import collections
import csv
import json
import math
import pickle
import re
import statistics
import sys

DATA, OUT = sys.argv[1:3]
EXTRACTS = dict(a.split("=", 1) for a in sys.argv[3:])

MIN_VCT_MAPS = 10
MIN_GC_MAPS, GC_ACTIVE_SINCE = 20, "2026"
MIN_MAP_GAMES = 3        # maps played before a map is listed for a team
FAST_PLANT_S = 40
TIME_END_S = 70
MIN_ROUNDS = 40          # rounds behind a style number before it is given
MIN_CLUTCHES = 25
Z = 1.64                 # a trait must be this many standard errors from the average...
MIN_GAP = 3              # ...and at least this many points


def table(name):
    return [r for r in csv.DictReader(open(f"{DATA}/meta/{name}.csv")) if r["title"] == "val"]


event = {r["series_id"]: r["event"] for r in csv.DictReader(open(f"{DATA}/val/series.csv"))}
games = sorted((g for g in table("games") if g["session_valid"] == "True" and g["finished"] == "True"
                and g["winner_team_id"]), key=lambda g: g["started_at"])
names = {t["team_id"]: re.sub(r" \(\d+\)$", "", t["name"]) for t in table("teams")}
player_name = {p["player_id"]: p["name"] for p in table("players")}
lineup = collections.defaultdict(dict)  # (game, team) -> player -> agent
for r in table("rosters"):
    if r["participation_status"] == "active":
        lineup[r["game_id"], r["team_id"]][r["player_id"]] = r["character_name"].lower()

team_games = collections.defaultdict(list)
for g in games:
    for i in "12":
        team_games[g[f"team{i}_id"]].append(g)


def league(gs):
    gc = sum("Game Changers" in event[g["series_id"]] for g in gs)
    return "gc" if gc * 2 > len(gs) else "vct"


chosen = {}
for t, gs in team_games.items():
    kind = league(gs)
    if kind == "vct" and len(gs) >= MIN_VCT_MAPS:
        chosen[t] = kind
    elif kind == "gc" and len(gs) >= MIN_GC_MAPS and gs[-1]["started_at"] >= GC_ACTIVE_SINCE:
        chosen[t] = kind

# --- style: [hits, chances] per team -------------------------------------
STYLE = ("attack", "defense", "pistol", "firstblood", "fast", "late", "postplant", "retake", "clutch")
tally = {t: {k: [0, 0] for k in STYLE} for t in chosen}
plant_times = collections.defaultdict(list)
style_rounds = collections.Counter()


def add(team, key, hit):
    if team in tally:
        tally[team][key][0] += bool(hit)
        tally[team][key][1] += 1


for path in EXTRACTS.values():
    played = collections.Counter()
    for r in pickle.load(open(path, "rb")):
        if not (r["live"] and r["end"]) or set(r["sides"].values()) != {"attacker", "defender"}:
            continue
        number = played[r["gid"]]
        played[r["gid"]] += 1
        atk = next(t for t, s in r["sides"].items() if s == "attacker")
        dfn = next(t for t, s in r["sides"].items() if s == "defender")
        team_of = {p: team for team in (atk, dfn) for p in lineup[r["gid"], team]}
        won = r["win"]
        for team in (atk, dfn):
            style_rounds[team] += 1
            add(team, "attack" if team == atk else "defense", won == team)
            if number in (0, 12):
                add(team, "pistol", won == team)
        kills = sorted((k for k in r["kills"] if k[2] in team_of and k[0] <= r["end"]), key=lambda k: k[0])
        if kills:
            for team in (atk, dfn):
                add(team, "firstblood", team_of[kills[0][2]] != team)
        if r["plant"]:
            after = r["plant"][0] - r["live"]
            plant_times[atk].append(after)
            add(atk, "fast", after <= FAST_PLANT_S)
            add(atk, "late", after >= TIME_END_S)
            add(atk, "postplant", won == atk)
            add(dfn, "retake", won == dfn)
        alive = {team: set(lineup[r["gid"], team]) for team in (atk, dfn)}
        last = set()
        for k in kills:
            alive[team_of[k[2]]].discard(k[2])
            for team, other in ((atk, dfn), (dfn, atk)):
                if len(alive[team]) == 1 and alive[other] and team not in last:
                    last.add(team)
                    add(team, "clutch", won == team)

average = {k: {kind: sum(tally[t][k][0] for t in chosen if chosen[t] == kind)
               / sum(tally[t][k][1] for t in chosen if chosen[t] == kind) for kind in ("vct", "gc")} for k in STYLE}


def pct(hits, n):
    return round(100 * hits / n)


teams = []
for t, kind in chosen.items():
    gs = team_games[t]
    wins = sum(g["winner_team_id"] == t for g in gs)
    # Line-up: who played the last map, then what each of them usually picks.
    now = lineup[gs[-1]["game_id"], t]
    roster = []
    for p in now:
        picks = collections.Counter(lineup[g["game_id"], t][p] for g in gs if p in lineup[g["game_id"], t])
        roster.append({"name": player_name[p], "maps": sum(picks.values()), "agents": [a for a, _ in picks.most_common(3)]})
    roster.sort(key=lambda r: (-r["maps"], r["name"]))

    maps = []
    for m in {g["map"].lower() for g in gs}:
        mine = [g for g in gs if g["map"].lower() == m]
        if len(mine) < MIN_MAP_GAMES:
            continue
        comps = collections.defaultdict(list)
        for g in mine:
            five = tuple(sorted(lineup[g["game_id"], t].values()))
            if len(five) == 5:
                comps[five].append(g["winner_team_id"] == t)
        five, results = max(comps.items(), key=lambda c: (len(c[1]), sum(c[1]), c[0]))
        maps.append({"map": m, "played": len(mine), "won": sum(g["winner_team_id"] == t for g in mine),
                     "comp": list(five), "compPlayed": len(results), "compWon": sum(results)})
    maps.sort(key=lambda m: (-m["played"], m["map"]))

    style, traits = {}, []
    for k in STYLE:
        hits, n = tally[t][k]
        if n < (MIN_CLUTCHES if k in ("clutch", "pistol") else MIN_ROUNDS):
            continue
        style[k] = {"pct": pct(hits, n), "n": n}
        mean = average[k][kind]
        gap = hits / n - mean
        if abs(gap) >= max(MIN_GAP / 100, Z * math.sqrt(mean * (1 - mean) / n)):
            traits.append((abs(gap) / math.sqrt(mean * (1 - mean) / n), {"id": k, "high": gap > 0}))
    traits.sort(key=lambda x: -x[0])
    teams.append({
        "id": t, "name": names[t], "league": kind, "played": len(gs), "won": wins,
        "from": gs[0]["started_at"][:7], "to": gs[-1]["started_at"][:7],
        "roster": roster, "maps": maps, "style": style, "styleRounds": style_rounds[t],
        "plantAt": round(statistics.median(plant_times[t])) if len(plant_times[t]) >= MIN_ROUNDS else None,
        "traits": [x for _, x in traits[:5]],
    })
teams.sort(key=lambda x: (x["league"] != "vct", -x["won"] / x["played"], x["name"]))
json.dump({"average": {k: {kind: round(100 * v) for kind, v in a.items()} for k, a in average.items()},
           "styleMaps": sorted(EXTRACTS), "teams": teams}, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(teams), "teams", collections.Counter(chosen.values()))
