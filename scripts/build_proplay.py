"""Pro line-ups and usual enemy positions on one map, for the tactics screen.

Input is the hackathon GRID data plus the private extract from
extract_casts.py. Both are licensed and must never be committed. Output holds
group statistics only: no match, round, player or single position.

Line-ups: every five agents a team finished at least MIN_LINEUP maps with.

Rosters: the same for each single team, from MIN_TEAM_LINEUP maps, with the
month it was last used.

Positions: each round is looked at every few seconds in each phase. "pct" is
how often at least one living player of the side is at the place, with every
round counting the same. An agent's "pct" is how often that agent is there
while alive, in rounds where it was picked. "agents" lists the places each
agent is at most, out of all places. The same is counted for each team
on the Scout screen, and for each of its line-ups there. Those also have the
point where each agent stands in its top place, so the app can show the same
five agents in every phase.

Usage: python3 build_proplay.py <path to stl-hackathon-2026-grid-starter> <extract.pkl> <maps.json> <tactics/map.json> <scout dir from build_scout.py> <teams.json from build_teams.py> <out.json> <teams out.json>
"""
import bisect
import collections
import csv
import json
import math
import pickle
import re
import sys

from map_places import Areas

DATA, EXTRACT, MAPS, TACTICS, SCOUT, TEAMS, OUT, TEAMS_OUT = sys.argv[1:9]
tactics = json.load(open(TACTICS))  # from build_tactics.py
MAP = tactics["map"]

MIN_LINEUP = 5
MIN_TEAM_LINEUP = 2      # maps one team played with the same five agents
MIN_ROUNDS = 40          # rounds behind a phase before it is given
MIN_AGENT_ROUNDS, MIN_AGENT_SERIES, MIN_AGENT_SHARE = 30, 6, 0.1
MIN_TEAM_ROUNDS, MIN_TEAM_AGENT_ROUNDS = 8, 8  # for one team; the app shows the round count next to it
MIN_COMP_ROUNDS, MIN_COMP_SERIES = 3, 2  # for one line-up of one team; the app marks under 8 as a low sample
MIN_PCT, TOP_PLACES, TOP_AGENTS = 8, 6, 3
AGENT_PLACES, MIN_AGENT_PCT = 4, 3  # where one agent usually is
# Same phases as build_tactics.py. Seconds since the barriers drop, or since the plant.
ROUND_START_S, TIME_END_S, SPIKE_S = 15, 70, 45
FIRST_BLOOD_S = 10
RUSH_SPEED, RUSH_PLAYERS, RUSH_RANGE_M = 4.0, 3, 25
STEP_S = 5
BIN_CM = 200


def table(name):
    return [r for r in csv.DictReader(open(f"{DATA}/meta/{name}.csv")) if r["title"] == "val"]


# --- line-ups -------------------------------------------------------------
names = {t["team_id"]: re.sub(r" \(\d+\)$", "", t["name"]) for t in table("teams")}
lineup, active = collections.defaultdict(list), set()
for r in table("rosters"):
    if r["participation_status"] == "active":
        lineup[r["game_id"], r["team_id"]].append(r["character_name"].lower())
        active.add((r["game_id"], r["player_id"]))
games = [g for g in table("games") if g["map"].lower() == MAP and g["session_valid"] == "True"
         and g["finished"] == "True" and g["winner_team_id"]]
results = collections.defaultdict(lambda: collections.defaultdict(list))
last_used = collections.defaultdict(str)
for g in games:
    for i in "12":
        t = g[f"team{i}_id"]
        five = tuple(sorted(lineup[g["game_id"], t]))
        if len(set(five)) == 5:
            results[five][t].append(g["winner_team_id"] == t)
            last_used[five, t] = max(last_used[five, t], g["started_at"][:7])
known = {t["id"]: t for t in json.load(open(TEAMS))["teams"]}
# No team ids, and no wins from one or two maps: that would spell out single matches.
rosters = [{"name": known[t]["name"], "league": known[t]["league"], "agents": list(five), "played": len(w), "won": sum(w) if len(w) >= 3 else None, "to": last_used[five, t]}
           for five, by_team in results.items() for t, w in by_team.items() if t in known and len(w) >= MIN_TEAM_LINEUP]
rosters.sort(key=lambda x: (-x["played"], -(x["won"] or 0), x["name"], x["agents"]))
lineups = []
for five, by_team in results.items():
    played = sum(map(len, by_team.values()))
    if played < MIN_LINEUP:
        continue
    teams = sorted(by_team.items(), key=lambda x: (-len(x[1]), -sum(x[1]), names[x[0]]))
    lineups.append({"agents": list(five), "played": played, "won": sum(map(sum, by_team.values())),
                    "teams": [{"name": names[t], "played": len(w), "won": sum(w)} for t, w in teams]})
lineups.sort(key=lambda x: (-x["played"], -x["won"], x["agents"]))

# --- positions ------------------------------------------------------------
A = next(m for m in json.load(open(MAPS))["maps"] if m["id"] == MAP)["gameToAttack"]
areas = Areas(MAP)


def place(p):
    return areas.at(A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5])


def at(track, t):
    """Position at time t, or None when the feed has no sample close enough."""
    i = bisect.bisect_right(track, (t, math.inf, math.inf))
    before, after = (track[i - 1] if i else None), (track[i] if i < len(track) else None)
    if before and after and after[0] - before[0] <= 6:
        w = (t - before[0]) / max(after[0] - before[0], 1e-6)
        return before[1] + w * (after[1] - before[1]), before[2] + w * (after[2] - before[2])
    near = [p for p in (before, after) if p and abs(p[0] - t) < 1.5]
    return near[0][1:] if near else None


def steps(start, end):
    """Moments STEP_S apart inside a stretch, or its middle when it is shorter."""
    if end <= start:
        return []
    n = int((end - start) // STEP_S)
    return [start + STEP_S * (i + 0.5) for i in range(n)] or [(start + end) / 2]


def moments(r, team_of, side_of, overtime):
    """phase -> [(time, only this side or None)] for one round."""
    live, end = r["live"], r["end"]
    kills = sorted((k for k in r["kills"] if k[2] in team_of), key=lambda k: k[0])
    plant = r["plant"][0] if r["plant"] else None
    open_until = min(end, plant or math.inf)
    out = {
        "setup": [(live - 1, None)],
        "start": [(t, None) for t in steps(live, min(live + ROUND_START_S, open_until))],
        "mid": [(t, None) for t in steps(live + ROUND_START_S, min(live + TIME_END_S, open_until))],
        "late": [(t, None) for t in steps(live + TIME_END_S, open_until)],
        "postplant": [(t, None) for t in steps(plant, min(end, plant + SPIKE_S))] if plant else [],
    }
    if kills and kills[0][0] < end:
        out["firstblood"] = [(t, None) for t in steps(kills[0][0], min(end, kills[0][0] + FIRST_BLOOD_S))]
    if overtime:
        out["overtime"] = [m for w in ("start", "mid", "late") for m in out[w]]
    # Clutch: one side is down to its last player, and the other side is the enemy.
    alive = collections.Counter(side_of.values())
    for k in kills:
        alive[side_of[k[2]]] -= 1
        if alive[side_of[k[2]]] == 1 and k[0] < end:
            other = "attacker" if side_of[k[2]] == "defender" else "defender"
            out.setdefault("clutch", []).extend((t, other) for t in steps(k[0], min(end, k[0] + 30)))
    # Rush: three attackers running close together.
    for t in steps(live, open_until):
        running = []
        for p, side in side_of.items():
            if side == "attacker" and not any(k[2] == p and k[0] <= t for k in kills):
                a, b = at(r["pos"][p], t - 2), at(r["pos"][p], t)
                if a and b and math.dist(a, b) / 200 >= RUSH_SPEED:
                    running.append(b)
        if any(sum(math.dist(a, b) <= RUSH_RANGE_M * 100 for b in running) >= RUSH_PLAYERS for a in running):
            out.setdefault("rush", []).append((t, None))
    return out, kills


class Tally:
    """Where players were, over some of the rounds."""

    def __init__(self):
        self.there = collections.defaultdict(float)         # side, phase, place -> rounds with someone there
        self.agent_there = collections.defaultdict(float)   # side, phase, place, agent -> rounds there
        self.agent_rounds = collections.defaultdict(float)  # side, phase, agent -> rounds alive
        self.agent_series = collections.defaultdict(set)
        self.total = collections.Counter()                  # side, phase -> rounds
        self.agent_bins = collections.defaultdict(lambda: collections.defaultdict(float))
        self.phase_series = collections.defaultdict(set)
        self.bins = collections.defaultdict(lambda: collections.defaultdict(float))

    def add(self, side, phase, seen, agent_of, series):
        """One phase of one round. `seen` has player -> (place, position) for each moment."""
        self.total[side, phase] += 1
        self.phase_series[side, phase].add(series)
        w = 1 / len(seen)
        for spots in seen:
            for name in {n for n, _ in spots.values()}:
                self.there[side, phase, name] += w
            for p, (name, q) in spots.items():
                self.agent_there[side, phase, name, agent_of[p]] += w
                spot = round(q[0] / BIN_CM), round(q[1] / BIN_CM)
                self.bins[side, phase, name][spot] += w
                self.agent_bins[side, phase, name, agent_of[p]][spot] += w
        for p in {p for spots in seen for p in spots}:
            self.agent_rounds[side, phase, agent_of[p]] += sum(p in spots for spots in seen) * w
            self.agent_series[side, phase, agent_of[p]].add(series)


everyone = Tally()
# The teams on the Scout screen, and the line-ups they are split into there.
scouted = {}
for t in json.load(open(f"{SCOUT}/index.json")):
    if any(m == MAP for m, _ in t["maps"]):
        comps = json.load(open(f"{SCOUT}/{t['id']}.json"))["maps"][MAP]["comps"]
        scouted[t["id"]] = {"all": Tally(), **{",".join(sorted(c["agents"])): Tally() for c in comps}}
played = collections.Counter()
for r in pickle.load(open(EXTRACT, "rb")):
    if not (r["live"] and r["end"]) or set(r["sides"].values()) != {"attacker", "defender"}:
        continue
    overtime = played[r["gid"]] >= 24
    played[r["gid"]] += 1
    players = {p: v for p, v in r["pl"].items() if (r["gid"], p) in active}
    side_of = {p: r["sides"].get(v[1]) for p, v in players.items()}
    if collections.Counter(side_of.values()) != {"attacker": 5, "defender": 5}:
        continue
    agent_of = {p: v[0] for p, v in players.items()}
    tallies = {}
    for team, side in r["sides"].items():
        five = ",".join(sorted(a for p, a in agent_of.items() if side_of[p] == side))
        own = scouted.get(team, {})
        tallies[side] = [everyone, *(own[k] for k in ("all", five) if k in own)]
    phases, kills = moments(r, players, side_of, overtime)
    dead_at = {}
    for k in kills:
        dead_at.setdefault(k[2], k[0])
    for phase, times in phases.items():
        for side in ("attacker", "defender"):
            seen = []
            for t, only in times:
                if only not in (None, side):
                    continue
                spots = {p: at(r["pos"][p], t) for p, s in side_of.items() if s == side and dead_at.get(p, math.inf) > t}
                spots = {p: q for p, q in spots.items() if q}
                if spots:
                    seen.append({p: (place(q), q) for p, q in spots.items()})
            if seen:
                for tally in tallies[side]:
                    tally.add(side, phase, seen, agent_of, r["sid"])


def busiest(cells):
    """The busiest 6 m square of a place, which is always somewhere players really stand."""
    near = lambda c: sum(cells.get((c[0] + i, c[1] + j), 0) for i in (-1, 0, 1) for j in (-1, 0, 1))
    x, y = max(sorted(cells), key=near)
    return [x * BIN_CM, y * BIN_CM]


PHASES = ("setup", "start", "mid", "late", "postplant", "clutch", "overtime", "rush", "firstblood")


def summary(tally, min_rounds, min_agent_rounds, min_agent_series, comp=False, pins=False):
    """side -> phase -> {rounds, places, agents}, clearest places first. `comp` is one line-up of one team."""
    positions = {}
    for side, label in (("attacker", "attack"), ("defender", "defense")):
        positions[label] = {}
        for phase in PHASES:
            n = tally.total[side, phase]
            if n < min_rounds:
                continue
            # A few rounds from one match would tell about that match.
            if comp and n < MIN_TEAM_ROUNDS and len(tally.phase_series[side, phase]) < MIN_COMP_SERIES:
                continue
            rows = []
            known_agents = {a: rounds for (s, w, a), rounds in tally.agent_rounds.items()
                            if (s, w) == (side, phase) and rounds >= max(min_agent_rounds, 0 if comp else MIN_AGENT_SHARE * n)
                            and len(tally.agent_series[s, w, a]) >= min_agent_series}
            usual = {}
            for a, rounds in sorted(known_agents.items()):
                top = sorted(((-round(100 * tally.agent_there[side, phase, name, a] / rounds), name) for name in areas.names))
                usual[a] = {"n": round(rounds), "places": [[name, -pct] for pct, name in top[:AGENT_PLACES] if -pct >= MIN_AGENT_PCT]}
                # An agent the team used in one match gets no standing point: it would tell about that match.
                if pins and usual[a]["places"] and (comp or len(tally.agent_series[side, phase, a]) >= MIN_COMP_SERIES):
                    usual[a]["pos"] = busiest(tally.agent_bins[side, phase, top[0][1], a])
            for name in areas.names:
                share = 100 * tally.there[side, phase, name] / n
                if share < MIN_PCT:
                    continue
                agents = [(tally.agent_there[side, phase, name, a] / rounds, a, round(rounds)) for a, rounds in known_agents.items()]
                agents.sort(key=lambda x: (-x[0], x[1]))
                rows.append({"place": name, "pct": round(share), "pos": busiest(tally.bins[side, phase, name]),
                             "agents": [{"agent": a, "pct": round(100 * v), "n": n} for i, (v, a, n) in enumerate(agents[:TOP_AGENTS]) if v >= 0.05 or (i == 0 and v >= 0.005)]})
            rows.sort(key=lambda x: (-x["pct"], x["place"]))
            positions[label][phase] = {"rounds": n, "places": rows[:TOP_PLACES], "agents": usual}
    return positions


def save(data, path):
    json.dump(data, open(path, "w"), ensure_ascii=False, separators=(",", ":"))


save({"map": MAP, "maps": len(games), "lineups": lineups, "rosters": rosters,
      "positions": summary(everyone, MIN_ROUNDS, MIN_AGENT_ROUNDS, MIN_AGENT_SERIES)}, OUT)
save({t: {k: summary(v, MIN_TEAM_ROUNDS, MIN_TEAM_AGENT_ROUNDS, 1, pins=True) if k == "all" else summary(v, MIN_COMP_ROUNDS, MIN_COMP_ROUNDS, 1, comp=True, pins=True) for k, v in by.items()} for t, by in sorted(scouted.items())}, TEAMS_OUT)
print(MAP, len(games), "maps", len(lineups), "line-ups", len(scouted), "teams", dict(everyone.total))
