"""Team records, every line-up they used and playing style for the app's Teams screen.

Input is the hackathon GRID data plus the private extract from
extract_rounds.py. Both are licensed and must never be committed. Output holds
totals only: no match, round or single-event record, no score and no match date.
A line-up's totals per map, opponent and league are separate lists, and one with
under MIN_ROSTER_MAPS maps has no wins in them, so they don't spell out a match.

Everything covers each finished map in the data that GRID marks valid.

Usage: python3 build_teams.py <path to stl-hackathon-2026-grid-starter> <out.json> <rounds.pkl>
"""
import collections
import csv
import json
import math
import pickle
import re
import statistics
import sys

DATA, OUT, ROUNDS = sys.argv[1:4]

MIN_TEAM_MAPS = 4
MIN_ROSTER_MAPS = 3      # below this, a line-up lists its maps and opponents without wins
MIN_MAP_GAMES = 3        # maps played before a map is listed for a team
FAST_PLANT_S = 40
TIME_END_S = 70
MIN_ROUNDS = 40          # rounds behind a style number before it is given
MIN_CLUTCHES = 25
Z = 1.64                 # a trait must be this many standard errors from the average...
MIN_GAP = 3              # ...and at least this many points


def table(name):
    return [r for r in csv.DictReader(open(f"{DATA}/meta/{name}.csv")) if r["title"] == "val"]


series = list(csv.DictReader(open(f"{DATA}/val/series.csv")))
event = {r["series_id"]: r["event"] for r in series}
games = sorted((g for g in table("games") if g["session_valid"] == "True" and g["finished"] == "True"
                and g["winner_team_id"]), key=lambda g: g["started_at"])
names = {t["team_id"]: re.sub(r" \(\d+\)$", "", t["name"]).strip() for t in table("teams")}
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


chosen = {t: league(gs) for t, gs in team_games.items() if len(gs) >= MIN_TEAM_MAPS}

# --- leagues: when each was played ----------------------------------------
event_dates, event_games = collections.defaultdict(list), collections.defaultdict(list)
for r in series:
    event_dates[r["event"]].append(r["scheduled_start"][:10])
for g in games:
    event_games[event[g["series_id"]]].append(g)
event_order = sorted(event_games, key=lambda e: (min(event_dates[e]), e))
league_id = {e: i for i, e in enumerate(event_order)}


def league_name(e):
    if e == "VALORANT Masters - Masters Toronto":
        return "Masters Toronto 2025"
    return re.sub(r"^(Game Changers|VCT) ", "", e).replace(" - ", " ")


leagues = [{
    "name": league_name(e), "league": "gc" if "Game Changers" in e else "vct",
    "from": min(event_dates[e]), "to": max(event_dates[e]),
    "teams": len({g[f"team{i}_id"] for g in event_games[e] for i in "12"}), "played": len(event_games[e]),
} for e in event_order]

# --- style: [hits, chances] per team -------------------------------------
STYLE = ("attack", "defense", "pistol", "firstblood", "fast", "late", "postplant", "retake", "clutch")
tally = {t: {k: [0, 0] for k in STYLE} for t in chosen}
plant_times = collections.defaultdict(list)
style_rounds = collections.Counter()


def add(team, key, hit):
    if team in tally:
        tally[team][key][0] += bool(hit)
        tally[team][key][1] += 1


finished = {g["game_id"] for g in games}
played = collections.Counter()
for r in pickle.load(open(ROUNDS, "rb")):
    if r["gid"] not in finished or not (r["live"] and r["end"]) or set(r["sides"].values()) != {"attacker", "defender"}:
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


def record(gs, t, key, wins=True):
    """[{id, played, won}] per key(game), most played first."""
    groups = collections.defaultdict(list)
    for g in gs:
        groups[key(g)].append(g["winner_team_id"] == t)
    rows = [{"id": k, "played": len(v), "won": sum(v) if wins else None} for k, v in groups.items()]
    return sorted(rows, key=lambda x: (-x["played"], -(x["won"] or 0), str(x["id"])))


def opponent(g, t):
    return g["team2_id"] if g["team1_id"] == t else g["team1_id"]


def named(rows):
    """Counted by team id, since two teams can share a name. Shown by name."""
    return [{**r, "name": names[r["id"]]} for r in rows]


def roster(t, five, gs):
    """One line-up: its players with their usual agents, and totals by map, opponent and league."""
    clear = len(gs) >= MIN_ROSTER_MAPS
    players = []
    for p in five:
        picks = collections.Counter(lineup[g["game_id"], t][p] for g in gs)
        players.append({"name": player_name[p], "agents": [a for a, _ in picks.most_common(3)]})
    return {
        "players": sorted(players, key=lambda x: x["name"].lower()),
        # Wins of one or two maps would tell how a match ended, which is the match data itself.
        "played": len(gs), "won": sum(g["winner_team_id"] == t for g in gs) if clear else None,
        "from": gs[0]["started_at"][:7], "to": gs[-1]["started_at"][:7],
        "maps": record(gs, t, lambda g: g["map"].lower(), clear),
        "opponents": named(record(gs, t, lambda g: opponent(g, t), clear)),
        "leagues": record(gs, t, lambda g: league_id[event[g["series_id"]]], clear),
    }


teams = []
for t, kind in chosen.items():
    gs = team_games[t]
    wins = sum(g["winner_team_id"] == t for g in gs)
    by_five = collections.defaultdict(list)
    for g in gs:
        by_five[frozenset(lineup[g["game_id"], t])].append(g)
    rosters = [roster(t, five, mine) for five, mine in by_five.items()]
    latest = frozenset(lineup[gs[-1]["game_id"], t])
    for five, x in zip(by_five, rosters):
        x["latest"] = five == latest
    rosters.sort(key=lambda x: (-x["played"], -(x["won"] or 0), x["to"]))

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
        "rosters": rosters, "maps": maps,
        "leagues": sorted(record(gs, t, lambda g: league_id[event[g["series_id"]]]), key=lambda x: x["id"]),
        "style": style, "styleRounds": style_rounds[t],
        "plantAt": round(statistics.median(plant_times[t])) if len(plant_times[t]) >= MIN_ROUNDS else None,
        "traits": [x for _, x in traits[:5]],
    })
teams.sort(key=lambda x: (x["league"] != "vct", -x["won"] / x["played"], x["name"]))
json.dump({"average": {k: {kind: round(100 * v) for kind, v in a.items()} for k, a in average.items()},
           "leagues": leagues, "teams": teams}, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(teams), "teams", collections.Counter(chosen.values()))
