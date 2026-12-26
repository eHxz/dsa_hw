"""Create a local Mapbox Vector Tile pyramid. No network tile server."""
from collections import defaultdict
from math import asinh, tan, radians, pi, floor
from pathlib import Path
from shapely.geometry import Polygon, LineString, box
import osmium as osm
import mapbox_vector_tile as mvt
from build_graph import ROADS, number


def project(x, y):
    return (x+180)/360, (1-asinh(tan(radians(y)))/pi)/2


def style(tags):
    kind = tags.get("highway", "").removesuffix("_link")
    if kind in ROADS:
        k = ROADS.index(kind)
        return "roads", {"k": k}, 10 if k <= 2 else 11 if k == 3 else 12 if k == 4 else 13
    if "building" in tags:
        h = number(tags.get("height"), number(tags.get("building:levels"), 4)*3)
        return "buildings", {"h": max(3, min(h, 530))}, 14
    if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
        return "water", {}, 10
    if tags.get("waterway") in ("river", "canal"):
        return "rivers", {}, 10
    if tags.get("leisure") in ("park", "garden") or tags.get("landuse") in ("forest", "grass") or tags.get("natural") == "wood":
        return "parks", {}, 10
    return None


def generate(pbf, bounds):
    # A low-zoom context map for the outlying railway terminals is separate
    # from the graph. No extra road can become a routing edge here.
    pyramid(pbf, (115.87, 39.42, 117.26, 40.39), True)
    pyramid(pbf, bounds, False)


def pyramid(pbf, bounds, overview):
    x0, y0 = project(bounds[0], bounds[3])
    x1, y1 = project(bounds[2], bounds[1])
    tiles = defaultdict(lambda: defaultdict(list))
    end = 10 if overview else 14
    folder = "context" if overview else "tiles"
    for z in range(8 if overview else 10, end+1):
        for x in range(floor(x0*(2**z)), floor(x1*(2**z))+1):
            for y in range(floor(y0*(2**z)), floor(y1*(2**z))+1):
                tiles[z,x,y]["roads"] = []
    ways = osm.FileProcessor(str(pbf), osm.osm.NODE | osm.osm.WAY).with_locations()
    for way in ways.with_filter(osm.filter.EntityFilter(osm.osm.WAY)):
        spec = style(way.tags)
        if not spec or len(way.nodes) < 2:
            continue
        layer, props, start = spec
        if overview:
            if layer == "buildings" or (layer == "roads" and props["k"] > 2):
                continue
            start = 8 if layer != "roads" else 8+props["k"]
        n = way.nodes[0]
        if not n.location.valid() or not (bounds[0]-.05 < n.lon < bounds[2]+.05 and bounds[1]-.05 < n.lat < bounds[3]+.05):
            continue
        coords = [project(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        area = layer not in ("roads", "rivers")
        if (area and (not way.is_closed() or len(coords) < 4)) or len(coords)<2:
            continue
        g = Polygon(coords) if area else LineString(coords)
        a,b,c,d = g.bounds
        if c<x0 or a>x1 or d<y0 or b>y1:
            continue
        if area and not g.is_valid:
            g = g.buffer(0)
        for z in range(start,end+1):
            s = 2**z
            if area and g.area*(256*s)**2 < 1:
                continue
            small = g.simplify(.24/(s*256)) if z<14 else g
            for x in range(floor(max(a,x0)*s), floor(min(c,x1)*s)+1):
                for y in range(floor(max(b,y0)*s), floor(min(d,y1)*s)+1):
                    part = small
                    if not (x<=a*s<=c*s<x+1 and y<=b*s<=d*s<y+1):
                        part = small.intersection(box((x-.01)/s,(y-.01)/s,(x+1.01)/s,(y+1.01)/s))
                    if part.is_empty or part.geom_type not in (("Polygon","MultiPolygon") if area else ("LineString","MultiLineString")):
                        continue
                    tiles[z,x,y][layer].append({"geometry":part, "properties":props})
    for (z,x,y), layers in sorted(tiles.items()):
        s = 2**z
        target = Path(f"data/{folder}/{z}/{x}/{y}.pbf")
        target.parent.mkdir(parents=True, exist_ok=True)
        options = dict(quantize_bounds=(x/s,y/s,(x+1)/s,(y+1)/s), y_coord_down=True)
        target.write_bytes(mvt.encode([{"name":k,"features":v} for k,v in layers.items()],default_options=options))
    print(len(tiles), "local vector tiles")
