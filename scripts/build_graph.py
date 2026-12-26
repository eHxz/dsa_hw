"""Prepare topology and map features. Final Tarjan, snapping, CSR and ALT run in TS."""
from pathlib import Path
from math import sin, cos, asin, sqrt, radians
from collections import defaultdict, Counter
import argparse
import hashlib
import json
import re
import subprocess
import urllib.request
import os
import osmium as osm

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
RAW = Path("raw")
PBF = RAW / "region.pbf"
BBOX = (116.20, 39.75, 116.55, 40.03)
URL = "https://download.geofabrik.de/asia/china/beijing/beijing-latest.osm.pbf"
ROADS = ["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "cycleway"]
SPEED = [78, 65, 48, 40, 34, 21, 16]
# One complete stop sequence per service. Through-running trips supersede short workings.
SERVICES = {
    1667139: "1号线", 1667236: "2号线", 18420549: "3号线", 2083780: "4号线",
    1721064: "5号线", 4625140: "6号线", 4623396: "7号线", 1721067: "8号线",
    2063278: "9号线", 1721075: "10号线", 13623625: "11号线", 18441518: "12号线",
    1667375: "13号线", 4611276: "14号线", 1350597: "15号线", 7800400: "16号线",
    13625142: "17号线", 20010805: "18号线", 13625325: "19号线", 2111424: "昌平线",
    1721084: "房山线", 8469053: "燕房线", 2201486: "亦庄线", 8008812: "S1线",
    8008876: "西郊线", 12567201: "亦庄T1线", 10136949: "大兴机场线",
    2062998: "首都机场线", 2062999: "首都机场线",
}


def inside(x, y):
    return BBOX[0] <= x <= BBOX[2] and BBOX[1] <= y <= BBOX[3]


def distance(a, b):
    x, y, X, Y = map(radians, (*a, *b))
    return 12742000 * asin(sqrt(sin((y-Y)/2)**2 + cos(y)*cos(Y)*sin((x-X)/2)**2))


def number(s, default):
    m = re.match(r"-?\d+", s or "")
    return int(m[0]) if m else default


def metro():
    relations = {}
    needed = set()
    for r in osm.FileProcessor(str(PBF), osm.osm.RELATION):
        if r.id in SERVICES:
            ids = [m.ref for m in r.members if m.type == "n" and m.role.startswith("stop")]
            needed.update(ids)
            relations[r.id] = (r.tags.get("colour", "#8c76ba"), ids)
    stops = {}
    for n in osm.FileProcessor(str(PBF), osm.osm.NODE).with_filter(osm.filter.IdFilter(needed)):
        name = re.sub("（.*?号线）", "", n.tags["name"])
        stops[n.id] = [name, n.location.lon, n.location.lat]
    lines = []
    for rid, name in SERVICES.items():
        color, ids = relations[rid]
        if len(ids) < 3:
            raise ValueError(f"Review changed OSM relation {rid}")
        lines.append(dict(name=name, color=color, relation=rid, stops=[stops[i] for i in ids]))
    return lines


def road_runs():
    source = osm.FileProcessor(str(PBF), osm.osm.WAY | osm.osm.NODE).with_locations()
    for w in source.with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter("highway")):
        tags = w.tags
        kind = tags["highway"]
        base = kind.removesuffix("_link")
        if base not in ROADS or tags.get("access") in ("no", "private"):
            continue
        t = ROADS.index(base)
        rule = tags.get("oneway", "yes" if kind in ("motorway", "motorway_link") or tags.get("junction") == "roundabout" else "no")
        direction = -1 if rule in ("-1", "reverse") else int(rule in ("yes", "1", "true"))
        bridge = tags.get("bridge", "no") != "no"
        tunnel = tags.get("tunnel", "no") != "no"
        layer = number(tags.get("layer"), int(bridge)-int(tunnel))
        speed = max(4, min(number(tags.get("maxspeed"), 100), SPEED[t], 32 if kind != base else 100))
        attrs = (t, direction, speed, number(tags.get("lanes"), 0), layer, tags.get("name", ""),
                 int(bridge) + 2*int(tunnel) + 4*int(kind != base))
        run = []
        for n in w.nodes:
            if n.location.valid() and inside(n.lon, n.lat):
                run.append((n.ref, (n.lon, n.lat)))
            else:
                if len(run) > 1:
                    yield attrs, run
                run = []
        if len(run) > 1:
            yield attrs, run


def compress():
    # Only identical OSM node IDs connect. Bridge crossings without a common
    # node are never split by a planar intersection. Keep attribute boundaries.
    signals = {n.id for n in osm.FileProcessor(str(PBF), osm.osm.NODE)
               .with_filter(osm.filter.TagFilter(("highway", "traffic_signals")))}
    runs = list(road_runs())
    degree = Counter()
    endpoints = set()
    positions = {}
    for _, run in runs:
        endpoints.update((run[0][0], run[-1][0]))
        positions.update(run)
        for (a, _), (b, _) in zip(run, run[1:]):
            degree[a] += 1
            degree[b] += 1
    ids = {}
    edges = []
    for (t, direction, speed, lanes, layer, name, flags), run in runs:
        start = 0
        for j in range(1, len(run)):
            end = run[j][0]
            if end not in endpoints and degree[end] == 2:
                continue
            part = run[start:j+1]
            start = j
            if direction == -1:
                part.reverse()
            for _ in range(1 if direction else 2):
                u, v = [ids.setdefault(i, len(ids)) for i in (part[0][0], part[-1][0])]
                if u != v:
                    pts = [p for _, p in part]
                    metres = sum(distance(a, b) for a, b in zip(pts, pts[1:]))
                    wait = sum(i in signals for i, _ in part[1:])
                    edges.append([u, v, t, round(metres, 3), speed, wait, lanes, layer, name,
                                  pts[1:-1], flags | (8 if direction else 0)])
                part.reverse()
    points, edges = merge_boundaries([positions[i] for i in ids], edges)
    return points, edges, len(positions)


def merge_boundaries(points, edges):
    """Join adjacent OSM ways only if both travel directions remain equivalent.
    A change of name, speed, layer, lane count or direction is a real boundary.
    """
    outgoing, incoming = defaultdict(list), defaultdict(list)
    for e in edges:
        outgoing[e[0]].append(e)
        incoming[e[1]].append(e)
    merge = set()
    for i, ins in incoming.items():
        outs = outgoing[i]
        if not (1 <= len(ins) == len(outs) <= 2):
            continue
        if len({a[0] for a in ins} | {b[1] for b in outs}) != 2:
            continue
        if len({(e[2], e[4], *e[6:9], e[10]) for e in ins + outs}) != 1:
            continue
        if all(sum(a[0] != b[1] for b in outs) == 1 for a in ins) and all(
                sum(a[0] != b[1] for a in ins) == 1 for b in outs):
            merge.add(i)
    # A pure cycle with no retained vertex has no connections to the main SCC.
    ids = {i: j for j, i in enumerate(i for i in range(len(points)) if i not in merge)}
    result = []
    for edge in edges:
        if edge[0] in merge:
            continue
        e = edge.copy()
        prev, v = e[:2]
        while v in merge:
            nxt = next(a for a in outgoing[v] if a[1] != prev)
            e[3] += nxt[3]
            e[5] += nxt[5]
            e[9] = e[9] + [points[v]] + nxt[9]
            prev, v = v, nxt[1]
        if e[0] != v:
            e[:2] = ids[e[0]], ids[v]
            result.append(e)
    return [points[i] for i in ids], result


def prepare():
    lines = metro()
    nodes, edges, raw = compress()
    with osm.io.Reader(str(PBF)) as reader:
        timestamp = reader.header().get("osmosis_replication_timestamp")
    print("points / vertices / arcs / services:", raw, len(nodes), len(edges), len(lines))
    content = dict(nodes=nodes, edges=edges, lines=lines, raw=raw, bbox=BBOX,
                   timestamp=timestamp, sha256=hashlib.sha256(PBF.read_bytes()).hexdigest())
    (RAW/"roads.json").write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["all", "prepare", "index", "tiles"], default="all")
    args = ap.parse_args()
    RAW.mkdir(exist_ok=True)
    if not PBF.exists() and args.stage != "index":
        urllib.request.urlretrieve(URL, RAW / "download.part")
        (RAW/"download.part").replace(PBF)
    if args.stage in ("all", "prepare"):
        prepare()
    if args.stage in ("all", "index"):
        subprocess.run(["npm.cmd" if os.name == "nt" else "npm", "run", "index"], check=True)
    if args.stage in ("all", "tiles"):
        from tiles import generate
        generate(PBF, BBOX)
