"""Local working extract of the hackathon GRID data: where all ten players stand at a few moments of every round, and their skills.

For build_setups.py. Only the lines around those moments are read, so all maps take a few minutes.
The output contains licensed data. Keep it outside this repository and never upload it.

Usage: python3 extract_setups.py <path to stl-hackathon-2026-grid-starter> <out.pkl>
"""
import bisect
import csv
import io
import os
import pickle
import re
import sys
from datetime import datetime
from multiprocessing import Pool

import orjson
import zstandard

DATA, OUT = sys.argv[1:3]
WANTED = re.compile(rb'round-started-freezetime|round-ended-freezetime|team-won-round|killed-player|revived-player|completed-plantBomb')
WHEN = re.compile(rb'"occurredAt": ?"([^"]+)"')
# Seconds after the barriers drop. The feed gives all positions at once, but only when something happens,
# so each look takes the closest moment within LOOK_S.
LOOKS, LOOK_S = (10, 20, 30), 4

games = {}
for g in csv.DictReader(open(f"{DATA}/meta/games.csv", encoding="utf-8")):
    if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True":
        games.setdefault(g["series_id"], set()).add(g["game_id"])


def seconds(text):
    return datetime.fromisoformat(text).timestamp()


def read(series):
    rounds, open_round = {g: [] for g in games[series]}, None
    with zstandard.open(f"{DATA}/val/events_{series}_grid.jsonl.zst", "rb") as f:
        for line in io.BufferedReader(f, 1 << 20):
            looking = []
            if open_round and open_round["live"]:
                t = seconds(WHEN.search(line)[1].decode())
                r = open_round
                looking = [n for n in LOOKS if abs(r["live"] + n - t) <= LOOK_S]
            if not looking and not WANTED.search(line):
                continue
            envelope = orjson.loads(line)
            t = seconds(envelope["occurredAt"])
            for e in envelope["events"]:
                full = e["includesFullState"]
                game = next((g for g in (e.get("seriesState") or {}).get("games", [])
                             if g["id"] in rounds and (not full or (g.get("started") and not g.get("finished")))), None)
                if game is None:
                    continue
                kind, mine = e["type"], rounds[game["id"]]
                if kind == "round-started-freezetime":
                    open_round = {"gid": game["id"], "sides": {x["id"]: x.get("side") for x in game["teams"]}, "start": t, "live": None,
                                  "end": None, "win": None, "plant": None, "kills": [], "revives": [], "at": {}, "casts": []}
                    mine.append(open_round)
                elif not mine:
                    continue
                elif kind == "round-ended-freezetime":
                    mine[-1]["live"] = t
                elif kind == "team-won-round" and mine[-1]["end"] is None:
                    mine[-1].update(end=t, win=e["actor"]["id"])
                elif kind in ("player-killed-player", "player-selfkilled-player", "player-teamkilled-player"):
                    mine[-1]["kills"].append((t, e["target"]["id"]))
                elif kind in ("player-revived-player", "player-selfrevived-player"):
                    mine[-1]["revives"].append((t, e["target"]["id"]))
                elif kind in ("player-completed-plantBomb", "team-completed-plantBomb"):
                    mine[-1]["plant"] = t
                elif kind in ("player-!completed-plantBomb", "team-!completed-plantBomb"):
                    mine[-1]["plant"] = None
                if looking and mine[-1] is open_round and open_round["live"]:
                    seen = {p["id"]: (q["x"], q["y"]) for team in game.get("teams", []) for p in team.get("players", []) if (q := p.get("position"))}
                    for n in looking:
                        off = abs(open_round["live"] + n - t)
                        if len(seen) == 10 and off < open_round["at"].get(n, (LOOK_S + 1,))[0]:
                            open_round["at"][n] = (off, t, seen)
    starts = {g: [r["start"] for r in mine] for g, mine in rounds.items()}
    try:
        with zstandard.open(f"{DATA}/val-ability-supplements/{series}.jsonl.zst", "rb") as f:
            for line in io.BufferedReader(f, 1 << 20):
                c = orjson.loads(line)
                if c["game_id"] not in rounds or not c["ability"]:
                    continue
                t = seconds(c["occurred_at"])
                i = bisect.bisect_right(starts[c["game_id"]], t) - 1
                near = [z for z in (c["interpolated"], c["frame_before"], c["frame_after"]) if z and abs(z.get("offset_ms", 0)) <= 500]
                if i >= 0 and near:
                    rounds[c["game_id"]][i]["casts"].append((t, c["player_id"], c["ability"], near[0]["position"]["x"], near[0]["position"]["y"]))
    except FileNotFoundError:
        pass  # Two series have no skill positions.
    return [r for mine in rounds.values() for r in mine]


if __name__ == "__main__":
    biggest_first = sorted(games, key=lambda s: -os.path.getsize(f"{DATA}/val/events_{s}_grid.jsonl.zst"))
    with Pool() as pool:
        found = [r for part in pool.imap_unordered(read, biggest_first, chunksize=1) for r in part]
    pickle.dump(found, open(OUT, "wb"))
    print(len(biggest_first), "series,", len(found), "rounds")
