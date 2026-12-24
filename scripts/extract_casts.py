"""Local working extract of the hackathon GRID data: every round and ability cast on one map.

The output contains licensed data. Keep it outside this repository and never upload it;
build_tactics.py turns it into the group statistics the app ships.

Usage: python3 extract_casts.py <path to stl-hackathon-2026-grid-starter> <map> <out.pkl>
"""
import csv,io,orjson,zstandard,sys,os,pickle,bisect,math
from datetime import datetime
from multiprocessing import Pool
D=sys.argv[1]; MAP=sys.argv[2]; OUT=sys.argv[3]
games={}
for r in csv.DictReader(open(f'{D}/meta/games.csv')):
    if r['title']=='val' and r['map'].lower()==MAP and r['session_valid']=='True': games.setdefault(r['series_id'],set()).add(r['game_id'])
event={r['series_id']:r['event'] for r in csv.DictReader(open(f'{D}/val/series.csv'))}
ros={}
for r in csv.DictReader(open(f'{D}/meta/rosters.csv')):
    if r['title']=='val' and r['game_id'] in games.get(r['series_id'],()): ros[r['game_id'],r['player_id']]=(r['character_name'],r['team_id'])
GUNS={'operator','odin'}
def gear(state):
    """player -> (Operators and Odins held, credits) from a full state."""
    return {p['id']:([i['id'] for i in p.get('inventory',{}).get('items',[]) if i['id'] in GUNS],p.get('money'))
            for tm in state['teams'] for p in tm.get('players',[])}
def rd(p):
    with zstandard.open(p,'rb') as f:
        for l in io.BufferedReader(f,1<<20): yield orjson.loads(l)
ts=lambda s: datetime.fromisoformat(s).timestamp()
def one(sid):
    gids=games[sid]; R={g:[] for g in gids}; pos={}
    for e in rd(f'{D}/val/events_{sid}_grid.jsonl.zst'):
        t=ts(e['occurredAt'])
        for ev in e['events']:
            ss=ev.get('seriesState') or {}
            cur=None
            for g in ss.get('games',[]):
                if g['id'] in gids and (not ev['includesFullState'] or (g.get('started') and not g.get('finished')) ):
                    cur=g
            if cur is None: continue
            gid=cur['id']; ty=ev['type']; rs=R[gid]
            for tm in cur.get('teams',[]):
                for p in tm.get('players',[]):
                    q=p.get('position')
                    if q: 
                        L=pos.setdefault((gid,p['id']),[])
                        if not L or t>L[-1][0]: L.append((t,q['x'],q['y']))
            if ty=='round-started-freezetime':
                sides={tm['id']:tm.get('side') for tm in cur['teams']}
                rs.append(dict(gid=gid,buy=t,live=None,end=None,kills=[],plant=None,win=None,sides=sides,casts=[],dmg=[],gear0=gear(cur),gear1=None))
            elif not rs: continue
            elif ty=='round-ended-freezetime': rs[-1]['live']=t; rs[-1]['gear1']=gear(cur)
            elif ty=='team-won-round' and rs[-1]['end'] is None: rs[-1]['end']=t; rs[-1]['win']=ev['actor']['id']
            elif ty=='player-killed-player' : 
                q=ev['target']['state'].get('game',{}).get('position') or {}
                rs[-1]['kills'].append((t,ev['actor']['id'],ev['target']['id'],q.get('x'),q.get('y')))
            elif ty in('player-selfkilled-player','player-teamkilled-player'): rs[-1]['kills'].append((t,None,ev['target']['id'],None,None))
            elif ty=='player-completed-plantBomb':
                q=ev['actor']['state'].get('game',{}).get('position') or {}
                rs[-1]['plant']=(t,q.get('x'),q.get('y'))
            elif ty=='player-!completed-plantBomb': rs[-1]['plant']=None
    starts={g:[r['buy'] for r in R[g]] for g in gids}
    bad=0
    for x in rd(f'{D}/val-ability-supplements/{sid}.jsonl.zst'):
        g=x['game_id']
        if g not in gids or not x['ability']: continue
        t=ts(x['occurred_at']); i=bisect.bisect_right(starts[g],t)-1
        if i<0: continue
        r=R[g][i]
        if x['quality'] in('ok','missing_after') and x['interpolated']: f=x['interpolated']
        else:
            c=[z for z in(x['frame_before'],x['frame_after']) if z and abs(z['offset_ms'])<=500]
            if not c: bad+=1; continue
            f=min(c,key=lambda z:abs(z['offset_ms']))
        p,v,w=f['position'],f['view'],f['velocity']
        r['casts'].append(dict(t=t,pid=x['player_id'],ab=x['ability'],slot=x['slot'],p=(p['x'],p['y'],p['z']),v=(v['x'],v['y'],v['z']),sp=math.hypot(w['x'],w['y'])))
    out=[]
    for g in gids:
        for i,r in enumerate(R[g]):
            r.update(sid=sid,event=event[sid],n=i+1)
            r['pl']={pid:ros[gg,pid] for gg,pid in ros if gg==g}
            r['pos']={}
            for pid in r['pl']:
                L=pos.get((g,pid),[]); a=bisect.bisect_left(L,(r['buy'],)); b=bisect.bisect_left(L,((r['end'] or r['buy'])+3,))
                r['pos'][pid]=L[a:b]
            out.append(r)
    return out,bad
if __name__=='__main__':
    ids=sorted(games,key=lambda s:-os.path.getsize(f'{D}/val/events_{s}_grid.jsonl.zst'))
    with Pool(4) as P: res=P.map(one,ids,chunksize=1)
    rounds=[r for o,_ in res for r in o]
    print(len(ids),'series',len(rounds),'rounds',sum(len(r['casts']) for r in rounds),'casts; dropped',sum(b for _,b in res))
    pickle.dump(rounds,open(OUT,'wb'))
