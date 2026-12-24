"""Local working extract of the hackathon GRID data: rounds, kill places, plants and gear of every map.

The output contains licensed data. Keep it outside this repository and never upload it;
build_losses.py turns it into the match totals the app ships.

Usage: python3 extract_losses.py <path to stl-hackathon-2026-grid-starter> <out.pkl>
"""
import csv
import io
import pickle
import sys
from datetime import datetime
from multiprocessing import Pool

import orjson
import zstandard

DATA, OUT = sys.argv[1:3]
games = {}
for g in csv.DictReader(open(f"{DATA}/meta/games.csv", encoding="utf-8")):
    if g["title"] == "val" and g["session_valid"] == "True" and g["finished"] == "True":
        games.setdefault(g["series_id"], set()).add(g["game_id"])


def seconds(text):
    return datetime.fromisoformat(text).timestamp()


def loadouts(game):
    return {t["id"]: t.get("loadoutValue") for t in game["teams"]}


def rounds_of(sid):
    rounds = {g: [] for g in games[sid]}
    with zstandard.open(f"{DATA}/val/events_{sid}_grid.jsonl.zst", "rb") as f:
        for line in io.BufferedReader(f, 1 << 20):
            envelope = orjson.loads(line)
            t = seconds(envelope["occurredAt"])
            for e in envelope["events"]:
                kind = e["type"]
                full = e["includesFullState"]
                game = next((g for g in (e.get("seriesState") or {}).get("games", [])
                             if g["id"] in rounds and (not full or (g.get("started") and not g.get("finished")))), None)
                if game is None:
                    continue
                mine = rounds[game["id"]]
                if kind == "round-started-freezetime":
                    mine.append({"gid": game["id"], "sides": {x["id"]: x.get("side") for x in game["teams"]},
                                 "live": None, "end": None, "win": None, "how": None, "plant": None, "kills": [], "gear": None})
                elif not mine:
                    continue
                elif kind == "round-ended-freezetime":
                    mine[-1].update(live=t, gear=loadouts(game))
                elif kind == "team-won-round" and mine[-1]["end"] is None:
                    mine[-1].update(end=t, win=e["actor"]["id"], how=(e["actor"].get("stateDelta", {}).get("round") or {}).get("winType"))
                elif kind in ("player-killed-player", "player-selfkilled-player", "player-teamkilled-player"):
                    at = e["target"]["state"].get("game", {}).get("position") or {}
                    by = e["actor"]["id"] if kind == "player-killed-player" else None
                    mine[-1]["kills"].append((t, by, e["target"]["id"], at.get("x"), at.get("y")))
                elif kind in ("player-completed-plantBomb", "team-completed-plantBomb"):
                    # Some plants name only the team. Those have no position.
                    at = e["actor"]["state"].get("game", {}).get("position") or {}
                    mine[-1]["plant"] = (t, at.get("x"), at.get("y"))
                elif kind in ("player-!completed-plantBomb", "team-!completed-plantBomb"):
                    mine[-1]["plant"] = None
    return [r | {"sid": sid} for rs in rounds.values() for r in rs]


if __name__ == "__main__":
    with Pool() as pool:
        out = [r for rs in pool.imap_unordered(rounds_of, games, chunksize=2) for r in rs]
    pickle.dump(out, open(OUT, "wb"))
    print(len(games), "series", len(out), "rounds")
