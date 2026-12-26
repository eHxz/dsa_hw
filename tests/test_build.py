"""Purely local preprocessing tests. Run after installing requirements.txt."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_graph as bg


class PrepareTests(unittest.TestCase):
    def test_way_attributes_and_grade_separation(self):
        # Both middles occupy the same coordinates but have different IDs.
        xml = """<osm version="0.6">
        <node id="1" lat="39.90" lon="116.30"/>
        <node id="2" lat="39.90" lon="116.31"><tag k="highway" v="traffic_signals"/></node>
        <node id="3" lat="39.90" lon="116.32"/>
        <node id="4" lat="39.89" lon="116.31"/>
        <node id="5" lat="39.90" lon="116.31"/>
        <node id="6" lat="39.91" lon="116.31"/>
        <way id="1"><nd ref="1"/><nd ref="2"/><nd ref="3"/>
          <tag k="highway" v="primary"/><tag k="lanes" v="3"/>
          <tag k="maxspeed" v="30"/><tag k="oneway" v="-1"/>
          <tag k="bridge" v="yes"/><tag k="layer" v="2"/></way>
        <way id="2"><nd ref="4"/><nd ref="5"/><nd ref="6"/>
          <tag k="highway" v="residential"/><tag k="tunnel" v="yes"/></way>
        <way id="3"><nd ref="1"/><nd ref="4"/><tag k="highway" v="footway"/></way>
        <way id="4"><nd ref="1"/><nd ref="6"/><tag k="highway" v="tertiary"/>
          <tag k="access" v="private"/></way></osm>"""
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"sample.osm"
            path.write_text(xml)
            with patch.object(bg, "PBF", path):
                nodes, edges, raw = bg.compress()
        self.assertEqual((len(nodes), len(edges), raw), (4, 3, 6))
        a, b, c = edges
        self.assertEqual(nodes[a[0]], (116.32, 39.90))
        self.assertEqual(nodes[a[1]], (116.30, 39.90))
        self.assertEqual(a[4:8], [30, 1, 3, 2])
        self.assertEqual(a[9], [(116.31, 39.9)])
        self.assertEqual(a[10], 9)
        self.assertEqual(b[7], -1)
        self.assertEqual(b[:2], c[:2][::-1])
        self.assertFalse(set(a[:2]) & set(b[:2]))

    def test_compression(self):
        pts = [(116.31,39.9), (116.32,39.9), (116.33,39.9)]
        def edge(a, b, speed=30):
            return [a,b,2,100,speed,1,2,0,"street",[],8]
        nodes, arcs = bg.merge_boundaries(pts, [edge(0,1),edge(1,2)])
        self.assertEqual(nodes, pts[::2])
        self.assertEqual(arcs[0][3:6], [200,30,2])
        self.assertEqual(arcs[0][9], [pts[1]])
        for pair in [[edge(0,1),edge(2,1)], [edge(0,1),edge(1,2,20)]]:
            self.assertEqual(len(bg.merge_boundaries(pts,pair)[0]), 3)

    def test_track_matching(self):
        coords={0:(116.3,39.90),1:(116.31,39.90001),2:(116.32,39.9)}
        shapes=bg.rail_shapes([0,1,2],[[0,2]],coords)
        self.assertEqual(len(shapes),2)
        self.assertTrue(all(800<length<900 for length,_ in shapes))
        self.assertEqual(bg.rail_shapes([0,2],[],coords),[None])


if __name__=="__main__":
    unittest.main()
