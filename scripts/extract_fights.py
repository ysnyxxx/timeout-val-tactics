"""Local working extract of the hackathon GRID data: every fight of every map, for build_coach.py.

Who killed whom and with what, the damage before it, the assists and the revives.
The output contains licensed data. Keep it outside this repository and never upload it.

Usage: python3 extract_fights.py <path to stl-hackathon-2026-grid-starter> <out.pkl>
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
WANTED = re.compile(rb'round-started-freezetime|round-ended-freezetime|team-won-round|killed-player|damaged-player'
                    rb'|revived-player|completed-plantBomb')

games = {}
for g in csv.DictReader(open(f"{DATA}/meta/games.csv", encoding="utf-8")):
    if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True":
        games.setdefault(g["series_id"], set()).add(g["game_id"])


def in_round(actor):
    return (actor.get("stateDelta") or {}).get("round") or {}


def read(series):
    rounds = {g: [] for g in games[series]}
    with zstandard.open(f"{DATA}/val/events_{series}_grid.jsonl.zst", "rb") as f:
        for line in io.BufferedReader(f, 1 << 20):
            if not WANTED.search(line):
                continue
            envelope = orjson.loads(line)
            t = datetime.fromisoformat(envelope["occurredAt"]).timestamp()
            for e in envelope["events"]:
                full = e["includesFullState"]
                game = next((g for g in (e.get("seriesState") or {}).get("games", [])
                             if g["id"] in rounds and (not full or (g.get("started") and not g.get("finished")))), None)
                if game is None:
                    continue
                kind, mine = e["type"], rounds[game["id"]]
                if kind == "round-started-freezetime":
                    mine.append({"gid": game["id"], "sides": {x["id"]: x.get("side") for x in game["teams"]}, "live": None,
                                 "end": None, "win": None, "plant": None, "kills": [], "hits": [], "revives": []})
                elif not mine:
                    continue
                elif kind == "round-ended-freezetime":
                    mine[-1]["live"] = t
                elif kind == "team-won-round" and mine[-1]["end"] is None:
                    mine[-1].update(end=t, win=e["actor"]["id"])
                elif kind in ("player-killed-player", "player-selfkilled-player", "player-teamkilled-player"):
                    done = in_round(e["actor"])
                    mine[-1]["kills"].append((
                        t, e["actor"]["id"] if kind == "player-killed-player" else None, e["target"]["id"],
                        next(iter(done.get("weaponKills") or {}), None),
                        [a["playerId"] for a in done.get("killAssistsReceivedFromPlayer", [])]))
                elif kind == "player-damaged-player":
                    for s in in_round(e["actor"]).get("damageDealtSources", []):
                        mine[-1]["hits"].append((t, e["actor"]["id"], e["target"]["id"], s["source"]["name"], s["damageAmount"]))
                elif kind in ("player-revived-player", "player-selfrevived-player"):
                    mine[-1]["revives"].append((t, e["target"]["id"]))
                elif kind in ("player-completed-plantBomb", "team-completed-plantBomb"):
                    mine[-1]["plant"] = t
                elif kind in ("player-!completed-plantBomb", "team-!completed-plantBomb"):
                    mine[-1]["plant"] = None
    return [r for g in rounds.values() for r in g]


if __name__ == "__main__":
    biggest_first = sorted(games, key=lambda s: -os.path.getsize(f"{DATA}/val/events_{s}_grid.jsonl.zst"))
    with Pool() as pool:
        found = [r for part in pool.imap_unordered(read, biggest_first, chunksize=1) for r in part]
    pickle.dump(found, open(OUT, "wb"))
    print(len(biggest_first), "series,", len(found), "rounds")
