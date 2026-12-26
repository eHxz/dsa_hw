# 数据归属

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。原始 PBF、data 下的路网、索引、瓦片及 scripts/line22.json 的 OSM 派生数据按 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。地图截图含 OSM 数据。再分发时请保留归属与许可信息。项目 MIT 许可适用于自有代码。

北京主体来自 [Geofabrik 北京区域](https://download.geofabrik.de/asia/china/beijing.html)，快照 2026-12-25 21:21:35 UTC。原文件 SHA-256 为 `1a7e83cd2f9fe73966d23cf82d71756750e705dc11839694f61e91a8205bd682`。地铁按路线关系取站序和轨道折线。开通当天另外提取 [OSM 关系 23161100](https://www.openstreetmap.org/relation/23161100) 第 1 版，按公告站序整理 22 号线，去掉编辑者元数据，保留所需的站名、节点位置、轨道顺序和关系编号。

`scripts/build_graph.py` 和 `scripts/index.ts` 是本数据库的完整转换过程。地图样式、速度假设、拥堵与换乘参数仅用于算法实验。厂商与数据贡献者未背书这些估计。依赖包声明见 [THIRD_PARTY.txt](../dist/THIRD_PARTY.txt)。
