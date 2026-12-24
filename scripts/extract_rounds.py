"""Local working extract of the hackathon GRID data: sides, kills, plant and winner of every round.

A lighter extract_casts.py for build_teams.py: no skills or positions, but every map, in a few minutes.
The output contains licensed data. Keep it outside this repository and never upload it.

Usage: python3 extract_rounds.py <path to stl-hackathon-2026-grid-starter> <out.pkl>
"""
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
# Most lines are movement. Only lines that name one of these events are parsed.
WANTED = re.compile(rb'round-started-freezetime|round-ended-freezetime|team-won-round|killed-player|completed-plantBomb')

games = {}
for r in csv.DictReader(open(f"{DATA}/meta/games.csv")):
    if r["title"] == "val" and r["session_valid"] == "True":
        games.setdefault(r["series_id"], set()).add(r["game_id"])


def read(series):
    ids, rounds = games[series], {g: [] for g in games[series]}
    with zstandard.open(f"{DATA}/val/events_{series}_grid.jsonl.zst", "rb") as f:
        for line in io.BufferedReader(f, 1 << 20):
            if not WANTED.search(line):
                continue
            envelope = orjson.loads(line)
            t = datetime.fromisoformat(envelope["occurredAt"]).timestamp()
            for e in envelope["events"]:
                game = None
                for g in (e.get("seriesState") or {}).get("games", []):
                    if g["id"] in ids and (not e["includesFullState"] or (g.get("started") and not g.get("finished"))):
                        game = g
                if game is None:
                    continue
                kind, mine = e["type"], rounds[game["id"]]
                if kind == "round-started-freezetime":
                    mine.append({"gid": game["id"], "live": None, "end": None, "win": None, "plant": None, "kills": [],
                                 "sides": {team["id"]: team.get("side") for team in game["teams"]}})
                elif not mine:
                    continue
                elif kind == "round-ended-freezetime":
                    mine[-1]["live"] = t
                elif kind == "team-won-round" and mine[-1]["end"] is None:
                    mine[-1].update(end=t, win=e["actor"]["id"])
                elif kind in ("player-killed-player", "player-selfkilled-player", "player-teamkilled-player"):
                    mine[-1]["kills"].append((t, None, e["target"]["id"]))
                # Some feeds, mostly VCT 2025, credit a plant to the team instead of the player.
                elif kind in ("player-completed-plantBomb", "team-completed-plantBomb"):
                    mine[-1]["plant"] = mine[-1]["plant"] or (t,)
                elif kind in ("player-!completed-plantBomb", "team-!completed-plantBomb"):
                    mine[-1]["plant"] = None
    return [r for g in rounds.values() for r in g]


if __name__ == "__main__":
    biggest_first = sorted(games, key=lambda s: -os.path.getsize(f"{DATA}/val/events_{s}_grid.jsonl.zst"))
    with Pool() as pool:
        found = [r for part in pool.map(read, biggest_first, chunksize=1) for r in part]
    pickle.dump(found, open(OUT, "wb"))
    print(len(biggest_first), "series,", len(found), "rounds")
