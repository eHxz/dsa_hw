# 京行 · 北京五环多模态通勤沙盘

**BeijingCommuteGraph**　数据结构与算法课程项目　宋佳程 · 信息科学技术学院　[评阅版本 v1.0.0](https://github.com/eHxz/dsa_hw/tree/v1.0.0)

[课程报告 PDF](docs/宋佳程-京行通勤沙盘.pdf) · [可编辑原稿](docs/报告.md) · [设计与证明](docs/算法与建模.md) · [实验记录](docs/验证.md) · [AI 协作](docs/协作.md)

北京大学、北京工业大学和对外经贸的同学约饭，选哪个地铁站？按三人的总时间选，模型推荐**惠新西街南口**。如果希望最远的同学少走一点，答案变成**太阳宫**，最慢者节省约 3.5 分钟，全组多花约 2.8 分钟。这是同一张图上两个不同优化目标的结果。

沙盘还面向跨区实习和周末出行。普通导航给出一组推荐方案，这里可以改变出发时刻、封掉一个路段、切换偏好，重放算法如何找到答案。所有时间均为模型估计，适用于课程实验。

![北京大学到国贸，Dijkstra 与 ALT 的实际浏览器回放](docs/replay.png)

## 先运行，再看代码

**离线评阅**只需 Node.js 22.12+ 和支持 WebGL2 的现代浏览器，无需安装 npm 包、Python、API Key 或地图服务。Windows 双击 `start.cmd` 会分配空闲本地端口并打开默认浏览器。也可在项目根目录运行下面的命令。

```sh
node serve.mjs
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)，关闭时按 Ctrl+C。不要直接双击 HTML，浏览器需要通过本机 HTTP 加载 Worker、二进制图和瓦片。若端口被占用，PowerShell 可运行 `$env:PORT=4180; node serve.mjs`。无地图时先确认硬件加速和 WebGL2 已启用。

| 复现操作 | 本版本的预期结果 |
|---|---|
| 默认北京大学 → 国贸，08:00，车轨接驳，时间优先 | 52.7 分钟、21.1 km。Dijkstra 扩展 25,229 个点，ALT 扩展 12,128 个点 |
| 切换骑行接驳，点开始竞速 | 49.4 分钟，经 4 号线和 1 号线，换乘 1 次 |
| 纯地铁，北京大学东门 → 国贸 | 42.3 分钟。站台口径不含首次候车和首尾步行，不能与门到门结果直接比较 |
| 点击 A* 反例实验，把 k 调到 3 | 错误启发返回 10 秒，基准为 9 秒 |
| 跨校约饭，切换公平目标并重新计算 | 最慢者优先选太阳宫，总时间优先选惠新西街南口 |
| 备选路线，等时圈，封路或停站 | 查看最多三条无环路线、15–60 分钟可达点集、受限后的绕行或不可达提示 |

点击算法卡可切换当前路线，点“行程详情”查看分段。拖动回放轴、暂停或变速，不会重复寻路。点击地图前先选工具。停站会同时阻断同名站台的穿站列车，封路会禁用选中的有向边和可匹配的反向边。点击左栏红色记录可撤销。移动端点“设置”展开侧栏。

[国贸建筑](docs/city.png) · [轨道行程](docs/journey.png) · [无环备选](docs/alternatives.png) · [等时圈](docs/iso.png) · [约饭](docs/meeting.png) · [跨省线路](docs/express.png) · [手机宽度](docs/mobile.png)

## 图与算法

![数据和渲染架构](docs/architecture.svg)

- `scripts/` 读取真实 OSM 节点和线路关系。五环附近矩形内的道路按节点身份连接，桥隧不会因投影交叉而自动相连。压缩度为 2 的连续路段，保留中间几何、方向、路种、车道、限速变化、信号和图层。Tarjan 保留主强连通分量，再接入全域轨道。共 **37,542 顶点、78,666 有向边、440 个站名、561 个分线站台、110 个换乘站**。保留属性变化点和合法终端让顶点数高于原定约 3 万。
- `core/` 只含 TypeScript 数据结构和算法。自写堆、迭代 Tarjan、KD 树、正反向 CSR、邻接表和图搜索。距离单位米，成本以整数毫秒存储。静态权值为 `ceil(α × 时间 + β × 不适 + γ × 300000 × 换乘标记)`。TD-Dijkstra 单独优化到达时刻，不把偏好成本当作钟表时间。
- `web/` 的 Worker 加载图与 16 个地标，计算路径并记录搜索顺序。主线程用 MapLibre 显示本地矢量瓦片与建筑，deck.gl 用直线回放搜索树，用完整几何显示路线。动画只更新过滤阈值，未把全城算法边做成 GeoJSON。
- `data/` 包含 4.53 MB 的路网二进制、4.81 MB 的地标表、元数据及 455 个本地瓦片。`dist/` 是可复核的预构建应用与命令行验证程序。

令 n、m 为顶点和边数，L 为地标数，p 为参与人数，K 为路径数，D = (n + m) log(m + 2)。下表给出本实现的主要开销，未计最终绘图。

| 模块 | 时间 | 空间与取舍 |
|---|---|---|
| CSR、邻接表、Tarjan | 构建或遍历 O(n+m) | O(n+m)，CSR 适合静态图，封路另用掩码 |
| KD 树 | 递归排序建树 O(n log² n)，查询通常很快，最坏 O(n) | O(n) 索引，局部投影下精确剪枝 |
| Dijkstra、A*、双向 A*、FIFO 时间依赖 | 最坏 O(D) | O(n+m)，惰性删除会保留旧堆项 |
| 有向 ALT | 预处理 O(LD)，单次 O(D + Lm) | 距离表 O(Ln)，另需搜索空间 |
| Yen、等时圈、聚会 | Yen 至多 O(Kn) 次子搜索，等时圈一次截断搜索，聚会 O(pD+pn) | Yen 保留候选与前缀，聚会需 p 份距离与前驱表 |

双向算法的势函数、正确终止式、有向 ALT 两个下界、FIFO 证明、Yen 附加开销和模式边界见[算法与建模](docs/算法与建模.md)。

## 验证和二次开发

离线可直接执行 `node dist/check.mjs`。重新计时用 `node --expose-gc dist/benchmark.mjs`，会更新 `docs/benchmark.json` 与图表。机器、浏览器、缓存和功耗设置都会影响时间。

```sh
# 以下为修改源码时的开发流程，首次安装需要 npm 仓库或本地缓存
npm ci
npm run dev
# 在另一个终端运行
npm test
npm run build
npm run browser
npm run bench
```

`npm run browser` 需要已安装的 Chrome，`BROWSER=msedge` 可指定 Edge。`npm run shots` 会更新报告所用截图。Vite 构建时可能提示 loaders.gl 的 Node 专用 child_process 导出警告。浏览器路径不执行这段代码，离线回归覆盖实际生产包。报告重新生成用 `npm run report`。

**本机验证**使用 Windows、Node.js 24.22.0、Chrome 159、Python 3.10.11。200 张小型随机多重图与独立简单路径枚举对照。固定种子的 1,000 组北京查询里，A*、双向 A* 和 ALT 均与 Dijkstra 同成本，含 111 组不可达。另测了同点、平行边、换乘、停站、封路、KD 扫描、长链 SCC、FIFO 和二进制往返。完整输出见[验证记录](docs/验证.md)。

![固定样本下的核心搜索对比](docs/benchmark.svg)

100 组查询的搜索耗时中位数为 1.45–3.00 ms。双向 A* 平均扩展最少，ALT 中位数最短，P95 却高于 Dijkstra。在本机 Radeon 860M 上，1440 × 900 回放的动画回调和大型探索层绘制提交分别为 60.0 和 60.6 次/秒，未测显示器最终呈现帧率。详见[浏览器原始记录](docs/browser.json)。

## 重新制图

运行时不需要重建。若要从原始文件复查，在项目根目录执行如下命令。

```sh
python -m pip install -r requirements.txt
python tests/test_build.py -v
python scripts/build_graph.py
node dist/check.mjs
```

脚本默认使用仓库随附的 `sources/beijing-20261225.osm.pbf`（37.6 MB），见 [SHA-256 与许可证](data/NOTICE.md)。可用 `--pbf 文件路径` 指定新快照。若移除内置快照，脚本会查找 `raw/region.pbf`，不存在时从 Geofabrik 下载。更新的 OSM 关系可能更改站序或编号，此时要先检查 `SERVICES` 和 22 号线补丁，并相应更新回归预期。`--stage prepare`、`--stage index`、`--stage tiles` 可单独运行。全流程在独立目录重新生成 458 个数据文件，与随附版本逐字节相同。

## 适用范围与来源

地图为 WGS84，地面框为 116.20–116.55°E、39.75–40.03°N。外围地图只提供背景。地铁按贯通服务合并 1 号线与八通线、4 号线与大兴线，合计 29 组。校园坐标为代表点。未建模真实班表、全部禁转、共享单车库存、价格、停车、进站安检波动或实时交通。接驳按最近合适路口近似，可能跨越障碍物。等时圈显示可达节点，不推断未采样地块。Yen 的前三条结果按同一权重排序，可能只有很短的路段不同。

14 条站间路线对照公开导航估时，平均绝对误差 3.50 分钟。没有同时间、同起终点的真人 GPS 实测样本，不能据此宣称真实到达精度。原始链接、误差最大案例、拥堵参数与外部参照见[验证文档](docs/验证.md)。

- 路网、轨道和建筑来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，经 [Geofabrik](https://download.geofabrik.de/asia/china/beijing.html) 提取，跨省线使用 [OSM 关系 23161100](https://www.openstreetmap.org/relation/23161100)。数据适用 ODbL 1.0。自有代码适用 [MIT](LICENSE)。
- PyOsmium 负责解析，Shapely 与 mapbox-vector-tile 负责制图，Vite 负责编译，MapLibre、deck.gl、Lucide 负责界面，Playwright 负责浏览器验证。第三方包许可见 [THIRD_PARTY.txt](dist/THIRD_PARTY.txt)。没有调用现成最短路或图算法库。

## AI 使用声明

**工具**为 OpenAI Codex。宋佳程提出北京高校通勤场景、规模和算法范围、离线与回放约束，提供课程标准及提交信息。Codex 参与方案选择、数据加工、核心代码、界面、测试、结果整理和报告生成。上述测试由 Agent 在本机执行，未将这些操作写成学生已经独立完成的审查。学生应在提交前自行复跑、解释关键证明，并按实际补充本人修改和判断。三项有证据的修正见[协作记录](docs/协作.md)。
