(function () {
'use strict';

/* 世界坐标 = 舞台像素：地图永远铺满整个画布，不再有黑边缩小 */
let W = 1200, H = 780;
const PI2 = Math.PI * 2;

/* ============================================================
   配置
============================================================ */
const CFG = {
  stationCost: 4000,      // 建一个站
  trackCostPerPx: 10,     // 每像素轨道造价
  riverCostPerPx: 16,     // 跨河段每像素额外造价（桥梁）
  mountainCostPerPx: 14,  // 穿山段每像素额外造价（隧道）
  schoolCostPerPx: 30,    // 穿学校段每像素额外造价（降噪 / 协调费用）
  medicalCostPerPx: 20,   // 穿医疗区段每像素额外造价（隔音 / 补偿）
  transferPenalty: 260,   // 换乘惩罚（寻路用）
  trainSpeed: 110,        // 列车速度 px/s
  dwellTime: 1.6,         // 停站时间 s
  trainCapacity: 12,      // 每列车基础载客量（扩建股道后编组扩容）
  walkSpeed: 68,          // 步行速度 px/s
  baseGenRate: 0.090,     // 需求系数为1时，每个格子每秒产生的乘客数（格子变小后按面积折算）
  daySeconds: 240,        // 现实秒 → 一整天
  refundRate: 0.5,
  startMoney: 70000,
  fareBase: 5,
  farePerPx: 0.03,
  coverageCells: 5,       // 每个车站的覆盖半径（格）：圈内的居民才会坐地铁、圈内的地点才会成为目的地
  influenceCells: 9,      // 影响范围半径（格）：比覆盖圈大、不显示在地图上；圈外到这里的居民「能走到地铁站但地铁不是最优」，只有部分会选地铁
  influenceShare: 0.35,   // 仅处于影响范围内的街区：居民选择地铁 / 作为目的地的权重比例（覆盖区内为 1）
  railMax: 3,              // 火车站数量上限（每座固定占相邻 2 格）
  railCountMin: 2,         // 每张地图至少生成的火车站数量（最多 railMax 座）
  airportOpenCityShare: 0.38, // 机场开放条件：已开发市区格数达到规划城区的 38%（偏后期）
  hubFlowDecay: 0.55,      // 枢纽接驳衰减：车站每远离枢纽 1 格，客流系数按 1/(1+0.55×(d-1)) 递减
  hubFlowFloor: 0.30,      // 枢纽接驳系数下限（覆盖圈边缘也不低于 30%）
  maxPassengers: 2000,
  stationBuildMin: 300,    // 建站工期（游戏分钟，300 分钟 = 5 游戏小时；1 游戏日 = 1440 分钟）
  trackBuildMinPerPx: 2.0, // 轨道施工速度：每像素轨道 2 游戏分钟（线路越长工期越久）
  tunnelBuildMul: 24,      // 跨河 / 穿山 / 穿越学校医疗的工期加成系数：×(1 + 附加费/24)

  // ---- 地铁升级：站台容量 / 列车 / 股道 / 低噪声线路 ----
  stationCap: 14,          // 车站基础候车容量（人）：候车人数超过容量后拥挤惩罚显著加重
  stationCapMul: [1, 1.85, 2.75], // 站台规模（0/1/2 级）对应的候车容量倍率
  stationQueueSlack: 5,    // 候车队列最多比容量多 5 人；满员后新到站乘客无法进站、直接流失（换乘不受容量限制）
  stationExpandBase: 3200, // 车站扩建基础造价（× 城市成本指数 × 地价系数）
  stationExpandStep: 2600, // 每扩建一级的造价增量
  stationExpandMin: 420,   // 车站扩建工期（游戏分钟）
  trainCost: 5200,         // 增购一列车
  trackUpgradeBase: 4600,  // 扩建股道基础造价
  trackUpgradePerPx: 14,   // 股道扩建按线路长度加价
  trackUpgradeMin: 480,    // 股道扩建工期（游戏分钟）
  noiseUpgradeBase: 4200,  // 低噪声线路改造基础造价
  noiseUpgradePerPx: 14,   // 降噪改造按线路长度加价
  noiseUpgradeMin: 360,    // 降噪改造工期（游戏分钟）
  noiseMul: [1, 0.55, 0.28], // 线路降噪等级（0/1/2）对学校 / 医院噪音干扰的倍率
  carsPerTrain: 4,         // 每列车固定编组车厢数（车厢升级按全线车厢总数计价）
  carUpgradeBase: 1600,    // 车厢升级基础造价
  carUpgradePerCar: 240,   // 车厢升级按「全线车厢数」每节加价
  carUpgradeMinBase: 240,  // 车厢升级基础工期（游戏分钟）
  carUpgradeMinPerCar: 12, // 车厢升级按每节车厢增加的工期（游戏分钟）
  carCapMul: [1, 1.25, 1.5], // 车厢等级（0/1/2）对单列编组容量的倍率（仅本线生效）

  // ---- 意见箱节奏：不再实时冒出，问题需持续一段时间、且按间隔逐条汇总 ----
  feedbackDelay: { 1: 120, 2: 60, 3: 30 }, // 各严重度问题需持续多少游戏分钟才形成一条意见
  feedbackInterval: 360,   // 两条新意见之间至少间隔的游戏分钟（约 6 小时，每天最多 4 条）
  feedbackMax: 3,          // 意见箱同时最多保留的意见条数
  feedbackCooldown: 360    // 问题解决后，同一问题再次提出前的冷却（游戏分钟）
};

/* 票价档位：票价越高单程收入越多，但愿意坐地铁的人会变少、居民满意度也会下降 */
const FARE_LEVELS = [
  { name: '优惠', mul: 0.75, demand: 1.15, sat: 4 },
  { name: '标准', mul: 1.00, demand: 1.00, sat: 0 },
  { name: '上浮', mul: 1.25, demand: 0.88, sat: -4 },
  { name: '高价', mul: 1.55, demand: 0.72, sat: -9 }
];
function fareInfo() { return FARE_LEVELS[S.fareLevel] || FARE_LEVELS[1]; }

/* 分阶段经营目标：按顺序达成，奖励直接到账 */
const GOALS = [
  { title: '启用 2 座车站', reward: 8000, need: 2, cur: () => S.stations.filter(s => s.state === 'open').length,
    fmt: c => '已启用 ' + c + ' / 2 座' },
  { title: '首条线路通车并累计载客 30 人次', reward: 18000, need: 30, cur: () => S.totalRiders,
    fmt: c => c + ' / 30 人次' },
  { title: '同时运营 2 条线路', reward: 30000, need: 2, cur: () => S.lines.filter(lineLive).length,
    fmt: c => c + ' / 2 条' },
  { title: '全市居民满意度达到 70%', reward: 45000, need: 70, cur: () => S.satisfaction,
    fmt: c => c + '% / 70%' },
  { title: '累计载客 800 人次', reward: 90000, need: 800, cur: () => S.totalRiders,
    fmt: c => c + ' / 800 人次' }
];

/* ============================================================
   区域与客流曲线
============================================================ */
const TYPES = {
  residential: { i: 0, name: '住宅区', color: '#6FB86A' },
  office:      { i: 1, name: '办公区', color: '#5B8DEF' },
  school:      { i: 2, name: '学区',   color: '#E8A63C' },
  commercial:  { i: 3, name: '商业区', color: '#E36D8E' },
  medical:     { i: 4, name: '医疗区', color: '#3FB3A6' },
  park:        { i: 5, name: '公园绿地', color: '#A9C46C' },
  suburb:      { i: 6, name: '郊区',   color: '#C9AA6C' },
  water:       { i: 7, name: '河流',   color: '#8CC7E6' },
  mountain:    { i: 8, name: '山地',   color: '#BFAE8C' },
  rail:        { i: 9, name: '火车站', color: '#9B6B43' },
  airport:     { i: 10, name: '机场',  color: '#2F86C9' }
};
/* 需要画「区域符号」的类型：符号底色 / 簇轮廓用各类型的深色版本 */
const TYPE_DARK = {
  office:     '#3C6BD0',
  commercial: '#D1477A',
  park:       '#4C8A46',
  medical:    '#1C8F86',
  school:     '#CC861C',
  rail:       '#8A4F2E',
  airport:    '#1F68A8'
};
/* 图例里展示的可生成区域类型（河流/山地是叠加在地形层的） */
const TYPE_KEYS = ['residential', 'suburb', 'office', 'school', 'commercial', 'medical', 'park', 'rail', 'airport'];
const TYPE_COLORS = ['#6FB86A', '#5B8DEF', '#E8A63C', '#E36D8E', '#3FB3A6', '#A9C46C', '#C9AA6C', '#8CC7E6', '#BFAE8C', '#9B6B43', '#2F86C9'];
const TYPE_COUNT = TYPE_COLORS.length;

/* 每条曲线是 [小时, 强度] 关键点，线性插值。gen=从这里出发，attract=想到这里来 */
const PROFILES = {
  residential: {
    gen: [[0,.06],[5,.06],[6,.35],[7,.9],[8,1],[9,.6],[10,.4],[14,.4],[16,.5],[17,.65],[18,.85],[19,.9],[20,.65],[21,.45],[22,.25],[24,.06]],
    attract: [[0,.25],[6,.2],[8,.15],[10,.25],[15,.3],[16,.45],[17,.7],[18,.95],[19,1],[20,.8],[21,.65],[22,.55],[24,.25]]
  },
  office: {
    gen: [[0,.03],[5,.03],[6,.1],[7,.25],[8,.35],[9,.45],[11,.5],[12,.75],[13,.65],[14,.5],[16,.55],[17,.8],[18,.95],[19,.85],[20,.5],[21,.3],[22,.15],[24,.03]],
    attract: [[0,.05],[5,.05],[6,.2],[7,.65],[8,1],[9,1],[10,.85],[11,.75],[12,.65],[13,.75],[14,.85],[15,.85],[16,.75],[17,.5],[18,.35],[19,.3],[20,.25],[21,.2],[22,.1],[24,.05]]
  },
  school: {
    gen: [[0,.02],[6,.02],[6.5,.2],[7,.65],[8,.75],[9,.25],[11,.18],[12,.4],[13,.35],[14,.18],[15,.22],[16,.65],[17,.85],[18,.5],[19,.25],[20,.15],[22,.05],[24,.02]],
    attract: [[0,.03],[6,.1],[7,.8],[8,1],[9,.75],[10,.55],[11,.5],[12,.55],[13,.6],[14,.65],[15,.55],[16,.35],[17,.2],[18,.15],[19,.1],[21,.05],[24,.03]]
  },
  commercial: {
    gen: [[0,.06],[5,.06],[7,.18],[9,.28],[10,.45],[11,.65],[12,.85],[13,.75],[14,.55],[15,.55],[16,.6],[17,.7],[18,.8],[19,.9],[20,.8],[21,.58],[22,.38],[23,.2],[24,.06]],
    attract: [[0,.3],[5,.2],[7,.15],[9,.3],[10,.45],[11,.6],[12,.9],[13,.8],[14,.6],[15,.55],[16,.55],[17,.6],[18,.75],[19,.9],[20,.8],[21,.6],[22,.45],[23,.35],[24,.3]]
  },
  medical: {
    gen: [[0,.04],[5,.04],[6,.1],[7,.3],[8,.55],[9,.6],[10,.55],[11,.5],[12,.35],[13,.4],[14,.45],[15,.45],[16,.45],[17,.4],[18,.32],[19,.28],[20,.22],[21,.16],[22,.1],[24,.04]],
    attract: [[0,.08],[6,.15],[7,.4],[8,.65],[9,.75],[10,.7],[11,.6],[12,.45],[13,.5],[14,.55],[15,.55],[16,.5],[17,.4],[18,.3],[19,.25],[20,.2],[21,.15],[22,.1],[24,.08]]
  },
  park: {
    gen: [[0,.02],[6,.04],[8,.08],[10,.16],[12,.22],[15,.22],[18,.28],[20,.24],[22,.1],[24,.02]],
    attract: [[0,.04],[6,.12],[8,.28],[10,.36],[14,.4],[17,.45],[19,.5],[21,.3],[22,.12],[24,.04]]
  },
  suburb: {   // 郊区：无人居住，不产生也不吸引乘客（等地铁通了、城市扩张后才开发成街区）
    gen: [[0,0],[24,0]],
    attract: [[0,0],[24,0]]
  },
  rail: {   // 火车站：全天都有城际客流，整体随时间起伏（早高峰进城到达多、晚高峰出发赶车多）
    gen: [[0,.55],[4,.52],[6,.68],[8,1.0],[10,.78],[12,.70],[14,.74],[16,.86],[18,1.05],[19,.98],[20,.86],[22,.66],[24,.55]],
    attract: [[0,.58],[4,.54],[6,.72],[7,.95],[8,1.05],[10,.88],[12,.78],[14,.76],[16,.85],[18,.96],[20,.88],[22,.68],[24,.58]]
  },
  airport: {   // 机场：全天都有航班客流（日夜都有进出港），清晨/傍晚出发多、午前到达多；隐藏到开放后才产生 / 吸引客流
    gen: [[0,.68],[4,.64],[5,.82],[6,1.0],[7,1.12],[9,.95],[11,.80],[13,.78],[15,.86],[17,1.0],[18,1.1],[19,1.12],[20,1.02],[22,.84],[24,.68]],
    attract: [[0,.72],[4,.68],[5,.80],[6,.88],[8,1.0],[10,1.08],[12,1.12],[14,1.1],[16,1.08],[18,1.12],[19,1.15],[20,1.08],[22,.90],[24,.72]]
  },
  water: {
    gen: [[0,0],[24,0]],
    attract: [[0,0],[24,0]]
  },
  mountain: {
    gen: [[0,0],[24,0]],
    attract: [[0,0],[24,0]]
  }
};

function sampleCurve(pts, h) {
  if (h <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (h >= a[0] && h <= b[0]) {
      const t = (h - a[0]) / ((b[0] - a[0]) || 1);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return pts[pts.length - 1][1];
}
/* 每格的人流密度倍率：同样面积下，商业区最旺、学校次之、住宅被摊薄、公园最冷清 */
const TYPE_DENSITY = { residential: 0.70, office: 1.20, school: 3.0, commercial: 4.0, medical: 1.35, park: 0.35, suburb: 0, rail: 2.8, airport: 7.6, water: 0, mountain: 0 };  // 机场 4 格整块客流约为火车站 5 倍
const FLOW_VIS = 2.2;      // 图层配色的归一化基准：单格流量达到 2.2 记为最深（商业高峰才会顶满）
const cellGen = (cell, h) => sampleCurve(PROFILES[cell.type].gen, h) * TYPE_DENSITY[cell.type];
const cellAttr = (cell, h) => sampleCurve(PROFILES[cell.type].attract, h) * TYPE_DENSITY[cell.type];

const LINE_COLORS = [
  '#E4572E', '#2E86DE', '#16A085', '#9B59B6', '#F39C12', '#E84393', '#00A8A8', '#2E9E4F',
  '#D6455A', '#3F51B5', '#C98A2E', '#1E9AC8', '#C044B8', '#9AAB2F', '#6D7F8B', '#A0522D'
];

/* ============================================================
   状态
============================================================ */
const S = {
  time: 360,            // 距 0 点的分钟数
  day: 1,
  money: CFG.startMoney,
  speed: 1,
  tool: 'station',
  drawing: null,        // {points:[stationId...], color}
  stations: [],
  lines: [],
  passengers: [],       // 只存「步行中 / 未服务」的乘客；候车的在 station.queue，乘车的在 train.passengers
  mouse: null,
  hoverStation: null,
  dayRiders: 0,
  dayRevenue: 0,
  dayExpense: 0,
  dayUnserved: 0,
  totalRiders: 0,
  totalUnserved: 0,
  satisfaction: 55,     // 全市居民满意度（0–100），由分格满意度加权平均
  fareLevel: 1,         // 票价档位（FARE_LEVELS 下标）：0 优惠 / 1 标准 / 2 上浮 / 3 高价
  yestUnserved: 0,      // 昨日未服务人次（意见箱参考）
  goalIndex: 0,         // 当前经营目标下标
  feedbackCount: 0,     // 当前意见箱里的市民反馈条数
  fbTrack: {},          // 意见键 -> { since: 首次发现该问题的游戏分钟 }
  fbActive: {},         // 当前已汇总到意见箱的意见键集合
  fbMute: {},           // 意见键 -> 冷却到期游戏分钟（问题解决后短期不再重复提出）
  fbLastNewAt: -1e9,    // 上一条新意见产生的游戏分钟
  devProgress: 0.25,    // 城市开发进度（0–1）：随天数与地铁建设推进，用来抬高造价
  nextId: 1,
  netVersion: 0,
  layer: 'map',         // 'map' | 'demand' | 'flow'
  view: '2d',           // '2d' 平面 | '25d' 立体俯视
  hoverLine: null,
  hoverCell: null,
  cells: [],            // 网格地图，每格一个区域类型
  clusters: [],         // 区域簇（办公/商业/公园/医疗/学校/火车站/机场），一簇一个符号
  specialAreas: [],     // 特殊区域：火车站（相邻 2 格，最多 3 座，开局可见）与机场（相邻 4 格，阶段开放）
  airportOpen: false,   // 机场是否已开放（开放前其 4 格隐藏为普通郊区）
  worldSeed: 0
};

/* ============================================================
   网格城市生成
============================================================ */
const GRID = { cols: 40, rows: 26, cw: 30, ch: 30, ox: 0, oy: 0, baseArea: 1040 };

/* 初始化时按窗口宽度选网格边长：每格约 22px，行数补齐到与列数相同，
   让整张地图是正方形（斜着看时不再是细长条），面积不够大时竖向超出舞台、可拖动查看 */
function pickGrid() {
  const r = canvas.getBoundingClientRect();
  const w = Math.max(320, r.width);
  const TARGET = 22;
  const n = Math.max(28, Math.min(100, Math.round(w / TARGET)));
  GRID.cols = n; GRID.rows = n;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* 从一粒种子向外长出一片片区：随机抽 3 个边界候选，优先挑与片区接触面最多的，形状紧凑成团 */
function growBlob(grid, cols, rows, type, size, rnd, centerMax, blockSet) {
  let start = null;
  for (let t = 0; t < 160 && !start; t++) {
    const c = 1 + ((rnd() * (cols - 2)) | 0);
    const r = 1 + ((rnd() * (rows - 2)) | 0);
    if (grid[r * cols + c] !== 'residential') continue;
    if (blockSet && blockSet.has(r * cols + c)) continue;
    if (centerMax) {
      const nx = (c + 0.5 - cols / 2) / (cols / 2);
      const ny = (r + 0.5 - rows / 2) / (rows / 2);
      if (Math.hypot(nx, ny) > centerMax) continue;
    }
    start = [c, r];
  }
  if (!start) return null;

  const inBlob = new Set();
  const frontier = [];
  const inFrontier = new Set();
  const push = (c, r) => {
    const i = r * cols + c;
    if (grid[i] !== 'residential' || inBlob.has(i) || inFrontier.has(i)) return;
    if (blockSet && blockSet.has(i)) return;
    inFrontier.add(i);
    frontier.push(i);
  };
  const take = (c, r) => {
    grid[r * cols + c] = type;
    inBlob.add(r * cols + c);
    push(c + 1, r); push(c - 1, r); push(c, r + 1); push(c, r - 1);
  };

  take(start[0], start[1]);
  let placed = 1;
  while (placed < size && frontier.length) {
    let bi = -1, bs = -1;
    for (let k = 0; k < 3 && frontier.length; k++) {
      const pi = (rnd() * frontier.length) | 0;
      const i = frontier[pi];
      const c = i % cols, r = (i / cols) | 0;
      let n = 0;
      if (c > 0 && inBlob.has(i - 1)) n++;
      if (c < cols - 1 && inBlob.has(i + 1)) n++;
      if (r > 0 && inBlob.has(i - cols)) n++;
      if (r < rows - 1 && inBlob.has(i + cols)) n++;
      const score = n + rnd() * 0.9;
      if (score > bs) { bs = score; bi = pi; }
    }
    const i = frontier.splice(bi, 1)[0];
    inFrontier.delete(i);
    if (grid[i] !== 'residential') continue;
    take(i % cols, (i / cols) | 0);
    placed++;
  }
  // 小簇之间留出一圈隔离带，避免多个商业簇长到一起变成一大片
  if (blockSet) {
    for (const bi of inBlob) {
      const bc = bi % cols, br = (bi / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const cc = bc + dc, rr2 = br + dr;
          if (cc < 0 || rr2 < 0 || cc >= cols || rr2 >= rows) continue;
          const j = rr2 * cols + cc;
          if (!inBlob.has(j)) blockSet.add(j);
        }
      }
    }
  }
  return Array.from(inBlob);
}

/* 生成一团区域；若长出来的团块太小（被周围占满），还原成住宅再试 */
function tryBlob(grid, cols, rows, type, size, rnd, centerMax, blockSet) {
  const minKeep = Math.min(3, size);
  for (let attempt = 0; attempt < 3; attempt++) {
    const got = growBlob(grid, cols, rows, type, size, rnd, centerMax, blockSet);
    if (got && got.length >= minKeep) return got;
    if (got) for (let i = 0; i < got.length; i++) grid[got[i]] = 'residential';
  }
  return null;
}

/* ---------- 特殊区域：火车站（相邻 2 格，最多 3 座）与机场（相邻 4 格，外围郊区） ----------
   火车站开局即存在并显示；机场先在地图外围的郊区里预留一块 2×2 用地（表面仍是普通郊区，
   不显示、不能通过悬停发现），等市区发展到一定规模（已开发市区格达规划城区比例）后再开放。 */
function pickAirportCells(grid, terrain, cols, rows, rnd, blocked) {
  const cands = [];
  for (let r = 1; r <= rows - 3; r++) {
    for (let c = 1; c <= cols - 3; c++) {
      const ids = [r * cols + c, r * cols + c + 1, (r + 1) * cols + c, (r + 1) * cols + c + 1];
      let ok = true, nSub = 0;
      for (const i of ids) {
        if (blocked.has(i) || terrain[i] === 'mountain' || grid[i] === 'water') { ok = false; break; }
        if (grid[i] === 'suburb') nSub++;
      }
      if (!ok) continue;
      const cx = (c + 1 - cols / 2) / (cols / 2), cy = (r + 1 - rows / 2) / (rows / 2);
      const rad = Math.hypot(cx, cy) * 0.45 + Math.max(Math.abs(cx), Math.abs(cy)) * 0.55;
      const edge = Math.min(c, r, cols - 2 - c, rows - 2 - r);
      // 越靠外围（rad 约 0.84、离最外圈留 2~4 格）越像郊区机场；整块都是郊区最佳
      const score = nSub * 8 - Math.abs(rad - 0.84) * 16 - Math.abs(edge - 3) * 0.8 + rnd() * 2.5;
      cands.push({ ids: ids, score: score, nSub: nSub, rad: rad, c: c, r: r });
    }
  }
  if (!cands.length) return null;
  let maxSub = 0;
  for (const q of cands) if (q.nSub > maxSub) maxSub = q.nSub;
  const top = cands.filter(q => q.nSub === maxSub);
  top.sort((a, b) => b.score - a.score);
  const pickN = Math.min(5, top.length);
  const pick = top[Math.floor(rnd() * pickN)];
  // 预留期间表面按普通郊区处理，不提前暴露机场
  for (const i of pick.ids) grid[i] = 'suburb';
  return pick;
}

function pickRailAreas(grid, terrain, cols, rows, rnd, blocked, airportSet) {
  const want = Math.min(CFG.railMax, CFG.railCountMin + (rnd() < 0.55 ? 1 : 0));
  const chosen = [];
  for (let k = 0; k < want; k++) {
    let best = null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (grid[i] !== 'residential' && grid[i] !== 'suburb') continue;
        // 右邻 / 下邻各试一次：占地固定为相邻两格（横放或竖放）
        for (let d = 0; d < 2; d++) {
          const c2 = c + (d === 0 ? 1 : 0), r2 = r + (d === 0 ? 0 : 1);
          if (c2 >= cols || r2 >= rows) continue;
          const j = r2 * cols + c2;
          if (blocked.has(i) || blocked.has(j) || airportSet.has(i) || airportSet.has(j)) continue;
          if (terrain[i] === 'mountain' || terrain[j] === 'mountain') continue;
          if (grid[j] !== 'residential' && grid[j] !== 'suburb') continue;
          const mx = (c + c2 + 1) / 2, my = (r + r2 + 1) / 2;
          const nx = (mx - cols / 2) / (cols / 2), ny = (my - rows / 2) / (rows / 2);
          const rad = Math.hypot(nx, ny) * 0.45 + Math.max(Math.abs(nx), Math.abs(ny)) * 0.55;
          if (rad < 0.18 || rad > 0.72) continue;      // 火车站落在老城边缘到近郊之间
          let minD = 99;
          for (const q of chosen) minD = Math.min(minD, Math.hypot(q.mx - mx, q.my - my));
          if (minD < 6) continue;                      // 彼此拉开距离
          const nRes = (grid[i] === 'residential' ? 1 : 0) + (grid[j] === 'residential' ? 1 : 0);
          const score = nRes * 1.6 + (1 - Math.min(1, Math.abs(rad - 0.38) / 0.26)) * 3.0 +
                        Math.min(minD, 9) * 0.22 + rnd() * 2.4;
          if (!best || score > best.score) best = { i: i, j: j, score: score, mx: mx, my: my, horiz: d === 0, rad: rad };
        }
      }
    }
    if (!best) break;
    chosen.push(best);
    blocked.add(best.i); blocked.add(best.j);
    grid[best.i] = 'rail'; grid[best.j] = 'rail';
  }
  return chosen;
}

/* 生成城市：住宅铺底占大部分面积，办公/公园/医疗是中等片区，
   商业是散在市中心的一小簇（面积小但人流密度高），学校则是一格一所 */
function generateCells(seed) {
  const rnd = mulberry32(seed >>> 0);
  const cols = GRID.cols, rows = GRID.rows;
  const grid = new Array(cols * rows).fill('residential');

  // ---- 郊区：环绕地图最外围，按「圆角方形距离 + 噪声」成带，越靠外越可能是郊区 ----
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const nx = (c + 0.5 - cols / 2) / (cols / 2);
      const ny = (r + 0.5 - rows / 2) / (rows / 2);
      const m = Math.hypot(nx, ny) * 0.45 + Math.max(Math.abs(nx), Math.abs(ny)) * 0.55;
      const edge = Math.min(c, r, cols - 1 - c, rows - 1 - r);
      let p = (m - 0.68) / 0.10;              // 0.68 以内是城区，0.78 以外全是郊区（城区只占中间一块，外围留出大圈郊区）
      if (edge <= 1) p = Math.max(p, 0.42);   // 贴边两圈更容易是郊区
      if (edge === 0) p = Math.max(p, 0.80);  // 最外一圈基本是郊区
      if (rnd() < p) grid[r * cols + c] = 'suburb';
    }
  }
  // 两遍平滑：去掉零星孤点，让城郊边界连成片（图外视作郊区，边缘更连续）
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let nSub = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr2 = r + dr, cc2 = c + dc;
            if (rr2 < 0 || rr2 >= rows || cc2 < 0 || cc2 >= cols) { nSub++; continue; }
            if (grid[rr2 * cols + cc2] === 'suburb') nSub++;
          }
        }
        if (grid[i] === 'suburb' && nSub <= 1) grid[i] = 'residential';
        else if (grid[i] === 'residential' && nSub >= 7) grid[i] = 'suburb';
      }
    }
  }

  // ---- 河流：一条蜿蜒的河贯穿整张地图（横流或纵流），宽 1~2 格 ----
  const vertical = rnd() < 0.5;
  const rlen = vertical ? rows : cols;      // 沿河方向的格数
  const span = vertical ? cols : rows;      // 河横向摆动的范围
  let pos = span * (0.38 + rnd() * 0.24);
  const amp = span * (0.10 + rnd() * 0.07);
  const phase = rnd() * PI2;
  const freq = 1.1 + rnd() * 0.9;
  for (let t = 0; t < rlen; t++) {
    const target = span * 0.5 + Math.sin(t / rlen * Math.PI * freq + phase) * amp;
    pos += (target - pos) * 0.3 + (rnd() - 0.5) * 1.1;
    pos = Math.max(2, Math.min(span - 4, pos));
    const center = Math.round(pos);
    const w = rnd() < 0.28 ? 2 : 1;
    for (let k = 0; k < w; k++) {
      const c = vertical ? center + k : t;
      const r = vertical ? t : center + k;
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      grid[r * cols + c] = 'water';
    }
  }

  const SC = (cols * rows) / GRID.baseArea;   // 相对标准 40×26 地图的面积倍率
  const raw = [];                              // 原始团块：[{type, cells:[idx...]}]，用于区域轮廓与符号

  // 办公区：4~5 片团块（面积比最初略收一点，把更多地盘留给住宅）
  let n = 4 + ((rnd() * 2) | 0);
  let got;
  for (let i = 0; i < n; i++) {
    got = tryBlob(grid, cols, rows, 'office', Math.round((19 + rnd() * 12) * SC), rnd, 0);
    if (got && got.length) raw.push({ type: 'office', cells: got });
  }

  // 公园绿地：4~5 片
  n = 4 + ((rnd() * 2) | 0);
  for (let i = 0; i < n; i++) {
    got = tryBlob(grid, cols, rows, 'park', Math.round((12 + rnd() * 9) * SC), rnd, 0);
    if (got && got.length) raw.push({ type: 'park', cells: got });
  }

  // 医疗区：数片小诊所 / 医院街区，每片仅 4~8 格（不超过一座医院组团），彼此留一圈空隙不连成大片
  const medN = 4 + ((rnd() * 2) | 0);
  const medBlock = new Set();
  for (let i = 0; i < medN; i++) {
    got = tryBlob(grid, cols, rows, 'medical', Math.round((2.2 + rnd() * 2.2) * Math.sqrt(SC)), rnd, 0.38, medBlock);
    if (got && got.length) raw.push({ type: 'medical', cells: got });
  }

  // 商业区：每簇仅 3~7 格，集中在市中心，簇与簇之间互不相连；数量随地图面积次线性增长，避免商业街过密
  n = Math.max(4, Math.round((2.6 + rnd() * 1.2) * Math.sqrt(SC)));
  const commBlock = new Set();
  for (let i = 0; i < n; i++) {
    const size = 3 + ((rnd() * 5) | 0);
    got = tryBlob(grid, cols, rows, 'commercial', size, rnd, 0.55, commBlock);
    if (!got) got = tryBlob(grid, cols, rows, 'commercial', size, rnd, 0, commBlock);
    if (got && got.length) raw.push({ type: 'commercial', cells: got });
  }

  // 学校：一格一所，彼此至少隔一格
  const schoolWant = Math.max(5, Math.round((6 + rnd() * 2.5) * Math.pow(SC, 0.55)));
  let placed = 0, guard = 0;
  while (placed < schoolWant && guard++ < 1200) {
    const c = 1 + ((rnd() * (cols - 2)) | 0);
    const r = 1 + ((rnd() * (rows - 2)) | 0);
    const i = r * cols + c;
    if (grid[i] !== 'residential') continue;
    let ok = true;
    for (let dr = -1; dr <= 1 && ok; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (grid[(r + dr) * cols + c + dc] === 'school') { ok = false; break; }
      }
    }
    if (!ok) continue;
    grid[i] = 'school';
    raw.push({ type: 'school', cells: [i] });
    placed++;
  }

  // ---- 山地：1~2 座，落在靠外围的一侧；独占这些格子，不再与住宅/公园等区域重叠 ----
  const terrain = new Array(cols * rows).fill(null);
  const peaks = 1 + ((rnd() * 2) | 0);
  let madePeaks = 0, peakTries = 0;
  while (madePeaks < peaks && peakTries++ < 80) {
    const ang = rnd() * PI2;
    const rad = 0.56 + rnd() * 0.22;
    const sc = Math.round(cols / 2 + Math.cos(ang) * rad * cols / 2);
    const sr = Math.round(rows / 2 + Math.sin(ang) * rad * rows / 2);
    if (sc < 2 || sr < 2 || sc >= cols - 2 || sr >= rows - 2) continue;
    const R = (2.1 + rnd() * 1.2) * Math.sqrt(SC);
    if (sc < R * 0.8 + 1 || sr < R * 0.8 + 1 || sc > cols - 2 - R * 0.8 || sr > rows - 2 - R * 0.8) continue;
    const p1 = rnd() * PI2, p2 = rnd() * PI2;
    const span = Math.ceil(R * 1.25) + 1;
    const cand = [];
    let blocked = false;
    for (let dr = -span; dr <= span && !blocked; dr++) {
      for (let dc = -span; dc <= span; dc++) {
        const c = sc + dc, r = sr + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const d = Math.hypot(dc, dr);
        const a2 = Math.atan2(dr, dc);
        const edge = R * (0.82 + 0.16 * Math.sin(a2 * 3 + p1) + 0.08 * Math.sin(a2 * 2 + p2));
        if (d > edge) continue;
        const i = r * cols + c;
        const t = grid[i];
        // 山地只占用住宅 / 郊区地块；碰到河流、商业、学校、办公、公园、医疗就换位置，保证地形不与其它区域重叠
        if (t !== 'residential' && t !== 'suburb') { blocked = true; break; }
        cand.push(i);
      }
    }
    if (blocked || !cand.length) continue;
    for (const i of cand) { terrain[i] = 'mountain'; grid[i] = 'mountain'; }
    madePeaks++;
  }

  // ---- 机场预留地（外围郊区 2×2，先隐藏）+ 火车站（相邻 2 格，2~3 座） ----
  const blockedSpec = new Set();
  const airportPick = pickAirportCells(grid, terrain, cols, rows, rnd, blockedSpec);
  const airportSet = new Set(airportPick ? airportPick.ids : []);
  const railPicks = pickRailAreas(grid, terrain, cols, rows, rnd, blockedSpec, airportSet);

  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const type = grid[idx];
      cells.push({
        col: c, row: r,
        x: GRID.ox + c * GRID.cw, y: GRID.oy + r * GRID.ch,
        w: GRID.cw, h: GRID.ch,
        type: type,
        ti: TYPES[type].i,
        terrain: terrain[idx],    // null | 'mountain'（河流直接用 type==='water' 表示）
        cid: -1,                  // 所属区域簇 id（用于轮廓 / 一簇一个符号）
        stations: [],
        area: null,               // 所属特殊区域（火车站 / 已开放机场）；隐藏机场与普通格为 null
        spawnAcc: Math.random()   // 随机初相位，避免同类型格子同一时刻集体出人
      });
    }
  }

  // 特殊区域对象：火车站开局可见；机场 open=false，开放时才写入格子
  const specials = [];
  const usedRailNames = new Set();
  const railNamePool = ['北站', '南站', '东站', '西站', '东客站', '西客站', '中心站'];
  for (let k = 0; k < railPicks.length; k++) {
    const p = railPicks[k];
    const dx = p.mx - cols / 2, dy = p.my - rows / 2;
    let nm = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? '东站' : '西站') : (dy < 0 ? '北站' : '南站');
    if (usedRailNames.has(nm)) nm = railNamePool.find(n => !usedRailNames.has(n)) || ('第' + (k + 1) + '火车站');
    usedRailNames.add(nm);
    const area = { id: 'rail' + (k + 1), kind: 'rail', name: nm, cells: [p.i, p.j], open: true, horiz: p.horiz };
    specials.push(area);
    for (const ci of area.cells) { cells[ci].area = area; cells[ci].cid = -1; }
    raw.push({ type: 'rail', cells: area.cells.slice() });
  }
  if (airportPick) {
    const airportArea = { id: 'airport', kind: 'airport', name: '云港国际机场', cells: airportPick.ids.slice(), open: false };
    specials.push(airportArea);
    // 未开放前 4 格仍是普通郊区，不写 area、不进 raw
  }

  // 先标记每格的规划用途；初始只开发中心一小块，其余留给城市随地铁生长（见 initCityDev）
  for (let i = 0; i < cells.length; i++) cells[i].planType = cells[i].type;
  return { cells: cells, clusters: [], raw: raw, specials: specials };
}

/* 把同一次生成的团块整理成「区域簇」：记录成员格、离质心最近的格作为符号落点 */
function buildClusters(cells, raw) {
  const clusters = [];
  for (let k = 0; k < raw.length; k++) {
    const item = raw[k];
    const list = [];
    let sx = 0, sy = 0;
    for (let i = 0; i < item.cells.length; i++) {
      const c = cells[item.cells[i]];
      if (!c) continue;
      list.push(c);
      sx += c.x + c.w / 2;
      sy += c.y + c.h / 2;
    }
    if (!list.length) continue;
    const mx = sx / list.length, my = sy / list.length;
    let anchor = list[0], bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const d = Math.hypot(c.x + c.w / 2 - mx, c.y + c.h / 2 - my);
      if (d < bd) { bd = d; anchor = c; }
    }
    const id = clusters.length;
    for (let i = 0; i < list.length; i++) list[i].cid = id;
    clusters.push({ id: id, type: item.type, cells: list, anchor: anchor, size: list.length });
  }
  return clusters;
}

/* ============================================================
   城市生长：开局只有中心老城，外围按规划蓝图逐步开发
   ------------------------------------------------------------
   每格保留 planType（规划用途）与 dev（是否已开发）；
   规划中的城区地块初始未开发、显示为郊野（suburb），随着天数与地铁覆盖
   一格格解锁为规划用途，区域簇、建筑缓存、满意度同步刷新。
============================================================ */
function rebuildDynamicClusters() {
  const cells = S.cells || [];
  for (let i = 0; i < cells.length; i++) cells[i].cid = -1;
  const raw = S.planRaw || [];
  const clusters = [];
  for (let k = 0; k < raw.length; k++) {
    const item = raw[k];
    const list = [];
    let sx = 0, sy = 0;
    for (let j = 0; j < item.cells.length; j++) {
      const c = cells[item.cells[j]];
      if (!c || !c.dev) continue;
      if (c.planType !== item.type) continue;
      list.push(c);
      sx += c.x + c.w / 2; sy += c.y + c.h / 2;
    }
    if (!list.length) continue;
    const mx = sx / list.length, my = sy / list.length;
    let anchor = list[0], bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const d = Math.hypot(c.x + c.w / 2 - mx, c.y + c.h / 2 - my);
      if (d < bd) { bd = d; anchor = c; }
    }
    const id = clusters.length;
    for (let i = 0; i < list.length; i++) list[i].cid = id;
    clusters.push({ id: id, type: item.type, cells: list, anchor: anchor, size: list.length });
  }
  S.clusters = clusters;
  return clusters;
}

/* 把一块新纳入老城的片区用最短的连续街区接到已有城区上，避免开局就出现和主城分开的“飞地” */
function connectDevPatch(list) {
  if (!list || !list.length) return 0;
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  const pk = function (c) {
    return c && c.planType !== 'suburb' && c.planType !== 'water' && c.planType !== 'rail' && c.planType !== 'airport' && c.terrain !== 'mountain';
  };
  const prev = new Int32Array(cols * rows).fill(-1);
  const q = [];
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    if (!c) continue;
    const i = c.row * cols + c.col;
    if (prev[i] !== -1) continue;
    prev[i] = i;             // 种子：片区自身，回溯到 prev[i]===i 即止
    q.push(i);
  }
  let target = -1;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let h = 0; h < q.length && target < 0; h++) {
    const i = q[h], r = Math.floor(i / cols), cc = i % cols;
    for (let k = 0; k < 4; k++) {
      const r2 = r + dirs[k][0], c2 = cc + dirs[k][1];
      if (r2 < 0 || c2 < 0 || r2 >= rows || c2 >= cols) continue;
      const j = r2 * cols + c2;
      if (prev[j] !== -1) continue;
      const x = cells[j];
      if (!pk(x)) continue;
      if (x.dev) { prev[j] = i; target = j; break; }   // 碰到已有城区，连通
      prev[j] = i; q.push(j);
    }
  }
  if (target < 0) return -1;     // 被河 / 山 / 郊区完全隔开，接不上老城
  let added = 0, i = target;
  while (prev[i] !== i) {
    const x = cells[i];
    if (!x.dev) { x.dev = true; added++; }
    i = prev[i];
  }
  return added;
}

function initCityDev() {
  const cells = S.cells || [];
  const cols = GRID.cols, rows = GRID.rows;
  let total = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const pt = c.planType || c.type;
    c.planType = pt;
    c.dev = false;
    if (pt === 'rail') { c.dev = true; continue; }        // 火车站是既有枢纽，开局即存在且始终启用
    if (pt === 'suburb' || pt === 'water' || c.terrain === 'mountain') { c.dev = true; continue; }
    total++;
    const nx = (c.col + 0.5 - cols / 2) / (cols / 2);
    const ny = (c.row + 0.5 - rows / 2) / (rows / 2);
    const m = Math.hypot(nx, ny) * 0.45 + Math.max(Math.abs(nx), Math.abs(ny)) * 0.55;
    if (m < 0.36) c.dev = true;          // 开局只开发中心老城一小块
  }
  // 清掉椭圆边缘被河 / 山 / 郊区隔出的零散孤格（< 8 格的小块）；被河分开的大片老城保留
  {
    const isDevCity = function (c) {
      return c.dev && c.planType !== 'suburb' && c.planType !== 'water' && c.planType !== 'rail' && c.planType !== 'airport' && c.terrain !== 'mountain';
    };
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const seen = new Uint8Array(cells.length);
    for (let i = 0; i < cells.length; i++) {
      if (!isDevCity(cells[i]) || seen[i]) continue;
      const q = [i], list = [];
      seen[i] = 1;
      while (q.length) {
        const k = q.pop(); list.push(k);
        const r = Math.floor(k / cols), cc = k % cols;
        for (let d = 0; d < 4; d++) {
          const r2 = r + dirs[d][0], c2 = cc + dirs[d][1];
          if (r2 < 0 || c2 < 0 || r2 >= rows || c2 >= cols) continue;
          const j = r2 * cols + c2;
          if (seen[j] || !isDevCity(cells[j])) continue;
          seen[j] = 1; q.push(j);
        }
      }
      if (list.length < 8) for (const k of list) cells[k].dev = false;
    }
  }

  // 核心区保证办公 / 商业 / 学校 / 医疗 / 公园各至少一处，否则把最近的规划簇提前纳入老城
  const need = ['office', 'commercial', 'school', 'medical', 'park'];
  for (const type of need) {
    let has = false;
    for (let i = 0; i < cells.length; i++) if (cells[i].dev && cells[i].planType === type) { has = true; break; }
    if (has) continue;
    let best = null, bd = Infinity;
    for (const item of (S.planRaw || [])) {
      if (item.type !== type) continue;
      let sx = 0, sy = 0, cnt = 0;
      for (const idx of item.cells) {
        const c = cells[idx];
        if (!c || c.terrain === 'mountain' || c.planType === 'suburb' || c.planType === 'water') continue;
        sx += c.col; sy += c.row; cnt++;
      }
      if (!cnt) continue;
      const d = Math.hypot(sx / cnt - cols / 2, sy / cnt - rows / 2);
      if (d < bd) { bd = d; best = item; }
    }
    if (best) {
      const patch = [];
      for (const idx of best.cells) {
        const c = cells[idx];
        if (c && c.planType !== 'suburb' && c.planType !== 'water' && c.terrain !== 'mountain') {
          c.dev = true;
          patch.push(c);
        }
      }
      // 用连续的街区走廊把这块片区接到老城，保证开局城区是一整片而不是几块分开的
      if (connectDevPatch(patch) < 0) {
        // 完全接不上老城的片区不单独开发（否则会变成孤在郊野的飞地）
        for (const c of patch) c.dev = false;
      }
    }
  }
  let devCity = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.dev) {
      c.type = c.planType;
      if (c.planType !== 'suburb' && c.planType !== 'water' && c.terrain !== 'mountain' && c.planType !== 'rail' && c.planType !== 'airport') devCity++;
    } else {
      c.type = 'suburb';
    }
  }
  S.planCityTotal = Math.max(1, total);
  S.devCount = devCity;
  S.devProgress = devCity / S.planCityTotal;
  rebuildDynamicClusters();
  cityDirty = true;
  MTN25 = null; MTN25Ref = null;
  return devCity;
}

/* 每天的城市扩张额度（格/天）：只跟着地铁建设走 ——
   没有运营线路时几乎不扩张；有地铁后随运营车站 / 线路数量缓慢增长，
   并且受居民满意度影响（满意度低时扩张放缓）。 */
function cityGrowthBudget() {
  const act = S.stations.filter(function (st) { return st.state === 'open' && lineStations.has(st.id); }).length;
  let live = 0;
  for (const l of S.lines) if (lineLive(l)) live++;
  if (!live || !act) return 0.5;                    // 没有地铁：只在老城边缘极慢地自然生长
  const satF = 0.6 + 0.6 * (S.satisfaction / 100);  // 0.6–1.2
  let per = 0.8 + act * 0.5 + live * 0.8;
  per *= satF;
  per *= 1 + Math.min(0.4, Math.max(0, S.day - 1) * 0.01);   // 随天数轻微加快，但有上限
  return Math.min(18, per);
}

/* 开发一小批新街区：只在现有城区的边缘外侧逐格扩展（邻近扩张）——
   新地块必须和已开发城区上下左右相邻（不再在地铁覆盖圈里随机点出与主城分开的飞地）；
   地铁覆盖圈 / 车站距离只决定边缘各处向外长的先后：靠近地铁的一侧优先，外围边缘缓慢跟进。
   每个 tick 只从当时的已开发边缘长一层，额度按天累计、逐格释放。 */
function growCityTick() {
  const cells = S.cells || [], cols = GRID.cols, rows = GRID.rows;
  if (!cells.length) return 0;
  const isCityPlan = function (c) {
    return c && c.planType !== 'suburb' && c.planType !== 'water' && c.planType !== 'rail' && c.planType !== 'airport' && c.terrain !== 'mountain';
  };
  if (bankOfCell.length !== cells.length) rebuildBanks();
  const act = [];
  for (const st of S.stations) if (st.state === 'open' && lineStations.has(st.id)) { st._growBank = stationBank(st); act.push(st); }
  const R = coverageRadius();
  // 把每日额度分摊到 8 个 tick（每 3 小时一次），不足一格的额度累积到下次
  S._growAcc = (S._growAcc || 0) + cityGrowthBudget() / 8;
  let budget = Math.floor(S._growAcc);
  if (budget <= 0) return 0;
  S._growAcc -= budget;

  const cand = [], weights = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const idx = r * cols + c;
      const cell = cells[idx];
      if (cell.dev || !isCityPlan(cell)) continue;
      // 只认上下左右的已开发城区邻居（贴边生长）；斜角只参与权重，不能单靠斜角向外“飞”
      let orth = 0, diag = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nb = cells[(r + dr) * cols + c + dc];
          if (!nb || !nb.dev || !isCityPlan(nb)) continue;
          if (!dr || !dc) orth++; else diag++;
        }
      }
      if (!orth) continue;
      // 已有城区邻居越多越先填实（补凹角、边缘更整齐，避免长成细长尖刺）
      let w = 1 + (orth - 1) * 0.75 + diag * 0.22;
      if (act.length) {
        const cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2;
        let dmin = Infinity;
        for (let k = 0; k < act.length; k++) {
          if (act[k]._growBank !== bankOfCell[idx]) continue;   // 河对岸的覆盖圈不算数
          const d = Math.hypot(act[k].x - cx, act[k].y - cy);
          if (d < dmin) dmin = d;
        }
        // 地铁覆盖圈附近优先外扩，远离地铁的城区边缘也允许缓慢跟进
        if (dmin <= R) w *= 2.4 + 1.8 * (1 - dmin / R);
        else if (dmin <= R * 1.6) w *= 1.35;
        else w *= 0.55;
      }
      cand.push(idx); weights.push(w);
    }
  }
  if (!cand.length) return 0;
  let unlocked = 0;
  for (let b = 0; b < budget; b++) {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i];
    if (sum <= 0) break;
    let r = Math.random() * sum, pick = -1;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) { pick = i; break; }
    }
    if (pick < 0) pick = weights.length - 1;
    const cell = cells[cand[pick]];
    weights[pick] = 0;
    cell.dev = true;
    cell.type = cell.planType;
    unlocked++;
  }
  if (unlocked) {
    S.devCount += unlocked;
    S.devProgress = S.devCount / S.planCityTotal;
    S._growAdded = (S._growAdded || 0) + unlocked;
    rebuildDynamicClusters();
    cityDirty = true;
    updateSatisfaction();
    renderLineList();
    if (typeof updateLegend === 'function') updateLegend();   // 刷新机场开放进度
  }
  return unlocked;
}

function cellAt(p) {
  const c = Math.floor((p.x - GRID.ox) / GRID.cw), r = Math.floor((p.y - GRID.oy) / GRID.ch);
  if (c < 0 || r < 0 || c >= GRID.cols || r >= GRID.rows) return null;
  return S.cells[r * GRID.cols + c] || null;
}

/* ============================================================
   造价与地价：随城市发展与地块位置上涨，天数通胀有上限（成本指数最高 2.0）
============================================================ */
function cityCostIndex() {
  const prog = Math.max(0, Math.min(1, S.devProgress == null ? 0.25 : S.devProgress));
  const dayUp = Math.min(1.0, 0.035 * Math.max(0, S.day - 1));   // 随天数的通胀：最多 +1.0（约第 30 天封顶）
  return Math.min(2.0, 1 + dayUp + 0.46 * prog);                 // 开局约 1.1 → 后期封顶 2.0
}
/* 地块地价（0.1–1.4）：区域类型底价 × 越靠市中心越贵 × 地铁覆盖带来的溢价 */
function cellLandValue(cell) {
  if (!cell) return 0.5;
  const cx = (cell.col + 0.5 - GRID.cols / 2) / (GRID.cols / 2);
  const cy = (cell.row + 0.5 - GRID.rows / 2) / (GRID.rows / 2);
  const cc = Math.min(1, Math.hypot(cx, cy));
  const base = { commercial: 1.0, office: 0.92, medical: 0.68, school: 0.55, residential: 0.55, park: 0.38, suburb: 0.22, rail: 0.78, airport: 0.42, water: 0.10, mountain: 0.15 }[cell.type];
  const b = base == null ? 0.5 : base;
  let access = 0;
  const ci = cell.row * GRID.cols + cell.col;
  if (coverMap && coverMap[ci]) access = 0.20;                // 已通地铁：地价上涨
  else if (influenceMap && influenceMap[ci]) access = 0.06;   // 仅影响范围：能步行到地铁站，地价小幅上涨
  if (cell.dev === false) access = Math.min(access, 0.06);
  const central = 1.26 - 0.52 * cc;
  return Math.max(0.08, b * central * (1 + access));
}
/* 当前在这一格建站的造价 */
function stationCostAt(cell) {
  const lv = cell ? cellLandValue(cell) : 0.55;
  return Math.round(CFG.stationCost * cityCostIndex() * (0.70 + 0.62 * lv) / 10) * 10;
}
/* 每日运营与维护支出：随网络规模、车龄与城市成本指数上涨 */
function operatingCostPerDay() {
  const idx = cityCostIndex();
  let op = 90 * idx;                                         // 基础管理
  for (const st of S.stations) {
    if (st.state === 'building') continue;                   // 施工中的车站还不计运营费
    op += (st.spent || CFG.stationCost) * 0.010 + 30 * idx + (st.capLv || 0) * 45 * idx;
  }
  for (const line of S.lines) {
    if (!lineLive(line)) continue;
    op += lineLength(line) * 0.60 * idx;
    op += line.trains.length * 75 * idx;
    op += (line.trackLv || 0) * 45 * idx + (line.noiseLv || 0) * 55 * idx;
    op += (line.carLv || 0) * lineCarCount(line) * 4 * idx;  // 车厢日常维保：随本线车厢数增加
  }
  return Math.round(op);
}

/* ============================================================
   运营统计：过去 24 小时滚动小时桶（游戏内每小时一个槽位，按需惰性清零）
   ------------------------------------------------------------
   每项计数按「事件发生」埋点，读的时候只取最近 24 个整点（含当前小时）：
   - in   进站：起始乘客进站候车（一次出行计 1）
   - out  出站：到达目的地下车，即完成一次行程
   - xfer 换乘：中转站下车再候车，一次换乘事件（上下两条线路各记 1 次衔接）
   - ride 乘车：每乘一段计 1（换乘多段会重复计，属「分段人次」）
   全局 GLOBAL_STAT 存全市趋势；站点 / 线路都在各自对象上挂 _st 桶。
============================================================ */
const STAT_HOURS = 24;
const STAT_KEYS = ['in', 'out', 'xfer', 'ride'];
function statHourNow() { return Math.floor(((S.day - 1) * 1440 + S.time) / 60); }
function statSlotOf(h) { return ((h % STAT_HOURS) + STAT_HOURS) % STAT_HOURS; }
function newStatBuckets() {
  const o = {};
  for (let k = 0; k < STAT_KEYS.length; k++) o[STAT_KEYS[k]] = new Float64Array(STAT_HOURS);
  o.h = new Int32Array(STAT_HOURS); o.h.fill(-1e9);
  return o;
}
const GLOBAL_STAT = newStatBuckets();
function statReset() {
  for (let k = 0; k < STAT_KEYS.length; k++) GLOBAL_STAT[STAT_KEYS[k]].fill(0);
  GLOBAL_STAT.h.fill(-1e9);
}
function statBump(b, key, n) {
  if (!b) return;
  const h = statHourNow(), i = statSlotOf(h);
  if (b.h[i] !== h) {
    b.h[i] = h;
    for (let k = 0; k < STAT_KEYS.length; k++) b[STAT_KEYS[k]][i] = 0;
  }
  b[key][i] += (n == null ? 1 : n);
}
function statAddGlobal(key, n) { statBump(GLOBAL_STAT, key, n); }
function statAddObj(obj, key, n) {
  if (!obj) return;
  if (!obj._st) obj._st = newStatBuckets();
  statBump(obj._st, key, n);
}
/* 聚合最近 24 小时（含当前小时） */
function statRoll(b) {
  const r = { in: 0, out: 0, xfer: 0, ride: 0 };
  if (!b) return r;
  const h = statHourNow();
  for (let k = 0; k < STAT_HOURS; k++) {
    const i = statSlotOf(h - k), t = b.h[i];
    if (t < h - (STAT_HOURS - 1) || t > h) continue;
    for (let j = 0; j < STAT_KEYS.length; j++) r[STAT_KEYS[j]] += b[STAT_KEYS[j]][i];
  }
  return r;
}
/* 24 个小时桶序列（索引 0 = 24 小时前，索引 23 = 当前小时） */
function statSeries(b, key) {
  const out = new Array(STAT_HOURS).fill(0), h = statHourNow();
  if (b) {
    for (let k = STAT_HOURS - 1; k >= 0; k--) {
      const hh = h - k, i = statSlotOf(hh);
      if (b.h[i] === hh) out[STAT_HOURS - 1 - k] = b[key][i];
    }
  }
  return out;
}
function statRangeText() {
  const h = statHourNow();
  const from = Math.max(0, h - (STAT_HOURS - 1));
  const fmt = hh => '第 ' + (Math.floor(hh / 24) + 1) + ' 天 ' + pad2(((hh % 24) + 24) % 24) + ':00';
  return '过去 24 小时（含当前小时）· ' + fmt(from) + ' ~ ' + fmt(h) +
         (h < STAT_HOURS - 1 ? '（开局不足 24 小时）' : '') + ' · 按游戏内时间滚动统计';
}


/* ============================================================
   居民满意度
   ------------------------------------------------------------
   每格满意度（0–100）= 基础分 + 覆盖便利 - 拥挤 - 线路噪音干扰 - 换乘不便 + 枢纽加分
   覆盖便利：在已通车车站覆盖圈内最高（越近越高）；仅影响范围（能到站但地铁非最优）居中；只有未接线的站或完全没站很低
   拥挤：最近车站的候车人数
   噪音：只有噪声敏感设施会受影响——学校所在格或紧邻 8 格有轨道经过、医院所在格下方有轨道穿过；
         普通住宅 / 商业 / 办公等不再因线路路过扣分，玩家可以改线绕开学校与医院
   全市满意度 = 分格按人口密度加权平均，影响客流意愿与每日补贴 / 罚金
============================================================ */
let satMap = [], satInfo = [];
// 轨道噪音只影响学校 / 医院：其余类型的噪音扣分均为 0
const SAT_NOISE = { school: 28, medical: 18 };
const SAT_POP = { suburb: 0, park: 0.4, water: 0, mountain: 0, rail: 0, airport: 0, commercial: 1.3, office: 1.2, school: 1.1, medical: 1.1, residential: 1.0 };

function satColor(v) {
  const stops = [[228, 87, 46], [240, 176, 39], [79, 179, 107]];
  let a, b, t;
  if (v <= 50) { a = stops[0]; b = stops[1]; t = Math.max(0, Math.min(1, v / 50)); }
  else { a = stops[1]; b = stops[2]; t = Math.max(0, Math.min(1, (v - 50) / 45)); }
  return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
}

/* 一条线路经过的格子下标集合（沿折线每 4px 采样，去重） */
function trackCellsOfLine(line) {
  const set = new Set();
  if (!line || line.stations.length < 2) return set;
  const cols = GRID.cols;
  const ec = edgeCountOf(line);
  for (let i = 0; i < ec; i++) {
    const pts = lineEdgePts(line, i);
    if (!pts) continue;
    for (let s = 1; s < pts.length; s++) {
      const a = pts[s - 1], b = pts[s];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(d / 4));
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const cell = cellAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        if (cell) set.add(cell.row * cols + cell.col);
      }
    }
  }
  return set;
}

/* 学校周边 8 格（含斜邻） */
const NOISE_ADJ = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/* 噪声敏感判定（满意度扣分与意见箱共用同一套规则）：
   - 学校：轨道从学校所在格，或学校周围 8 格中的任意一格经过 → 课堂受扰
   - 医院：轨道从医疗街区所在格下方穿过（同格）→ 震动 / 噪音干扰
   普通住宅 / 商业 / 办公等不再因线路路过就产生噪音不满，玩家可以改线绕开学校、医院。 */
function noiseAffectedCells(line) {
  const schools = new Set(), medicals = new Set();
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  for (const ci of trackCellsOfLine(line)) {
    const cell = cells[ci];
    if (!cell) continue;
    if (cell.type === 'medical') medicals.add(ci);
    if (cell.type === 'school') schools.add(ci);
    for (let d = 0; d < NOISE_ADJ.length; d++) {
      const nr = cell.row + NOISE_ADJ[d][0], nc = cell.col + NOISE_ADJ[d][1];
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
      const ni = nr * cols + nc;
      const nb = cells[ni];
      if (nb && nb.type === 'school') schools.add(ni);
    }
  }
  return { schools, medicals };
}

/* 每条运营线路对敏感设施的噪音值：按该线降噪等级缩放，多条线路取最大值 */
function computeNoiseMap(liveLines) {
  const noise = new Float32Array(S.cells.length);
  for (const line of liveLines) {
    if (!line || line.stations.length < 2) continue;
    const nf = lineNoiseMul(line);
    const aff = noiseAffectedCells(line);
    if (aff.schools.size) {
      const f = SAT_NOISE.school * nf;
      for (const ci of aff.schools) if (f > noise[ci]) noise[ci] = f;
    }
    if (aff.medicals.size) {
      const f = SAT_NOISE.medical * nf;
      for (const ci of aff.medicals) if (f > noise[ci]) noise[ci] = f;
    }
  }
  return noise;
}

function updateSatisfaction() {
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  const n = cells.length;
  satMap = new Array(n).fill(50);
  satInfo = new Array(n).fill(null);
  if (!n) { S.satisfaction = 55; return; }

  // 线路噪音：只计算学校（本体 / 紧邻格）与医院（下方穿过）；降噪改造会按倍率降低干扰
  const liveLines = S.lines.filter(lineLive);
  const noise = computeNoiseMap(liveLines);

  // 车厢拥挤：各线路平均满载率（每 2.5 秒随满意度一起刷新）；加开列车 / 扩建股道会降低满载率
  const stationRide = new Map();
  for (const line of liveLines) {
    const trs = line.trains;
    if (!trs.length) { line.loadNow = 0; continue; }
    const cap = Math.max(1, lineTrainCap(line));
    let sum = 0;
    for (const tr of trs) sum += Math.min(1.15, tr.passengers.length / cap);
    const load = sum / trs.length;
    line.loadNow = load;
    const pen = Math.min(14, Math.max(0, (load - 0.62) / 0.38) * 14);
    if (pen <= 0) continue;
    for (const sid of line.stations) {
      const old = stationRide.get(sid) || 0;
      if (pen > old) stationRide.set(sid, pen);
    }
  }

  const R = coverageRadius();
  let sum = 0, wsum = 0;
  const lineCount = liveLines.length;
  const hNow = S.time / 60;
  const peak = (hNow >= 7 && hNow < 9.5) || (hNow >= 17 && hNow < 19.5);   // 早晚高峰：拥挤惩罚加重
  const fareMod = fareInfo().sat;
  for (let i = 0; i < n; i++) {
    const cell = cells[i];
    if (cell.type === 'water' || cell.terrain === 'mountain') { satMap[i] = 50; continue; }
    const cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2;
    const st = coverMap[i] || null;             // 覆盖圈内最近的已运营车站
    let nearInactive = false;
    if (!st) {
      const bank = bankOfCell[i];
      for (let k = 0; k < S.stations.length; k++) {
        const s = S.stations[k];
        if (s.state === 'building') continue;   // 还在施工的车站不提供服务
        if (stationBank(s) !== bank) continue;  // 对岸的车站不算“附近有站”：过不了河
        if (dist(s, { x: cx, y: cy }) <= R) { nearInactive = true; break; }
      }
    }
    const infSt = (!st && !nearInactive) ? (influenceMap[i] || null) : null;
    let cov, crowd = 0, ride = 0, lines = 0, hub = 0, transfer = 0;
    if (st) {
      const d = Math.hypot(st.x - cx, st.y - cy);
      cov = 88 - 16 * Math.min(1, d / R);       // 72–88
      // 站台拥挤：按「候车人数 / 站台容量」计算；超容量后惩罚急剧加重，扩建车站可缓解
      const cap = stationCap(st);
      const ratio = st.queue.length / Math.max(1, cap);
      const c0 = peak ? 28 : 18, c1 = peak ? 24 : 16;
      crowd = Math.min(peak ? 46 : 38, ratio <= 1 ? ratio * c0 : c0 + (ratio - 1) * c1);
      ride = stationRide.get(st.id) || 0;
      lines = stationLineCount.get(st.id) || 0;
      if (lines >= 2) hub = 6;
      else if (lineCount >= 2) transfer = Math.min(10, 4 * (lineCount - 1));
    } else if (nearInactive) {
      cov = 52;                                  // 有站但未接线路
    } else if (infSt) {
      cov = 44;                                  // 仅影响范围：能步行到地铁站，但地铁不是最优出行方式
    } else {
      cov = 36;                                  // 覆盖范围外
    }
    const nz = noise[i] || 0;
    let sat = 50 + (cov - 42) - crowd - ride + hub - transfer - nz + fareMod;
    sat = Math.max(5, Math.min(99, sat));
    satMap[i] = sat;
    satInfo[i] = { sat: sat, cov: Math.round(cov), crowd: Math.round(crowd), ride: Math.round(ride), noise: Math.round(nz * 10) / 10, lines: lines, covered: st ? 1 : 0, inactive: nearInactive ? 1 : 0, influence: infSt ? 1 : 0, dev: cell.dev !== false };
    // 未开发的规划地块不计入全市满意度（还没人因地铁通勤）；郊野权重很低
    if (cell.dev === false) continue;
    const w = SAT_POP[cell.type] == null ? 0.8 : SAT_POP[cell.type];
    if (w > 0) { sum += sat * w; wsum += w; }
  }
  S.satisfaction = wsum > 0 ? Math.round(sum / wsum) : 55;
}

/* 满意度对客流意愿的影响：满意度越高，愿意坐地铁的人越多 */
function satDemandFactor() {
  return 0.55 + 0.75 * (S.satisfaction / 100);
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { sc: 1, ox: 0, oy: 0 };
let dpr = 1;

/* ============================================================
   小工具
============================================================ */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function pointSegDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function stationById(id) {
  for (let i = 0; i < S.stations.length; i++) if (S.stations[i].id === id) return S.stations[i];
  return null;
}
/* 路网索引：线路一变就整体重建，平时零开销 */
const routeCache = new Map();       // "起点>终点" -> 寻路结果
const pool = [];                    // 乘客对象池
let lineStations = new Set();       // 已被线路覆盖的车站 id
const stationLineCount = new Map(); // 车站 id -> 经过它的线路数
const _qcnt = new Array(TYPE_COUNT).fill(0);   // 画候车环时的临时计数（按目的地类型）
let coverMap = [];                  // 格子下标 -> 覆盖它（且在运营线路上）的最近车站；未覆盖为 null
let influenceMap = [];              // 格子下标 -> 仅处于影响范围（覆盖圈外、同岸、影响半径内）的最近车站；其余为 null
let bankOfCell = [];                // 格子下标 -> 所属陆地块（河岸）编号；河流格为 -1

/* 车站覆盖半径（像素）：按格子数折算，网格变化后依然一致 */
function coverageRadius() {
  return CFG.coverageCells * (GRID.cw + GRID.ch) / 2;
}
/* 影响范围半径（像素）：比覆盖圈更大，不在地图上绘制 */
function influenceRadius() {
  return CFG.influenceCells * (GRID.cw + GRID.ch) / 2;
}

/* ---------- 枢纽接驳：火车站 / 机场占地内不能建站，须建在旁边（相邻格最佳） ----------
   接驳系数：车站与枢纽任意一格相邻（含斜邻，切比雪夫距离 1）为 1；
   每远 1 格按 1 / (1 + hubFlowDecay × (d-1)) 递减，最低 hubFlowFloor——
   即使仍在覆盖圈内，车站离枢纽越远，枢纽接入的客流也越少 */
function hubDistance(area, cell) {
  if (!area || !cell) return 99;
  let best = 99;
  const cells = S.cells || [];
  for (let k = 0; k < area.cells.length; k++) {
    const ac = cells[area.cells[k]];
    if (!ac) continue;
    const d = Math.max(Math.abs(ac.col - cell.col), Math.abs(ac.row - cell.row));
    if (d < best) best = d;
  }
  return best;
}
function hubFlowFactor(area, st) {
  if (!area || !st) return 0;
  const cell = (st.cell && st.cell.row != null) ? st.cell : cellAt(st);
  if (!cell) return 0;
  const d = hubDistance(area, cell);
  if (d <= 1) return 1;
  return Math.max(CFG.hubFlowFloor, 1 / (1 + CFG.hubFlowDecay * (d - 1)));
}
/* 悬停用：这一格建站后离最近已开放枢纽的距离与接驳系数（覆盖圈内才有意义） */
function hubConnectInfo(cell) {
  if (!cell || cell.area) return null;
  let best = null;
  for (const ar of (S.specialAreas || [])) {
    if (!ar.open) continue;
    const d = hubDistance(ar, cell);
    const factor = d <= 1 ? 1 : Math.max(CFG.hubFlowFloor, 1 / (1 + CFG.hubFlowDecay * (d - 1)));
    if (!best || d < best.d || (d === best.d && factor > best.factor)) best = { area: ar, d: d, factor: factor };
  }
  if (!best || best.d > CFG.coverageCells) return null;
  return best;
}

/* 给每个陆地格标出所属「河岸 / 陆地块」，河流不可通行。
   河流贯穿整张地图，会把地图分为两岸：车站只能服务与自己同一岸的格子，
   覆盖圈在河边被截断，不会跨河覆盖对岸。
   判定时先把河道向外膨胀一格作为屏障，封住蜿蜒河道在斜向错位处留下的 1 格小缝，
   再把被屏障覆盖的岸边陆地格按距离归属到两岸，保证河岸编号连续、每个陆地格都有归属。 */
function rebuildBanks() {
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows, n = cells.length;
  bankOfCell = new Int16Array(n).fill(-1);
  if (!n) return 0;
  const isWater = function (i) { return !cells[i] || cells[i].type === 'water'; };
  const barrier = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!cells[i] || cells[i].type !== 'water') continue;
    const r = (i / cols) | 0, c = i - r * cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        barrier[nr * cols + nc] = 1;
      }
    }
  }
  const queue = new Int32Array(n);
  let id = 0;
  // 1) 屏障之外的陆地先分块（被河道隔开的各岸得到不同编号）
  for (let i = 0; i < n; i++) {
    if (barrier[i] || bankOfCell[i] !== -1 || isWater(i)) continue;
    let head = 0, tail = 0;
    queue[tail++] = i;
    bankOfCell[i] = id;
    while (head < tail) {
      const cur = queue[head++], r = (cur / cols) | 0, c = cur - r * cols;
      if (c > 0) { const j = cur - 1; if (!barrier[j] && bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = id; queue[tail++] = j; } }
      if (c < cols - 1) { const j = cur + 1; if (!barrier[j] && bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = id; queue[tail++] = j; } }
      if (r > 0) { const j = cur - cols; if (!barrier[j] && bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = id; queue[tail++] = j; } }
      if (r < rows - 1) { const j = cur + cols; if (!barrier[j] && bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = id; queue[tail++] = j; } }
    }
    id++;
  }
  // 2) 屏障内的岸边陆地格（不含水域）就近并入已分块的河岸
  let head = 0, tail = 0;
  for (let i = 0; i < n; i++) if (bankOfCell[i] >= 0) queue[tail++] = i;
  while (head < tail) {
    const cur = queue[head++], r = (cur / cols) | 0, c = cur - r * cols;
    const b = bankOfCell[cur];
    if (c > 0) { const j = cur - 1; if (bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = b; queue[tail++] = j; } }
    if (c < cols - 1) { const j = cur + 1; if (bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = b; queue[tail++] = j; } }
    if (r > 0) { const j = cur - cols; if (bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = b; queue[tail++] = j; } }
    if (r < rows - 1) { const j = cur + cols; if (bankOfCell[j] === -1 && !isWater(j)) { bankOfCell[j] = b; queue[tail++] = j; } }
  }
  for (let i = 0; i < n; i++) if (isWater(i)) bankOfCell[i] = -1;
  return id;
}

/* 车站所在格对应的陆地块 / 河岸编号（找不到返回 -1） */
function stationBank(st) {
  if (!st) return -1;
  const cell = (st.cell && st.cell.row != null) ? st.cell : cellAt(st);
  if (!cell) return -1;
  const b = bankOfCell[cell.row * GRID.cols + cell.col];
  return b == null ? -1 : b;
}

/* 重建覆盖索引：
   · coverMap：覆盖圈内（半径 5 格）最近的、同一河岸且已接入线路的车站
   · influenceMap：覆盖圈外、但在更大的「影响范围」（9 格）内、同一河岸最近的这类车站
   覆盖区内居民都会选地铁；仅影响范围内的格子表示「能步行到站但地铁不是最优」，
   只有部分居民（influenceShare）会选地铁，影响范围不在地图上绘制；
   河流阻断步行，对岸的格子就算在半径内也不会被这一侧的车站覆盖 / 影响 */
function rebuildCoverage() {
  const cells = S.cells;
  rebuildBanks();
  coverMap = new Array(cells.length).fill(null);
  influenceMap = new Array(cells.length).fill(null);
  const act = [];
  for (let i = 0; i < S.stations.length; i++) {
    const st = S.stations[i];
    if (lineStations.has(st.id)) { st._bank = stationBank(st); act.push(st); }
  }
  if (!act.length) return;
  const R = coverageRadius();
  const R2 = R * R;
  const RI = influenceRadius();
  const RI2 = RI * RI;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const bank = bankOfCell[i];
    if (!c || bank < 0) continue;               // 河流格不产生覆盖
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let best = null, bd = RI2;
    for (let k = 0; k < act.length; k++) {
      const st = act[k];
      if (st._bank !== bank) continue;          // 覆盖圈 / 影响范围都不跨河：只服务同一岸
      const dx = st.x - cx, dy = st.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bd) { bd = d2; best = st; }
    }
    if (!best) continue;
    if (bd <= R2) coverMap[i] = best;           // 覆盖范围内：地铁优先
    else influenceMap[i] = best;                // 仅影响范围：能到站但地铁不是最优，部分居民选地铁
  }
}

function bumpNetwork() {
  S.netVersion++;
  routeCache.clear();
  lineStations = new Set();
  stationLineCount.clear();
  for (const l of S.lines) {
    if (l.build) continue;                     // 新建线路施工中：还没接入线网
    for (const sid of l.stations) {
      const st = stationById(sid);
      if (!st || st.state !== 'open') continue;   // 车站还没建成：不提供服务、不算覆盖
      lineStations.add(sid);
      stationLineCount.set(sid, (stationLineCount.get(sid) || 0) + 1);
    }
  }
  rebuildCoverage();
  updateSatisfaction();
}

function lineById(id) {
  for (let i = 0; i < S.lines.length; i++) if (S.lines[i].id === id) return S.lines[i];
  return null;
}

/* 线路是否已在运营：新建施工已完成，且沿途车站都已建成启用 */
function lineLive(line) {
  if (!line || line.build) return false;
  const ids = line.stations;
  for (let i = 0; i < ids.length; i++) {
    const st = stationById(ids[i]);
    if (!st || st.state !== 'open') return false;
  }
  return true;
}

function totalAgents() {
  let n = S.passengers.length;
  for (let i = 0; i < S.stations.length; i++) n += S.stations[i].queue.length;
  for (let i = 0; i < S.lines.length; i++) {
    const trs = S.lines[i].trains;
    for (let j = 0; j < trs.length; j++) n += trs[j].passengers.length;
  }
  return n;
}

/* 换一张地图：重新生成网格并重置整局 */
function initWorld(seed) {
  const built = generateCells(seed);
  S.cells = built.cells;
  S.planRaw = built.raw;
  S.specialAreas = built.specials || [];
  S.airportOpen = false;
  S.clusters = [];
  initCityDev();                 // 只点亮中心老城，外围为郊野与规划蓝图
  S.worldSeed = seed >>> 0;
  S.day = 1; S.time = 360; S.money = CFG.startMoney;
  S.stations = []; S.lines = []; S.passengers = [];
  S._growClock = 0; S._growAcc = 0; S._growAdded = 0;
  S.drawing = null; S.hoverStation = null; S.hoverLine = null; S.hoverCell = null; S.hoverSeg = null;
  S.hoverLineId = null; S.hoverUpgrade = null;
  closeEndMenu();
  S.dayRiders = 0; S.dayRevenue = 0; S.dayUnserved = 0; S.dayExpense = 0;
  S.totalRiders = 0; S.totalUnserved = 0;
  S.fareLevel = 1; S.yestUnserved = 0;
  S.goalIndex = 0; S.feedbackCount = 0;
  S.fbTrack = {}; S.fbActive = {}; S.fbMute = {}; S.fbLastNewAt = -1e9;
  S.trust = TRUST.start; S.debtDays = 0; S.gameOver = false;
  const _go = document.getElementById('goModal'); if (_go) _go.hidden = true;
  closeUpMenu();
  const _ib = document.getElementById('inboxCard'); if (_ib) _ib.hidden = true;
  const _sm = document.getElementById('statsModal'); if (_sm) _sm.hidden = true;
  statReset();
  S._goalCache = '';
  S._satT = 0;
  S.netVersion = 0;
  pool.length = 0;
  routeCache.clear();
  MTN25 = null; MTN25Ref = null;
  cityDirty = true;
  document.getElementById('finishBtn').hidden = true;
  bumpNetwork();
  renderLineList();
  renderFareBtn();
  updateUI();
  if (typeof updateLegend === 'function') updateLegend();
  refreshInbox(true);
  if (typeof initCitizenFeed === 'function') initCitizenFeed();
}

function airportAreaRef() {
  const arr = S.specialAreas || [];
  for (let i = 0; i < arr.length; i++) if (arr[i].kind === 'airport') return arr[i];
  return null;
}
/* 机场开放所需的市区格数：已开发市区格达到规划城区的 airportOpenCityShare（偏后期解锁） */
function airportCityNeed() {
  const total = Math.max(1, S.planCityTotal || 0);
  return Math.max(1, Math.ceil(total * CFG.airportOpenCityShare));
}
/* 机场开放进度：市区单元格数量达到门槛即开放（不再看天数与累计载客） */
function airportUnlockInfo() {
  const dev = S.devCount || 0;
  const total = Math.max(1, S.planCityTotal || 0);
  const need = airportCityNeed();
  const cityOk = dev >= need;
  return {
    open: !!S.airportOpen, ready: !S.airportOpen && cityOk,
    cityOk: cityOk, devCount: dev, needCity: need, planCity: total,
    share: CFG.airportOpenCityShare, pct: Math.min(100, Math.round(dev / need * 100))
  };
}
/* 开放机场：把预留在外围郊区的 4 格正式变为机场区域（占地 2×2），加入区域簇并开始产生 / 吸引客流 */
function unlockAirport(silent) {
  if (S.airportOpen) return false;
  const area = airportAreaRef();
  if (!area || !area.cells || area.cells.length !== 4) return false;
  const cells = S.cells;
  S.airportOpen = true;
  area.open = true;
  for (let k = 0; k < area.cells.length; k++) {
    const c = cells[area.cells[k]];
    if (!c) continue;
    c.type = 'airport';
    c.planType = 'airport';
    c.ti = TYPES.airport.i;
    c.terrain = null;
    c.dev = true;
    c.area = area;
  }
  // 加入规划簇清单（重新生成区域簇后，机场会像其它片区一样获得轮廓与飞机符号）
  let hasRaw = false;
  for (const it of (S.planRaw || [])) if (it && it.type === 'airport') { hasRaw = true; break; }
  if (!hasRaw) (S.planRaw || (S.planRaw = [])).push({ type: 'airport', cells: area.cells.slice() });
  if (typeof rebuildDynamicClusters === 'function') rebuildDynamicClusters();
  cityDirty = true;
  MTN25 = null; MTN25Ref = null;
  updateSatisfaction();
  if (typeof updateLegend === 'function') updateLegend();
  if (!silent) toast('✈️ ' + area.name + '已开放！市区已成片，机场出现在地图外围，可在相邻格建站 / 画线接入');
  return true;
}
function checkAirportOpen(silent) {
  const info = airportUnlockInfo();
  if (!info.ready) return false;
  return unlockAirport(silent);
}

let toastTimer = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ============================================================
   画布尺寸
============================================================ */
function resize(first) {
  const r = canvas.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  W = Math.round(r.width);
  H = Math.round(r.height);
  view.sc = 1; view.ox = 0; view.oy = 0;
  relayout();
}
window.addEventListener('resize', function () { closeEndMenu(); resize(false); });

/* 计算逻辑网格：正方形格子；地图宽度铺满舞台、竖向居中（高度超出舞台部分在 2D 下拖动查看）
   2.5D 的远景透视只在绘制/拾取时通过 computeP25() 投影，不改动模拟坐标 */
function layoutGrid() {
  const cs = W / GRID.cols;
  GRID.cw = cs; GRID.ch = cs;
  GRID.ox = 0;
  GRID.oy = Math.round((H - GRID.rows * cs) / 2);
  computeP25();
}

/* 地图在世界坐标里的矩形范围（正方形地图可能比舞台高） */
function mapRect() {
  return {
    x0: GRID.ox, y0: GRID.oy,
    x1: GRID.ox + GRID.cols * GRID.cw,
    y1: GRID.oy + GRID.rows * GRID.ch
  };
}

/* 重新排布网格：格子重算位置，车站与步行者按「在格子里的相对位置」映射到新坐标
   （2D 与 2.5D 的世界坐标完全一致，切换视角不改变任何模拟位置） */
function relayout() {
  const oCw = GRID.cw, oCh = GRID.ch, oOx = GRID.ox || 0, oOy = GRID.oy || 0;
  const had = S.cells.length > 0;
  layoutGrid();
  for (let i = 0; i < S.cells.length; i++) {
    const c = S.cells[i];
    c.x = GRID.ox + c.col * GRID.cw;
    c.y = GRID.oy + c.row * GRID.ch;
    c.w = GRID.cw; c.h = GRID.ch;
  }
  if (had && oCw > 0 && oCh > 0) {
    const mx = x => GRID.ox + ((x - oOx) / oCw) * GRID.cw;
    const my = y => GRID.oy + ((y - oOy) / oCh) * GRID.ch;
    for (let i = 0; i < S.stations.length; i++) { const st = S.stations[i]; st.x = mx(st.x); st.y = my(st.y); }
    for (let i = 0; i < S.passengers.length; i++) { const p = S.passengers[i]; p.x = mx(p.x); p.y = my(p.y); }
    // 线路弯折点、施工中的改线路径、正在绘制的折线也跟着缩放
    for (const line of S.lines) {
      if (line.bends) for (const e of line.bends) if (e) for (const q of e) { q.x = mx(q.x); q.y = my(q.y); }
      if (line.pending && line.pending.ghostPaths) {
        for (const path of line.pending.ghostPaths) for (const q of path) { q.x = mx(q.x); q.y = my(q.y); }
      }
    }
    if (S.drawing) {
      if (S.drawing.edges) for (const e of S.drawing.edges) if (e) for (const q of e) { q.x = mx(q.x); q.y = my(q.y); }
      if (S.drawing.segChunks) for (const ch of S.drawing.segChunks) if (ch) for (const q of ch) { q.x = mx(q.x); q.y = my(q.y); }
      if (S.drawing.oldSegPts) for (const q of S.drawing.oldSegPts) { q.x = mx(q.x); q.y = my(q.y); }
    }
  }
  routeCache.clear();          // 距离尺度变了，寻路缓存作废
  MTN25 = null; MTN25Ref = null;
  if (had) rebuildCoverage();
  cityDirty = true;
}

/* ============================================================
   车站名称库：按区域类型分类，建站时取「离站点最近的区域」对应名称池
============================================================ */
const STATION_NAMES = {
  residential: ['梧桐里','青禾苑','桂花巷','望江花园','锦绣家园','枫林小区','和平新村','玉兰苑','春晖里','明月湾','栖霞里','竹园新村','紫藤花园','清河坊','松涛苑','柳岸人家','桃李苑','银杏里','向阳新村','荷风里'],
  commercial:  ['万象城','步行街','人民广场','中环广场','时代天街','中央大街','商贸城','世纪广场','金街口','百汇中心','锦华街','东门商圈','南湖天街','新天地','星光广场','汇通商城'],
  office:      ['金融广场','环球中心','科创大厦','云谷大厦','时代中心','汇金大厦','星海大厦','智慧港','商务中心','创智天地','总部基地','世纪大厦','银河大厦','启明广场','云帆中心','未来城','智汇园','天穹大厦','新纪元广场','星辰中心'],
  medical:     ['仁爱医院','第一医院','健康路','中心医院','康宁医院','人民医院','安宁里','杏林路','博爱医院','康复中心','养生路','慈心医院','惠民医院','健民路','安宁路','仁和医院','康泰医院'],
  school:      ['文华路','学府路','育才路','书香里','崇文路','明德路','启智路','博学路','树人路','知新路','弘文路','知行里','翰林路','状元坊','英才路','尚德路'],
  park:        ['人民公园','滨河公园','翠湖公园','森林公园','中央公园','湿地公园','白鹭洲','樱花公园','望山公园','东坡公园','荷塘公园','月亮湾公园','南湖公园','体育公园','文化公园','青年公园'],
  rail:        ['火车站','站前广场','铁路大厦','客运站','站前街','候车大厅','铁运路','快线站','枢纽北广场','枢纽南广场','站前里','铁路新村'],
  airport:     ['机场','航站楼','空港中心','机场大道','空港新城','T1航站楼','T2航站楼','航空港','空港路','飞翔路','航站北路','空港花园'],
  suburb:      ['新城路','环城路','迎宾大道','站前路','希望路','朝阳路','振兴路','开拓路','新港路','翠微路','云岭路','远山道','新苑路','田园路','开发大道','兴业路']
};
/* 距离相同时的取名优先级（火车站 / 机场 / 住宅 / 商业 / 办公等实际片区优先于郊区） */
const STATION_NAME_PRI = ['rail', 'airport', 'commercial', 'office', 'residential', 'medical', 'school', 'park', 'suburb'];

/* 站名区域判定：
   1) 紧邻已开放枢纽（火车站 / 机场，切比雪夫距离 ≤ 2 格：相邻或隔 1 格）时，优先用枢纽名称池——
      即使站点格本身是住宅 / 商业 / 办公等已开发片区，也不会被片区名字「抢走」；
      距离相同火车站优先于机场；
   2) 否则站点所在格本身就是片区类型就直接用它；
   3) 否则在周围 4 格内找最近的片区（郊区留作兜底，同距离按 STATION_NAME_PRI）。 */
function nearestDistrictType(cell) {
  if (!cell) return 'suburb';
  let hubKind = null, hubD = 99;
  for (const ar of (S.specialAreas || [])) {
    if (!ar || !ar.open) continue;                 // 未开放的机场不参与（避免提前暴露名字池）
    const d = hubDistance(ar, cell);
    if (d < hubD || (d === hubD && ar.kind === 'rail' && hubKind !== 'rail')) { hubKind = ar.kind; hubD = d; }
  }
  if (hubKind && hubD <= 2 && STATION_NAMES[hubKind]) return hubKind;
  if (cell.type !== 'suburb' && STATION_NAMES[cell.type]) return cell.type;
  const cols = GRID.cols, rows = GRID.rows, R = 4;
  let best = null, bestD = Infinity, bestPri = 99;
  for (let dr = -R; dr <= R; dr++) {
    const r = cell.row + dr;
    if (r < 0 || r >= rows) continue;
    for (let dc = -R; dc <= R; dc++) {
      const c = cell.col + dc;
      if (c < 0 || c >= cols) continue;
      const x = S.cells[r * cols + c];
      if (!x || x.type === 'suburb' || !STATION_NAMES[x.type]) continue;
      const d = dc * dc + dr * dr;
      const pri = STATION_NAME_PRI.indexOf(x.type);
      if (d < bestD || (d === bestD && pri < bestPri)) { best = x.type; bestD = d; bestPri = pri; }
    }
  }
  return best || 'suburb';
}

/* 从对应区域的名称池里随机取一个还没被占用的名字；取完就借用其它区域的，仍用完则加编号 */
function pickStationName(cell) {
  const type = nearestDistrictType(cell);
  const used = new Set();
  for (const s of S.stations) if (s.name) used.add(s.name);
  const pool = STATION_NAMES[type];
  const free = pool.filter(n => !used.has(n));
  if (free.length) return { name: free[Math.floor(Math.random() * free.length)], district: type };
  for (const k of STATION_NAME_PRI) {
    const alt = STATION_NAMES[k].filter(n => !used.has(n));
    if (alt.length) return { name: alt[Math.floor(Math.random() * alt.length)], district: type };
  }
  let i = 2;
  while (used.has(pool[0] + '·' + i + '号站')) i++;
  return { name: pool[0] + '·' + i + '号站', district: type };
}

/* ============================================================
   建造
============================================================ */
function addStation(x, y) {
  { const mb = mapRect(); if (x < mb.x0 || y < mb.y0 || x > mb.x1 || y > mb.y1) { toast('超出地图范围'); return null; } }
  const cell = cellAt({ x: x, y: y });
  if (cell && cell.type === 'water') { toast('河道上不能建站'); return null; }
  if (cell && cell.terrain === 'mountain') { toast('山地上不能建站'); return null; }
  if (cell && cell.area) { toast('枢纽占地内不能建站，请在' + (cell.area.kind === 'rail' ? '火车站' : '机场') + '相邻格建站（越近接驳客流越多）'); return null; }
  // 未开放的机场预留用地（表面是普通郊区）：同属枢纽用地，不能提前建站
  if (cell) {
    const ci = cell.row * GRID.cols + cell.col;
    for (const ar of (S.specialAreas || [])) {
      if (ar.kind === 'airport' && !ar.open && ar.cells.indexOf(ci) >= 0) { toast('此处为规划预留用地，不能建站'); return null; }
    }
  }
  const cost = stationCostAt(cell);
  if (!canAfford(cost)) { toast('资金不足，这里建站需要 ¥' + cost.toLocaleString() + '（地价上涨了）'); return null; }
  const minGap = Math.min(GRID.cw, GRID.ch) * 0.6;
  for (const s of S.stations) {
    if (dist(s, { x, y }) < minGap) { toast('这里已经有车站了'); return null; }
  }
  S.money -= cost;
  const nm = pickStationName(cell);
  const st = {
    id: 's' + (S.nextId++), x: x, y: y, queue: [], spent: cost, name: nm.name, district: nm.district,
    state: 'building', buildTotal: CFG.stationBuildMin, buildLeft: CFG.stationBuildMin,
    capLv: 0, upSpent: 0, expand: null, peakDay: 0, peakYest: 0   // 站台规模 / 扩建 / 候车高峰
  };
  if (cell) { st.cell = cell; cell.stations.push(st); }
  S.stations.push(st);
  return st;
}

/* 找这个车站所属线路的可延长端点：只有线头/线尾能延长（环线没有端点）
   一个换乘站可能同时是多条线的端点，全部返回；施工中 / 改线中的线路不能延长 */
function lineEndsAt(st) {
  const out = [];
  for (let li = 0; li < S.lines.length; li++) {
    const line = S.lines[li];
    if (line.loop || line.build || line.pending) continue;
    if (!lineLive(line)) continue;
    const n = line.stations.length;
    if (line.stations[n - 1] === st.id) out.push({ line: line, index: li, atStart: false });
    else if (line.stations[0] === st.id) out.push({ line: line, index: li, atStart: true });
  }
  return out;
}
function lineEndAt(st) {
  const a = lineEndsAt(st);
  return a.length ? a[0] : null;
}
function circleLineAt(st) {
  for (const line of S.lines) {
    if (line.build || line.pending) continue;
    if (line.loop && line.stations.indexOf(st.id) >= 0) return line;
  }
  return null;
}
/* 这个站是某条「还在施工 / 改线中」线路的端点 */
function busyLineAt(st) {
  for (const line of S.lines) {
    if (!line.build && !line.pending && lineLive(line)) continue;
    if (line.loop) continue;
    const n = line.stations.length;
    if (line.stations[n - 1] === st.id || line.stations[0] === st.id) return line;
  }
  return null;
}

/* ---------- PCB 式 45° 走线 ----------
   两点之间只用 0° / 45° / 90° 线段连接：一段 45° 斜线 + 一段水平或竖直线（共两种折法），
   自动挑选更省钱（避开山地 / 学校 / 医疗 / 河道附加费）的一种；恰好对角、水平或垂直时不需要拐点 */
function octiCandidates(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const sx = dx >= 0 ? 1 : -1, sy = dy >= 0 ? 1 : -1;
  const EPS = 0.5;
  if (adx < EPS || ady < EPS || Math.abs(adx - ady) < EPS) return [[]];
  if (adx > ady) {
    // 先斜后横：斜到 (a.x + sx*ady, b.y)；先横后斜：横到 (b.x - sx*ady, a.y)
    return [
      [{ x: a.x + sx * ady, y: b.y }],
      [{ x: b.x - sx * ady, y: a.y }]
    ];
  }
  // 先斜后竖：斜到 (b.x, a.y + sy*adx)；先竖后斜：竖到 (a.x, b.y - sy*adx)
  return [
    [{ x: b.x, y: a.y + sy * adx }],
    [{ x: a.x, y: b.y - sy * adx }]
  ];
}
function octiPath(a, b, bends) {
  const out = [{ x: a.x, y: a.y }];
  for (let i = 0; i < bends.length; i++) out.push({ x: bends[i].x, y: bends[i].y });
  out.push({ x: b.x, y: b.y });
  return out;
}
function octiBends(a, b) {
  const cands = octiCandidates(a, b);
  if (cands.length === 1) return [];
  const c0 = polyCostDetail(octiPath(a, b, cands[0])).total;
  const c1 = polyCostDetail(octiPath(a, b, cands[1])).total;
  return (c1 < c0 - 0.5) ? cands[1] : cands[0];
}

/* 一段折线的施工工期（游戏分钟）：按铺轨长度计算，跨河 / 穿山 / 穿越学校医疗更慢 */
function polyBuildMinutes(pts) {
  let mins = 0;
  for (let s = 1; s < pts.length; s++) {
    const a = pts[s - 1], b = pts[s];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= 0) continue;
    const n = Math.max(1, Math.ceil(d / 4));
    const step = d / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const cell = cellAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const extra = cell ? cellTrackExtra(cell) : 0;
      mins += step * CFG.trackBuildMinPerPx * (1 + extra / CFG.tunnelBuildMul);
    }
  }
  return mins;
}
function fmtDur(min) {
  min = Math.max(0, Math.round(min || 0));
  if (min < 60) return Math.max(1, min) + ' 分钟';
  if (min < 1440) return (Math.round(min / 6) / 10) + ' 小时';
  const d = Math.floor(min / 1440), h = Math.round((min % 1440) / 60);
  return d + ' 天' + (h ? ' ' + h + ' 小时' : '');
}
function cloneBends(bends) {
  return (bends || []).map(function (e) { return (e || []).map(function (p) { return { x: p.x, y: p.y }; }); });
}

/* 修一段 45° 轨道：扣款并累计工期；扣款成功返回 true */
function payEdge(a, b, bends) {
  const path = octiPath(a, b, bends || []);
  const seg = polyCostDetail(path);
  const cost = Math.round(seg.total);
  const tip = seg.extra > 1 ? '，含桥隧附加 ¥' + Math.round(seg.extra).toLocaleString() : '';
  if (!canAfford(cost)) { toast('资金不足，修不起这段轨道（需要 ¥' + cost.toLocaleString() + tip + '）'); return false; }
  S.money -= cost;
  S.drawing.spentCost += cost;
  S.drawing.buildMin = (S.drawing.buildMin || 0) + polyBuildMinutes(path);
  return true;
}

/* ---------- 走线控制点（类似 PCB 布线时点击确认当前路径） ----------
   画线途中在空白处点一下：把当前预览的 45° 走线固定下来（拐点 + 落点记为走向点），
   后续从该点继续往鼠标走线；接到车站时整段（含走向点）一起结算造价与工期 */
function drawAnchor(d) {
  if (!d) return null;
  const ch = d.segChunks;
  if (ch && ch.length) {
    const lastChunk = ch[ch.length - 1];
    if (lastChunk && lastChunk.length) return lastChunk[lastChunk.length - 1];
  }
  const pts = d.points;
  if (!pts || !pts.length) return null;
  return stationById(pts[pts.length - 1]);
}
/* 当前这一段已固定的走向点（按顺序展开，不含起点车站） */
function segPointsOf(d) {
  const out = [];
  if (d && d.segChunks) for (const ch of d.segChunks) for (const q of ch) out.push({ x: q.x, y: q.y });
  return out;
}
/* 把任意世界坐标吸附到所在格子的中心（站点本身就建在格子中心，两者天然对齐） */
function snapCellCenter(p) {
  const cell = cellAt(p);
  return cell ? { x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, cell: cell } : null;
}
/* 空白处点击：确认当前已有的 45° 路径；返回 true 表示已固定 */
function confirmWaypoint(p) {
  const d = S.drawing;
  if (!d || !d.points.length) return false;
  const anchor = drawAnchor(d);
  if (!anchor) return false;
  const sp = snapCellCenter(p);
  if (!sp) { toast('超出地图范围，不能在这里固定走线'); return false; }
  // 吸附点正落在某个车站上（点在格子角落也可能）：直接接入该站
  if (sp.cell.stations && sp.cell.stations.length) {
    beginOrExtendLine(sp.cell.stations[0], false);
    return true;
  }
  if (Math.hypot(sp.x - anchor.x, sp.y - anchor.y) < 5) return false;
  const bends = octiBends(anchor, sp);
  if (!d.segChunks) d.segChunks = [];
  const chunk = bends.map(function (q) { return { x: q.x, y: q.y }; });
  chunk.push({ x: sp.x, y: sp.y });
  d.segChunks.push(chunk);
  renderLineList();
  return true;
}

function startNewLine(st) {
  S.drawing = {
    mode: 'new', points: [st.id], edges: [], segChunks: [],
    color: nextLineColor(),
    spentCost: 0, buildMin: 0, loop: false
  };
  document.getElementById('finishBtn').hidden = false;
}

/* 从 line 的某个端点开始接轨（atStart=true 表示从起点端接） */
function extendLineAt(st, end) {
  const line = end.line;
  let pts = line.stations.slice();
  let edges = cloneBends(line.bends);
  if (end.atStart) {
    // 从起点端接轨：站序与每段弯折一起倒过来，新站统一往末尾追加
    pts.reverse();
    edges = edges.slice(0, Math.max(0, line.stations.length - 1)).reverse().map(function (e) { return e.slice().reverse(); });
  } else {
    edges = edges.slice(0, Math.max(0, line.stations.length - 1));
  }
  S.drawing = {
    mode: 'extend', points: pts, edges: edges, segChunks: [], color: line.color,
    editLineId: line.id, reversed: end.atStart,
    baseLen: line.stations.length, spentCost: 0, buildMin: 0, loop: false
  };
  document.getElementById('finishBtn').hidden = false;
  toast('延长 ' + (end.index + 1) + ' 号线：点车站继续接轨，新段建成后并入，期间旧线照常运营');
}

/* 开始重新设计已有线路的第 ei 段：删掉两站之间的这一段，回到画线状态重新走线；
   整条旧线路继续运营，直到新线建成后才切换 */
function startRedrawSegment(line, ei) {
  if (!line) return;
  if (line.build) { toast('线路正在施工，建成后才能调整走向'); return; }
  if (line.pending) { toast('该线路已有改线工程在建，完工后再调整'); return; }
  if (!lineLive(line)) { toast('线路尚未通车，建成后再调整走向'); return; }
  const n = line.stations.length;
  const ec = edgeCountOf(line);
  if (n < 2 || ei < 0 || ei >= ec) return;
  const bends = cloneBends(line.bends);
  while (bends.length < ec) bends.push([]);
  let snap;
  if (line.loop) {
    // 环线：旋转站序，让待改的这一段成为第 0 段（A → B），其余区段顺序保持不变
    snap = {
      stations: line.stations.slice(ei).concat(line.stations.slice(0, ei)),
      bends: bends.slice(ei).concat(bends.slice(0, ei)),
      loop: true, ei: 0
    };
  } else {
    snap = { stations: line.stations.slice(), bends: bends, loop: false, ei: ei };
  }
  const A = snap.stations[snap.ei], B = snap.stations[snap.ei + 1];
  if (!A || !B) return;
  const forbid = new Set();
  for (const id of snap.stations) if (id !== A && id !== B) forbid.add(id);
  const oldPts = lineEdgePts(line, ei);
  S.drawing = {
    mode: 'redraw', points: [A], edges: [], segChunks: [], color: line.color,
    editLineId: line.id, spentCost: 0, buildMin: 0, loop: false,
    snap: snap, targetId: B, forbid: forbid,
    oldSegPts: oldPts ? oldPts.map(function (p) { return { x: p.x, y: p.y }; }) : null
  };
  S.hoverSeg = null;
  closeEndMenu();
  document.getElementById('finishBtn').hidden = false;
  renderLineList();
  const li = S.lines.indexOf(line);
  toast('重新设计 ' + (li + 1) + ' 号线这一段：从起点重新连到绿圈目标站（右键 / Esc 取消）；旧线继续运营，新线建成后切换');
}

function beginOrExtendLine(st, forceNew, endPick) {
  if (!S.drawing) {
    const end = endPick || ((!forceNew && lineEndsAt(st).length) ? lineEndAt(st) : null);
    if (end) { extendLineAt(st, end); return; }
    startNewLine(st);
    return;
  }

  const d = S.drawing;
  const pts = d.points;
  if (pts[pts.length - 1] === st.id) return;      // 点当前正在延伸的这一端 = 无操作

  // 接上一段轨道的完整走向：最后一个车站 → 已固定走向点 → 45° 自动接到目标站
  const from = stationById(pts[pts.length - 1]);
  const anchor = drawAnchor(d);
  function linkBends() {
    return segPointsOf(d).concat(octiBends(anchor, st));
  }
  function commitLink(bends) {
    d.edges.push(bends);
    d.segChunks = [];
    d.buildMin = d.buildMin || 0;
  }
  if (!from || !anchor) return;

  if (d.mode === 'redraw') {
    if (st.id === d.targetId) {
      // 连到目标站：完成这一段改线设计，开工
      const bends = linkBends();
      if (!payEdge(from, st, bends)) return;
      commitLink(bends);
      d.points.push(st.id);
      finishRedraw();
      return;
    }
    if (pts.indexOf(st.id) >= 0) { toast('同一段改线不能重复经过同一车站'); return; }
    if (d.forbid && d.forbid.has(st.id)) { toast('该车站已在线路其余区段上，不能重复经过'); return; }
    const bends = linkBends();
    if (!payEdge(from, st, bends)) return;
    commitLink(bends);
    d.points.push(st.id);
    renderLineList();
    return;
  }

  // 点回另一端（起点）→ 闭合成环线
  if (st.id === pts[0]) {
    if (pts.length < 3) { toast('至少连接 3 个车站才能围成环线'); return; }
    const bends = linkBends();
    if (!payEdge(from, st, bends)) return;
    d.loop = true;
    if (!d.edges) d.edges = [];
    commitLink(bends);
    finishLine();
    return;
  }
  if (pts.indexOf(st.id) >= 0) { toast('同一条线路不能重复经过同一车站'); return; }
  const bends = linkBends();
  if (!payEdge(from, st, bends)) return;
  pts.push(st.id);
  if (!d.edges) d.edges = [];
  commitLink(bends);           // 按 45° 走线自动得到的拐点 + 玩家固定的走向点
  renderLineList();
}

/* 撤销上一步刚接的站（退钱）；新建 / 改线退到只剩起点、延长线退到原始长度时直接取消 */
function undoLastPoint() {
  const d = S.drawing;
  if (!d) return;
  // 先撤销最近一次在空白处固定的走向点
  if (d.segChunks && d.segChunks.length) {
    d.segChunks.pop();
    renderLineList();
    return;
  }
  const pts = d.points;
  const minLen = d.mode === 'extend' ? d.baseLen : 1;
  if (pts.length <= minLen) { cancelDrawing(); return; }
  const prev = stationById(pts[pts.length - 2]);
  const last = stationById(pts[pts.length - 1]);
  if (prev && last) {
    const bd = (d.edges && d.edges.length) ? d.edges[d.edges.length - 1] : [];
    const path = octiPath(prev, last, bd || []);
    const cost = Math.round(polyCostDetail(path).total);
    S.money += cost;
    d.spentCost = Math.max(0, d.spentCost - cost);
    d.buildMin = Math.max(0, (d.buildMin || 0) - polyBuildMinutes(path));
  }
  pts.pop();
  if (d.edges && d.edges.length > Math.max(0, pts.length - 1)) d.edges.pop();
  renderLineList();
}

/* 完成一段改线的设计：拼回整条线路，设为「改线工程在建」；旧线继续运营到新线建成 */
function finishRedraw() {
  const d = S.drawing;
  if (!d || d.mode !== 'redraw') return;
  const line = lineById(d.editLineId);
  if (!line) { cancelDrawing(); return; }
  if (d.points[d.points.length - 1] !== d.targetId) {
    toast('请点击绿圈标出的目标站，完成这一段改线');
    return;
  }
  const s = d.snap;
  const mid = d.points.slice(1);
  const midEdges = cloneBends(d.edges);
  const outSt = s.stations.slice(0, s.ei + 1).concat(mid, s.stations.slice(s.ei + 2));
  const outE = s.bends.slice(0, s.ei).concat(midEdges, s.bends.slice(s.ei + 1));
  // 施工图：本次重新设计的那一段（从 A 经新站到 B）
  const ghost = [];
  for (let i = 1; i < d.points.length; i++) {
    const a = stationById(d.points[i - 1]), b = stationById(d.points[i]);
    if (!a || !b) continue;
    const path = [{ x: a.x, y: a.y }];
    const bd = (d.edges && d.edges[i - 1]) || [];
    for (const q of bd) path.push({ x: q.x, y: q.y });
    path.push({ x: b.x, y: b.y });
    ghost.push(path);
  }
  // 站序完全没变（只改了走线）时可以保留列车与乘客
  let keep = (!!line.loop === !!s.loop) && outSt.length === line.stations.length;
  if (keep) for (let i = 0; i < outSt.length; i++) if (outSt[i] !== line.stations[i]) { keep = false; break; }
  const total = Math.max(1, d.buildMin || 1);
  line.pending = {
    stations: outSt, bends: outE, loop: !!s.loop,
    total: total, left: total, cost: d.spentCost,
    keep: keep, ghostPaths: ghost, kind: 'redraw'
  };
  S.drawing = null;
  document.getElementById('finishBtn').hidden = true;
  renderLineList();
  toast((S.lines.indexOf(line) + 1) + ' 号线改线工程已开工（约 ' + fmtDur(total) + '）：新线建成后切换，期间旧线继续运营');
}

function finishLine() {
  if (!S.drawing) return;
  const d = S.drawing;
  if (d.mode === 'redraw') { finishRedraw(); return; }
  if (d.segChunks && d.segChunks.length) { toast('还有已固定的走线没有接到车站：点击车站接入，或按 Backspace 撤销'); return; }
  if (d.points.length < 2) { toast('至少需要连接两个车站'); cancelDrawing(); return; }
  if (d.mode === 'extend' && d.points.length === d.baseLen && !d.loop) { cancelDrawing(); return; }   // 没有任何改动

  if (d.mode === 'extend') {
    // ---- 延长已有线路：先建新段，建成后并入；期间旧线照常运营 ----
    const line = lineById(d.editLineId);
    if (!line) { cancelDrawing(); return; }
    if (line.build || line.pending) { toast('该线路正在施工中'); cancelDrawing(); return; }
    const n = d.points.length;
    const ghost = [];
    const lastEi = d.loop ? n - 1 : n - 2;
    for (let i = d.baseLen - 1; i <= lastEi; i++) {
      const a = stationById(d.points[i]), b = stationById(d.points[(i + 1) % n]);
      if (!a || !b) continue;
      const path = [{ x: a.x, y: a.y }];
      const bd = (d.edges && d.edges[i]) || [];
      for (const q of bd) path.push({ x: q.x, y: q.y });
      path.push({ x: b.x, y: b.y });
      ghost.push(path);
    }
    const total = Math.max(1, d.buildMin || 1);
    line.pending = {
      stations: d.points.slice(), bends: cloneBends(d.edges), loop: !!d.loop,
      total: total, left: total, cost: d.spentCost,
      keep: !d.reversed, ghostPaths: ghost, kind: 'extend'
    };
    S.drawing = null;
    document.getElementById('finishBtn').hidden = true;
    renderLineList();
    toast((S.lines.indexOf(line) + 1) + ' 号线延长工程已开工（约 ' + fmtDur(total) + '）：新段建成后并入，期间旧线继续运营');
    return;
  }

  // ---- 新建线路：先施工，建成后通车 ----
  const buildMin = Math.max(1, d.buildMin || 1);
  const line = {
    id: 'L' + (S.nextId++),
    color: d.color,
    stations: d.points.slice(),
    bends: cloneBends(d.edges),   // 每段中间的 45° 拐点：与段数一一对应
    loop: !!d.loop,        // 闭合成环的线路：尾站与首站之间还有一段轨道
    trains: [],
    spent: d.spentCost,
    riders: 0,             // 今日乘坐人次（每上车一次 +1，跨天清零）
    build: { total: buildMin, left: buildMin },  // 新建线路施工工期（游戏分钟）
    extraTrains: 0, trackLv: 0, carLv: 0, noiseLv: 0,     // 增购列车数 / 股道等级 / 车厢等级 / 降噪等级
    upTrack: null, upCar: null, upNoise: null, upSpent: 0,   // 升级工程（施工中）与升级投入
    peakDay: 0, peakYest: 0, loadNow: 0         // 高峰满载率（意见箱判断用）
  };
  line.index = Object.create(null);          // 站 id -> 在线路里的下标，热路径 O(1)
  for (let i = 0; i < line.stations.length; i++) line.index[line.stations[i]] = i;
  S.lines.push(line);
  S.drawing = null;
  document.getElementById('finishBtn').hidden = true;
  bumpNetwork();
  renderLineList();
  // 通车时间 = 铺轨工期 与 沿线在建车站工期 的较大值（都要等）
  let wait = buildMin;
  for (const sid of line.stations) {
    const st = stationById(sid);
    if (st && st.state === 'building') wait = Math.max(wait, st.buildLeft);
  }
  toast(S.lines.length + ' 号线已开工，工期约 ' + fmtDur(wait) + (wait > buildMin ? '（含车站施工）' : '') + '，线路越长工期越久');
}

function cancelDrawing() {
  if (!S.drawing) return;
  // 退还本次绘制已经付掉的轨道费用
  if (S.drawing.spentCost > 0) S.money += Math.round(S.drawing.spentCost);
  S.drawing = null;
  document.getElementById('finishBtn').hidden = true;
  renderLineList();
}

/* ---------- 线路端点操作菜单 ----------
   画线工具下点到已有线路的端点站时，先弹出菜单让玩家选「延长某号线」或「新建线路」，
   不再默认直接进入延长模式；按住 Shift 点击可跳过菜单直接新建 */
let endMenu = null;    // { stationId }

function closeEndMenu() {
  if (!endMenu) return;
  endMenu = null;
  const el = document.getElementById('endMenu');
  if (el) el.hidden = true;
}

function openEndMenu(st, ends, clientX, clientY) {
  endMenu = { stationId: st.id };
  const el = document.getElementById('endMenu');
  let html = '<div class="end-menu-title">' +
             (st.name ? '「' + escHtml(st.name) + '」 · ' : '') +
             ends.map(e => (e.index + 1) + ' 号线').join(' / ') + ' 端点站，接下来：</div>';
  for (const e of ends) {
    html += '<button class="end-item extend" data-act="extend" data-line="' + e.line.id + '" data-at="' + (e.atStart ? 1 : 0) + '">' +
            '<i style="background:' + e.line.color + '"></i><span>延长 ' + (e.index + 1) + ' 号线</span></button>';
  }
  html += '<button class="end-item" data-act="new"><span class="plus">＋</span><span>新建线路</span><kbd>Shift</kbd></button>';
  el.innerHTML = html;
  el.hidden = false;
  // 贴在光标右侧，超出窗口就翻到左侧 / 上下收进窗口内
  const r = el.getBoundingClientRect();
  let x = clientX + 14, y = clientY - r.height / 2;
  if (x + r.width > window.innerWidth - 8) x = clientX - r.width - 14;
  if (y + r.height > window.innerHeight - 8) y = window.innerHeight - r.height - 8;
  el.style.left = Math.max(8, x) + 'px';
  el.style.top = Math.max(8, y) + 'px';
}

document.getElementById('endMenu').addEventListener('click', e => {
  const btn = e.target.closest('.end-item');
  if (!btn || !endMenu) return;
  const st = stationById(endMenu.stationId);
  const act = btn.dataset.act, lineId = btn.dataset.line, atStart = btn.dataset.at === '1';
  closeEndMenu();
  if (!st) return;
  if (act === 'extend') {
    const end = lineEndsAt(st).find(en => en.line.id === lineId && en.atStart === atStart);
    if (end) beginOrExtendLine(st, false, end);
  } else {
    beginOrExtendLine(st, true);
  }
});

/* ---------- 选中对象升级菜单：车站扩建容量 / 线路加开列车 / 轨道区段扩建股道 ---------- */
let upMenu = null;
let upMenuHtml = '';

function syncUpMenuChip() {
  const chips = document.querySelectorAll('#lineList .line-chip.active');
  for (const c of chips) c.classList.remove('active');
  if (!upMenu || !upMenu.lineId) return;
  const all = document.querySelectorAll('#lineList .line-chip[data-line]');
  for (const c of all) if (c.dataset.line === upMenu.lineId) c.classList.add('active');
}

function closeUpMenu() {
  upMenu = null;
  upMenuHtml = '';
  const el = document.getElementById('upMenu');
  if (el) el.hidden = true;
  syncUpMenuChip();
}

function openUpMenu(spec, ax, ay, above) {
  upMenu = {
    kind: spec.kind,
    stId: spec.stId || null,
    lineId: spec.lineId || null,
    ei: spec.ei == null ? null : spec.ei,
    focus: spec.focus || null,      // 从意见箱跳转时，突出该意见对应的升级按钮
    ax: ax, ay: ay, above: !!above
  };
  upMenuHtml = '';
  renderUpMenu(true);
}

function renderUpMenu(force) {
  const el = document.getElementById('upMenu');
  if (!upMenu) { if (el) el.hidden = true; return; }
  let html = '';
  const btn = function (act, cls, label, small, disabled) {
    return '<button class="up-btn' + (disabled ? ' off' : '') + (cls ? ' ' + cls : '') + '"' +
      (disabled ? ' disabled' : '') + ' data-up="' + act + '"><span>' + label + '</span><small>' + small + '</small></button>';
  };

  if (upMenu.kind === 'station') {
    const st = stationById(upMenu.stId);
    if (!st) { closeUpMenu(); return; }
    const lv = st.capLv || 0, cap = stationCap(st), q = st.queue.length, qmax = stationQueueLimit(st);
    const trWait = stationTransferWait(st);
    const linesN = S.lines.filter(function (l) { return l.stations.indexOf(st.id) >= 0; }).length;
    let stats = '候车 <b>' + q + '</b>' + (trWait ? '（其中中转 <b>' + trWait + '</b>）' : '') + ' / 容量 <b>' + cap + '</b> 人 · 上限 <b>' + qmax + '</b> 人 · 站台 <b>Lv.' + lv + '</b> / 2';
    if (q >= qmax) {
      stats += ' <span style="color:#ffb37a">· 已满员：新到站乘客无法进站' + (trWait ? '，中转换乘仍可继续' : '') + '</span>';
      if (lv >= 2) stats += '<span style="color:#ffb37a">（站台已满级，可加开列车疏散）</span>';
    }
    if (st.state === 'building') {
      const pct = Math.round((1 - Math.max(0, st.buildLeft) / Math.max(1, st.buildTotal)) * 100);
      stats += '<br>车站施工中 ' + pct + '%（剩 ' + fmtDur(st.buildLeft) + '）';
    } else {
      const pk = Math.max(st.peakDay || 0, st.peakYest || 0);
      stats += '<br>高峰候车 <b>' + pk + '</b> 人 · 经过线路 <b>' + linesN + '</b> 条';
    }
    let actHtml;
    if (st.state === 'building') actHtml = btn('expand', '', '扩建站台', '车站建成后可扩建', true);
    else if (lv >= 2) actHtml = btn('expand', '', '站台已达最大规模', '容量 ' + cap + ' 人', true);
    else if (st.expand) actHtml = btn('expand', '', '车站扩建中 ' + pctOf(st.expand) + '%', '剩 ' + fmtDur(st.expand.left), true);
    else {
      const cost = stationExpandCost(st), ncap = stationCap({ capLv: lv + 1 });
      actHtml = btn('expand', 'primary', '扩建站台 · ¥' + cost.toLocaleString(),
        fmtDur(CFG.stationExpandMin) + ' · 容量 ' + cap + '→' + ncap + ' 人', false);
    }
    const distName = (st.district && TYPES[st.district]) ? TYPES[st.district].name : '';
    html = '<div class="up-head"><span class="up-kind">选择车站</span><b>' + escHtml(stationShipName(st)) + '</b>' +
      '<button class="up-close" title="关闭">✕</button></div>' +
      '<div class="up-stats">' + stats + '</div><div class="up-acts">' + actHtml + '</div>' +
      '<div class="up-foot">' + (distName ? escHtml(distName) + ' · ' : '') + '扩建站台提升候车容量，施工期间照常运营</div>';
  } else {
    const line = lineById(upMenu.lineId);
    if (!line) { closeUpMenu(); return; }
    const li = S.lines.indexOf(line) + 1;
    const n = line.stations.length;
    const live = lineLive(line);
    const trains = line.trains.length, limit = lineTrainLimit(line);
    const tcap = lineTrainCap(line), tLv = line.trackLv || 0, nLv = line.noiseLv || 0;
    const load = Math.max(line.loadNow || 0, line.peakDay || 0, line.peakYest || 0);
    let title, kindTxt, foot;
    if (upMenu.kind === 'seg' && upMenu.ei != null && upMenu.ei >= 0 && upMenu.ei < Math.max(1, edgeCountOf(line))) {
      const a = stationById(line.stations[upMenu.ei]);
      const b = stationById(line.stations[(upMenu.ei + 1) % n]);
      title = li + ' 号线 · ' + (a ? a.name : '?') + ' — ' + (b ? b.name : '?');
      kindTxt = '选择区段';
      foot = '选中的区段长度 ' + Math.round(edgeLen(line, upMenu.ei)) + 'px · 股道为整条线路共用，扩建后全线受益';
    } else {
      upMenu.kind = 'line';
      title = li + ' 号线';
      kindTxt = '选择线路';
      foot = '点选线路 → 加开列车 / 升级车厢（仅本线生效） · 点轨道区段 → 扩建股道 · 紧邻学校 / 医院下方有轨道会招致噪音投诉（可改线绕开或降噪）';
    }
    const cLv = line.carLv || 0;
    const cars = lineCarCount(line);
    let stats = '列车 <b>' + trains + ' / ' + limit + '</b> 列 · 单列容量 <b>' + tcap + '</b> 人（全列 <b>' + cars + '</b> 节） · 股道 <b>Lv.' + tLv + '</b> / 2 · 车厢 <b>Lv.' + cLv + '</b> / 2 · 降噪 <b>Lv.' + nLv + '</b> / 2';
    if (load > 0.01) stats += '<br>高峰平均满载率 <b>' + Math.round(load * 100) + '%</b> · 全线 <b>' + n + '</b> 站';
    if (live && load >= 0.7 && lineAtMaxUpgrade(line)) stats += '<br><b>已达运力上限</b>：股道与车厢均 Lv.2 且列车已满编，无法继续升级，建议新建并行线路分流（不再生成加车 / 扩建 / 车厢意见）';
    let trainB, trackB, carB, noiseB;
    if (!live) {
      trainB = btn('train', '', '线路尚未通车', '建成后可升级', true);
      trackB = btn('track', '', '线路尚未通车', '建成后可升级', true);
      carB = btn('car', '', '线路尚未通车', '建成后可升级', true);
      noiseB = btn('noise', '', '线路尚未通车', '建成后可升级', true);
    } else {
      const canTrain = lineDesiredTrains(line) < limit;
      const canTrack = tLv < 2 && !line.upTrack;
      const canCar = cLv < 2 && !line.upCar;
      const canNoise = nLv < 2 && !line.upNoise;
      // 主按钮：从意见箱跳转时优先突出对应项目（不可用则退回到其它可用项目）
      const avail = { train: canTrain, track: canTrack, car: canCar, noise: canNoise };
      const order = upMenu.focus === 'noise' ? ['noise', 'track', 'car', 'train']
        : upMenu.focus === 'track' ? ['track', 'train', 'car', 'noise']
        : upMenu.focus === 'car' ? ['car', 'train', 'track', 'noise']
        : upMenu.focus === 'train' ? ['train', 'track', 'car', 'noise']
        : (upMenu.kind === 'seg' ? ['track', 'train', 'car', 'noise'] : ['train', 'track', 'car', 'noise']);
      const priAct = order.find(function (a) { return avail[a]; }) || null;
      if (canTrain) {
        trainB = btn('train', priAct === 'train' ? 'primary' : '', '加开列车 · ¥' + trainBuyCost().toLocaleString(),
          Math.min(limit, trains + 1) + ' / ' + limit + ' 列（现 ' + trains + ' 列）', false);
      } else if (tLv < 2) {
        trainB = btn('train', '', '列车已达本线上限 ' + limit + ' 列', '先扩建股道', true);
      } else {
        trainB = btn('train', '', '列车已达最大上限 ' + limit + ' 列', '股道 Lv.2', true);
      }
      if (canTrack) {
        const ncap = Math.round(CFG.trainCapacity * (1 + 0.35 * (tLv + 1)) * CFG.carCapMul[cLv]);
        trackB = btn('track', priAct === 'track' ? 'primary' : '', '扩建股道 · ¥' + lineTrackCost(line).toLocaleString(),
          fmtDur(lineTrackMin(line)) + ' · 上限 ' + (limit + 2) + ' 列 · 编组 ' + ncap + ' 人', false);
      } else if (tLv >= 2) trackB = btn('track', '', '股道已达最大规模', 'Lv.2', true);
      else trackB = btn('track', '', '股道扩建中 ' + pctOf(line.upTrack) + '%', '剩 ' + fmtDur(line.upTrack.left), true);
      if (canCar) {
        const ncap = lineTrainCap({ trackLv: line.trackLv, carLv: cLv + 1 });
        carB = btn('car', priAct === 'car' ? 'primary' : '', '升级车厢 · ¥' + lineCarCost(line).toLocaleString(),
          fmtDur(lineCarMin(line)) + ' · 全列 ' + cars + ' 节 · 单列 ' + tcap + '→' + ncap + ' 人', false);
      } else if (cLv >= 2) carB = btn('car', '', '车厢已达最大规格', 'Lv.2', true);
      else carB = btn('car', '', '车厢升级中 ' + pctOf(line.upCar) + '%', '剩 ' + fmtDur(line.upCar.left), true);
      if (canNoise) {
        const nextMul = CFG.noiseMul[nLv + 1] != null ? CFG.noiseMul[nLv + 1] : CFG.noiseMul[CFG.noiseMul.length - 1];
        noiseB = btn('noise', priAct === 'noise' ? 'primary' : '', (nLv ? '全封闭声屏障' : '低噪声线路改造') + ' · ¥' + lineNoiseCost(line).toLocaleString(),
          fmtDur(lineNoiseMin(line)) + ' · 噪音 ×' + Math.round(nextMul * 100) + '%', false);
      } else if (nLv >= 2) noiseB = btn('noise', '', '已加装全封闭声屏障', '降噪 Lv.2', true);
      else noiseB = btn('noise', '', '降噪改造中 ' + pctOf(line.upNoise) + '%', '剩 ' + fmtDur(line.upNoise.left), true);
    }
    const actHtml = upMenu.kind === 'seg' ? (trackB + trainB + carB + noiseB) : (trainB + trackB + carB + noiseB);
    html = '<div class="up-head"><span class="up-kind">' + kindTxt + '</span><b>' + escHtml(title) + '</b>' +
      '<button class="up-close" title="关闭">✕</button></div>' +
      '<div class="up-stats">' + stats + '</div><div class="up-acts">' + actHtml + '</div>' +
      '<div class="up-foot">' + escHtml(foot) + '</div>';
  }

  if (force || html !== upMenuHtml) {
    upMenuHtml = html;
    el.innerHTML = html;
  }
  el.hidden = false;
  if (force) {
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let x, y;
    if (upMenu.above) { x = upMenu.ax; y = upMenu.ay - r.height; }
    else { x = upMenu.ax + 14; y = upMenu.ay - r.height / 2; }
    x = Math.max(8, Math.min(vw - r.width - 8, x));
    y = Math.max(52, Math.min(vh - r.height - 8, y));
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }
  syncUpMenuChip();
}

function refreshUpMenu() {
  if (upMenu) renderUpMenu(false);
}

document.getElementById('upMenu').addEventListener('click', e => {
  if (e.target.closest('.up-close')) { closeUpMenu(); return; }
  const b = e.target.closest('.up-btn');
  if (!b || b.disabled || !upMenu) return;
  const act = b.dataset.up;
  const st = upMenu.stId ? stationById(upMenu.stId) : null;
  const line = upMenu.lineId ? lineById(upMenu.lineId) : null;
  if (act === 'expand') expandStation(st);
  else if (act === 'train') buyTrain(line);
  else if (act === 'track') upgradeTrack(line);
  else if (act === 'car') upgradeCar(line);
  else if (act === 'noise') upgradeNoise(line);
  renderUpMenu(false);
  refreshInbox();
});

document.getElementById('lineList').addEventListener('click', e => {
  const chip = e.target.closest('.line-chip[data-line]');
  if (!chip) return;
  const line = lineById(chip.dataset.line);
  if (!line) return;
  closeEndMenu();
  const r = chip.getBoundingClientRect();
  openUpMenu({ kind: 'line', lineId: line.id }, r.left, r.top - 8, true);
});

/* 一段轨道的造价明细：轨道基础价 + 跨河（桥梁）/ 穿山（隧道）/ 穿学校·医疗（补偿）附加费
   沿折线逐小段采样经过的格子累计长度 */
function cellTrackExtra(cell) {
  if (!cell) return 0;
  if (cell.terrain === 'mountain') return CFG.mountainCostPerPx;
  if (cell.type === 'water') return CFG.riverCostPerPx;
  if (cell.type === 'school') return CFG.schoolCostPerPx;
  if (cell.type === 'medical') return CFG.medicalCostPerPx;
  return 0;
}
function polyCostDetail(pts) {
  let base = 0, extra = 0;
  const idx = cityCostIndex();
  for (let s = 1; s < pts.length; s++) {
    const a = pts[s - 1], b = pts[s];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= 0) continue;
    const n = Math.max(1, Math.ceil(d / 3));
    const step = d / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const cell = cellAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const lv = cell ? cellLandValue(cell) : 0.4;
      base += step * CFG.trackCostPerPx * idx * (0.86 + 0.36 * lv);    // 地价越高，轨道铺设越贵
      if (cell) extra += step * cellTrackExtra(cell) * idx * (0.9 + 0.25 * lv);
    }
  }
  return { base: base, extra: extra, total: base + extra };
}
function segCostDetail(a, b) {
  return polyCostDetail([a, b]);
}

/* ---------- 线路折线路径 ----------
   每条线：stations 是站 id 序列，bends 与「段」一一对应（普通线 n-1 段，环线 n 段），
   每段 bends[i] 是该段中间的弯折点 [{x,y}...]，路径 = 站A → 弯折点… → 站B */
function edgeCountOf(line) {
  const n = line.stations.length;
  return line.loop ? n : Math.max(0, n - 1);
}
function lineEdgePts(line, i) {
  return edgePtsOf(line.stations, line.bends, i);
}
/* 通用版：按站序 + 弯折数组取第 i 段的折线点（施工中的线路 / 待生效的改线也能用） */
function edgePtsOf(stations, bends, i) {
  const n = stations.length;
  if (n < 2) return null;
  const a = stationById(stations[i]);
  const b = stationById(stations[(i + 1) % n]);
  if (!a || !b) return null;
  const pts = [{ x: a.x, y: a.y }];
  const bd = (bends && bends[i]) || [];
  for (let k = 0; k < bd.length; k++) pts.push({ x: bd[k].x, y: bd[k].y });
  pts.push({ x: b.x, y: b.y });
  return pts;
}
function routePaths(stations, bends, loop) {
  const n = stations.length, ec = loop ? n : Math.max(0, n - 1);
  const out = [];
  for (let i = 0; i < ec; i++) {
    const pts = edgePtsOf(stations, bends, i);
    if (pts) out.push(pts);
  }
  return out;
}
function polyLen(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}
function edgeLen(line, i) {
  const pts = lineEdgePts(line, i);
  return pts ? polyLen(pts) : 0;
}
function edgeCostDetail(line, i) {
  const pts = lineEdgePts(line, i);
  return pts ? polyCostDetail(pts) : { base: 0, extra: 0, total: 0 };
}
function edgePointAt(line, i, t) {
  const pts = lineEdgePts(line, i);
  if (!pts) return null;
  const total = polyLen(pts);
  if (total <= 0) return { x: pts[0].x, y: pts[0].y, ang: 0, len: 0 };
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (target <= d || k === pts.length - 1) {
      const f = d > 0 ? Math.max(0, Math.min(1, target / d)) : 0;
      return {
        x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
        ang: Math.atan2(b.y - a.y, b.x - a.x), len: total
      };
    }
    target -= d;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y, ang: 0, len: total };
}

/* ---------- 重叠区段并行显示 ----------
   多条线路经过同一段轨道（几何完全相同，方向可相反）时，不再把线条画在同一条中心线上，
   而是按线路顺序分到并排的“车道”上。共线识别按“原子段”进行：先把所有线路折线的
   顶点（站点 / 拐点）投影到每条折线上，在投影点处把折线切成原子段，再按几何形状分组。
   这样即使两条线停站不同（如 1 号线站站停 A-B-C，2 号线跳站直达 A-C），只要走的是同一条
   直线 / 折线，重合部分仍能识别为共线并并排显示。 */
let _lanesCache = null, _lanesSig = '';
function _bendsSig(line) {
  let out = '';
  const b = line.bends || [];
  for (let i = 0; i < b.length; i++) {
    const e = b[i] || [];
    for (let k = 0; k < e.length; k++) out += Math.round(e[k].x * 5) + ',' + Math.round(e[k].y * 5) + ';';
    out += '/';
  }
  return out;
}
function _edgeCanon(pts) {
  const a = pts[0], b = pts[pts.length - 1];
  let rev;
  if (Math.abs(a.x - b.x) > 0.02) rev = a.x > b.x;
  else rev = a.y > b.y;
  const seq = rev ? pts.slice().reverse() : pts;
  let key = '';
  for (let i = 0; i < seq.length; i++) key += Math.round(seq[i].x * 2) + ',' + Math.round(seq[i].y * 2) + ';';
  return { key: key, rev: rev };
}
/* 折线各顶点的累计弧长 */
function _polyPrefix(pts) {
  const pre = [0];
  for (let i = 1; i < pts.length; i++) pre.push(pre[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return pre;
}
/* 取折线上弧长区间 [s0, s1] 的子折线（保留区间内的原始顶点） */
function _subPoly(pts, pre, s0, s1) {
  const at = (s) => {
    for (let i = 1; i < pts.length; i++) {
      if (s <= pre[i] + 1e-9) {
        const seg = pre[i] - pre[i - 1] || 1;
        const t = Math.max(0, Math.min(1, (s - pre[i - 1]) / seg));
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
      }
    }
    return pts[pts.length - 1];
  };
  const raw = [at(s0)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (pre[i] > s0 + 0.01 && pre[i] < s1 - 0.01) raw.push(pts[i]);
  }
  raw.push(at(s1));
  const out = [];
  for (const q of raw) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(q.x - l.x, q.y - l.y) > 0.01) out.push(q);
  }
  return out;
}
/* 用全局关键点（各线路折线顶点 / 站点）把一条折线切成若干原子段；关键点落在线上才切分
   返回 [{ pts, s0, s1 }]，s0 / s1 为原子段在该折线上的起止弧长 */
function _slicePolylineByPoints(pts, keyPts) {
  const pre = _polyPrefix(pts);
  const total = pre[pre.length - 1];
  if (!(total > 1)) return [{ pts: pts, s0: 0, s1: total || 0 }];
  const cuts = [0, total];
  for (let k = 0; k < keyPts.length; k++) {
    const P = keyPts[k];
    let bd = 1e9, bs = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1e-9) continue;
      let t = ((P.x - a.x) * dx + (P.y - a.y) * dy) / L2;
      if (t < -0.01 || t > 1.01) continue;
      t = Math.max(0, Math.min(1, t));
      const qx = a.x + dx * t, qy = a.y + dy * t;
      const d = Math.hypot(P.x - qx, P.y - qy);
      if (d < bd) { bd = d; bs = pre[i - 1] + Math.sqrt(L2) * t; }
    }
    if (bd <= 0.6 && bs > 0.5 && bs < total - 0.5) cuts.push(bs);
  }
  cuts.sort(function (a, b) { return a - b; });
  const uniq = [];
  for (const s of cuts) {
    if (!uniq.length || s - uniq[uniq.length - 1] > 0.4) uniq.push(s);
  }
  if (uniq[uniq.length - 1] < total - 0.01) uniq.push(total);
  else uniq[uniq.length - 1] = total;
  if (uniq.length <= 2) return [{ pts: pts, s0: 0, s1: total }];
  const out = [];
  for (let i = 1; i < uniq.length; i++) {
    const q = _subPoly(pts, pre, uniq[i - 1], uniq[i]);
    if (q.length >= 2) out.push({ pts: q, s0: uniq[i - 1], s1: uniq[i] });
  }
  return out.length ? out : [{ pts: pts, s0: 0, s1: total }];
}
/* 某条线路在共线原子段规范方向起点 A 一侧、离开共线段后的走向相对共线直线的侧向值（左正右负，单位约 px）。
   用来按真实几何左右顺序给并排车道排序，保证线路并排前后不交叉；
   进入 / 驶出车站常带一段与共线方向重合的引线，所以要沿线路向外走到第一个明显偏离共线的折点 / 站点；
   A 端是线路端头时退回看 B 端，仍无信息则返回 0（保持原顺序）。 */
function _laneMemberSide(line, m, A, dx, dy) {
  const atom = m.atom, ec = edgeCountOf(line);
  const L = Math.hypot(dx, dy) || 1;
  const sideOf = function (q) { return ((q.x - A.x) * dy - (q.y - A.y) * dx) / L; };
  // 沿线路从 (ei, s) 出发按 dir 方向向外走，依次取经过的折点 / 站点（近 → 远，可跨 edge、环线绕行）
  const walk = function (ei, s, dir) {
    const out = [];
    let idx = ei, ss = s, guard = 0;
    while (idx >= 0 && idx < ec && guard++ < 4 && out.length < 12) {
      const ep = lineEdgePts(line, idx);
      if (!ep) break;
      const pr = _polyPrefix(ep);
      if (dir > 0) {
        for (let i = 0; i < ep.length; i++) if (pr[i] > ss + 0.05) out.push(ep[i]);
        idx++; ss = 0;
      } else {
        for (let i = ep.length - 1; i >= 0; i--) if (pr[i] < ss - 0.05) out.push(ep[i]);
        idx--; ss = 1e9;
      }
      if (idx >= ec) idx = line.loop ? 0 : -1;
      else if (idx < 0) idx = line.loop ? ec - 1 : -1;
    }
    return out;
  };
  const firstSide = function (list) {
    for (let i = 0; i < list.length; i++) {
      const v = sideOf(list[i]);
      if (Math.abs(v) > 0.8) return v;     // 明显偏离共线方向才算数
    }
    return 0;
  };
  // 规范起点 A 对应原子段的哪一端：同向 = 起点 s0（向前看之前的路），反向 = 终点 s1（向后看之后的路）
  let v = m.rev ? firstSide(walk(m.ei, atom.s1, 1)) : firstSide(walk(m.ei, atom.s0, -1));
  if (!v) v = m.rev ? firstSide(walk(m.ei, atom.s0, -1)) : firstSide(walk(m.ei, atom.s1, 1));
  return v;
}
/* 返回 { lineId: [ 每段原子数组: [{ pts, off, rev, key }] ] }，off 为相对该线行进方向左侧的偏移(px) */
function lineLanes() {
  const flow = S.layer === 'flow';
  let sig = (flow ? 'F' : 'M') + '|';
  for (let li = 0; li < S.lines.length; li++) {
    const l = S.lines[li];
    sig += l.id + ':' + (flow ? Math.round(flowWidth(l) * 10) : 0) + ':' + l.stations.join(',') + ':' + (l.loop ? 1 : 0) + ':' + _bendsSig(l);
    // 站点坐标变化（地图重排）也会改变折线几何，必须让缓存失效
    for (let si = 0; si < l.stations.length; si++) {
      const st = stationById(l.stations[si]);
      sig += ',' + (st ? Math.round(st.x * 2) + '.' + Math.round(st.y * 2) : 'x');
    }
    sig += '#';
  }
  if (_lanesCache && sig === _lanesSig) return _lanesCache;

  // 1) 收集所有线路折线的顶点作为切分关键点
  const keyPts = [], seenK = new Set();
  for (let li = 0; li < S.lines.length; li++) {
    const line = S.lines[li];
    if (line.stations.length < 2) continue;
    const ec = edgeCountOf(line);
    for (let ei = 0; ei < ec; ei++) {
      const pts = lineEdgePts(line, ei);
      if (!pts) continue;
      for (let k = 0; k < pts.length; k++) {
        const q = pts[k];
        const kk = Math.round(q.x * 2) + ',' + Math.round(q.y * 2);
        if (seenK.has(kk)) continue;
        seenK.add(kk);
        keyPts.push(q);
      }
    }
  }

  // 2) 每条边切成原子段，并按几何形状规范化分组（反向路径归为同一组）
  const laneData = {};
  const groups = new Map();
  for (let li = 0; li < S.lines.length; li++) {
    const line = S.lines[li];
    if (line.stations.length < 2) continue;
    const ec = edgeCountOf(line);
    const per = [];
    laneData[line.id] = per;
    for (let ei = 0; ei < ec; ei++) {
      const pts = lineEdgePts(line, ei);
      if (!pts || pts.length < 2) { per[ei] = []; continue; }
      const slices = _slicePolylineByPoints(pts, keyPts);
      const atoms = [];
      for (let ai = 0; ai < slices.length; ai++) {
        const sl = slices[ai];
        const sp = sl && sl.pts;
        if (!sp || sp.length < 2) continue;
        const ck = _edgeCanon(sp);
        const atom = { pts: sp, off: 0, rev: ck.rev, key: ck.key, s0: sl.s0, s1: sl.s1 };
        atoms.push(atom);
        let g = groups.get(ck.key);
        if (!g) { g = []; groups.set(ck.key, g); }
        g.push({ line: line, atom: atom, rev: ck.rev, ei: ei });
      }
      per[ei] = atoms;
    }
  }

  // 3) 每个原子段组内：按线路去重，并按几何左右侧向（而不是线路先后顺序）分配并排车道
  const gap = flow ? 2.2 : 1.6;
  for (const members of groups.values()) {
    const memberLines = [], posOf = new Map(), firstMember = new Map();
    for (let k = 0; k < members.length; k++) {
      const m = members[k], ln = m.line;
      if (posOf.has(ln.id)) continue;
      posOf.set(ln.id, memberLines.length);
      firstMember.set(ln.id, m);
      memberLines.push(ln);
    }
    const n = memberLines.length;
    if (n <= 1) continue;
    // 以原子段组的规范方向（西→东 / 北→南）为 A→B，比较每条线在 A 端（或退回 B 端）离开共线段后的走向
    // 位于几何右侧（侧值小）的线排前面、分到负向车道；左侧的排后面、分到正向车道
    // 这样线路在共线段两端汇入 / 分叉时的左右次序一致，不会交叉
    const rep = firstMember.get(memberLines[0].id).atom;
    const cp = rep.rev ? rep.pts.slice().reverse() : rep.pts;
    const A = cp[0], B = cp[cp.length - 1];
    const ddx = B.x - A.x, ddy = B.y - A.y;
    const sideOf = new Map();
    for (let k = 0; k < memberLines.length; k++) {
      const ln = memberLines[k];
      sideOf.set(ln.id, _laneMemberSide(ln, firstMember.get(ln.id), A, ddx, ddy));
    }
    memberLines.sort(function (a, b) {
      const d = sideOf.get(a.id) - sideOf.get(b.id);
      if (Math.abs(d) > 0.01) return d;
      return posOf.get(a.id) - posOf.get(b.id);     // 侧向无法区分时保持线路顺序
    });
    const widths = [];
    let total = gap * (n - 1);
    for (let k = 0; k < n; k++) {
      const w = flow ? flowWidth(memberLines[k]) : 7;
      widths.push(w); total += w;
    }
    let cursor = -total / 2;
    const centerOf = new Map();
    for (let k = 0; k < n; k++) {
      centerOf.set(memberLines[k].id, cursor + widths[k] / 2);
      cursor += widths[k] + gap;
    }
    for (let k = 0; k < members.length; k++) {
      const m = members[k];
      // center 为沿规范方向左侧的物理偏移：同向线直接使用，反向线取反，物理上仍占同一个固定车道
      m.atom.off = centerOf.get(m.line.id) * (m.rev ? -1 : 1);
    }
  }
  _lanesSig = sig;
  _lanesCache = laneData;
  return laneData;
}
function lineEdgeLane(line, ei) {
  const lanes = lineLanes();
  const arr = line && lanes[line.id];
  const atoms = arr && arr[ei];
  if (!atoms || !atoms.length) return 0;
  for (let i = 0; i < atoms.length; i++) if (atoms[i].off) return atoms[i].off;
  return 0;
}
/* 某段轨道上指定位置（原始未偏移坐标）处的车道偏移：用于列车按所在区段对齐车道 */
function lineEdgeLaneAt(line, ei, p) {
  const lanes = lineLanes();
  const arr = line && lanes[line.id];
  const atoms = arr && arr[ei];
  if (!atoms || !atoms.length) return 0;
  if (atoms.length === 1) return atoms[0].off || 0;
  let best = null, bd = 1e9;
  for (let a = 0; a < atoms.length; a++) {
    const ap = atoms[a].pts;
    for (let k = 1; k < ap.length; k++) {
      const A = ap[k - 1], B = ap[k];
      const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
      let t = L2 > 1e-9 ? ((p.x - A.x) * dx + (p.y - A.y) * dy) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(p.x - (A.x + dx * t), p.y - (A.y + dy * t));
      if (d < bd) { bd = d; best = atoms[a]; }
    }
  }
  return best && bd < 1.5 ? (best.off || 0) : 0;
}
/* 折线向左侧（行进方向）平移 off 像素；拐角按斜接（miter）保持等距 */
function offsetPolyline(pts, off) {
  if (!off || !pts || pts.length < 2) return pts;
  const n = pts.length;
  const sn = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y;
    const L = Math.hypot(dx, dy) || 1;
    sn.push({ x: dy / L, y: -dx / L });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    let nx, ny, k = 1;
    if (i === 0) { nx = sn[0].x; ny = sn[0].y; }
    else if (i === n - 1) { nx = sn[n - 2].x; ny = sn[n - 2].y; }
    else {
      const a = sn[i - 1], b = sn[i];
      nx = a.x + b.x; ny = a.y + b.y;
      const L = Math.hypot(nx, ny);
      if (L < 1e-5) { nx = a.x; ny = a.y; }
      else {
        nx /= L; ny /= L;
        const dot = nx * a.x + ny * a.y;
        k = 1 / Math.max(0.55, dot);
      }
    }
    out.push({ x: pts[i].x + nx * off * k, y: pts[i].y + ny * off * k });
  }
  return out;
}
/* 绘制 / 命中统一入口：该段若与别的线路重叠，返回按原子段各自并排后的折线 */
function lineEdgeOffsetPts(line, ei) {
  const pts = lineEdgePts(line, ei);
  if (!pts) return null;
  const lanes = lineLanes();
  const arr = line && lanes[line.id];
  const atoms = arr && arr[ei];
  if (!atoms || !atoms.length) return pts;
  let any = false;
  for (let i = 0; i < atoms.length; i++) if (atoms[i].off) { any = true; break; }
  if (!any) return pts;
  if (atoms.length === 1) return offsetPolyline(atoms[0].pts, atoms[0].off);
  const out = [];
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    const q = a.off ? offsetPolyline(a.pts, a.off) : a.pts;
    for (let k = 0; k < q.length; k++) {
      const p = q[k], last = out[out.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.01) continue;
      out.push({ x: p.x, y: p.y });
    }
  }
  return out.length >= 2 ? out : pts;
}

function lineCost(ids, loop) {
  let c = 0;
  for (let i = 1; i < ids.length; i++) {
    const a = stationById(ids[i - 1]), b = stationById(ids[i]);
    if (!a || !b) continue;
    c += segCostDetail(a, b).total;
  }
  if (loop && ids.length >= 3) {
    const a = stationById(ids[ids.length - 1]), b = stationById(ids[0]);
    if (a && b) c += segCostDetail(a, b).total;
  }
  return Math.round(c);
}
function lineLength(line) {
  const ec = edgeCountOf(line);
  let c = 0;
  for (let i = 0; i < ec; i++) c += edgeLen(line, i);
  return c;
}

function legUsesLine(p, lineId) {
  if (!p.legs) return false;
  for (let i = p.legIndex; i < p.legs.length; i++) if (p.legs[i].lineId === lineId) return true;
  return false;
}

/* 清掉所有行程依赖这条线的乘客（候车的从队列摘，乘车的从车厢摘） */
function purgeLinePassengers(line) {
  for (const st of S.stations) {
    const q = st.queue;
    for (let i = q.length - 1; i >= 0; i--) {
      if (legUsesLine(q[i], line.id)) { releasePassenger(q.splice(i, 1)[0]); }
    }
  }
  for (const tr of line.trains) {
    for (let i = 0; i < tr.passengers.length; i++) releasePassenger(tr.passengers[i]);
    tr.passengers.length = 0;
  }
  line.trains.length = 0;
}

function deleteLine(line) {
  purgeLinePassengers(line);
  S.lines.splice(S.lines.indexOf(line), 1);
  if (S.drawing && S.drawing.editLineId === line.id) {
    // 正在基于这条线画延长 / 改线：把它按普通草稿处理，取消时只退草稿已付的钱
    S.drawing.editLineId = null;
    S.drawing.mode = 'new';
  }
  bumpNetwork();
  const refund = Math.round((line.spent + (line.pending ? (line.pending.cost || 0) : 0) + (line.upSpent || 0)) * CFG.refundRate);
  S.money += refund;
  toast('已拆除线路，返还 ¥' + refund.toLocaleString());
  renderLineList();
}

/* 线路配色：优先挑一条还没被占用的颜色（拆段后两条线路不会同色） */
function nextLineColor() {
  const used = new Set();
  for (const l of S.lines) used.add(l.color);
  for (const c of LINE_COLORS) if (!used.has(c)) return c;
  return LINE_COLORS[S.lines.length % LINE_COLORS.length];
}

/* 按指定列车数重建一条线路的车队（拆除 / 拆段后用）：
   · 车上乘客先下车（释放），列车按新线路重新投放，避免旧下标 / 旧区段错位
   · extraTrains 反推成「现有列车数 - 线路基础列车数」，不会凭空多送或少掉列车；
     负数表示这条线保留的列车少于基础编制，之后花钱加车时仍按正常价格逐列补回 */
function setLineTrainCount(line, count) {
  for (let i = 0; i < line.trains.length; i++) {
    const tr = line.trains[i];
    for (let k = 0; k < tr.passengers.length; k++) releasePassenger(tr.passengers[k]);
    tr.passengers.length = 0;
  }
  line.trains.length = 0;
  if (count > 0) {
    line.extraTrains = count - lineBaseTrains(line);
    if (lineLive(line)) syncTrains(line);
  } else if (lineLive(line)) {
    line.extraTrains = 0;
    syncTrains(line);       // 拆出的新线起初没有任何列车（原线本来也没车）：按基础编制投放
  }
}

/* 线网拓扑变化（拆段 / 拆环）后，给当前在站台候车、且后续行程依赖这些线路的乘客重新寻路：
   能到达就换成新路径（从当前站重新排 legs，legIndex 归零），到不了就按未服务流失，
   避免继续拿着旧站序下标在站台等一条已经改道 / 缩短的线路 */
function replanWaitingAfterNetworkChange(affectedIds) {
  if (!affectedIds || !affectedIds.size) return;
  for (const st of S.stations) {
    const q = st.queue;
    if (!q || !q.length) continue;
    let w = 0;
    for (let i = 0; i < q.length; i++) {
      const p = q[i];
      let hit = false;
      if (p.legs) {
        for (let k = p.legIndex || 0; k < p.legs.length; k++) {
          if (affectedIds.has(p.legs[k].lineId)) { hit = true; break; }
        }
      }
      if (!hit) { q[w++] = p; continue; }
      const res = planRoute(st.id, p.destStation);
      if (res) {
        p.legs = res.legs;
        p.legIndex = 0;
        p.routeVer = S.netVersion;
        p.state = 'wait';
        p.station = st.id;
        p.train = null;
        q[w++] = p;
      } else {
        p.legs = null;
        p.legIndex = 0;
        turnAwayPassenger(p, st);
        S.passengers.push(p);
      }
    }
    q.length = w;
  }
}

/* 拆除工具：拆掉一段轨道（而不是整条线路）
   · 非环线：只能拆两端的端点段（线路缩短，端点站从线路中移出）；中间段不允许拆
   · 环线：任意一段都能拆，拆掉后环线断开，按原环序排成一条普通线路
   · 只有 1 段的两站线：拆掉即整条线路拆除；在建新线点击也按整条取消
   退款只退「这一段」按已付造价占比折算的金额；线路升级（股道 / 降噪 / 增购列车）保留在线路上 */
function removeLineSegment(line, ei) {
  if (!line) return false;
  if (line.build) { deleteLine(line); return true; }          // 在建新线：整条取消（全额退款）
  if (line.pending) { toast('该线路改线 / 延长工程在建，完工后再拆除轨道段'); return false; }
  const n = line.stations.length;
  const ec = edgeCountOf(line);
  if (n < 2 || ei < 0 || ei >= ec) return false;
  if (S.drawing && S.drawing.editLineId === line.id) { toast('正在基于这条线路画线，请先完成或取消'); return false; }
  if (!line.loop && n === 2) { deleteLine(line); return true; }   // 整条线只剩这一段：等同整条拆除
  if (!line.loop && ei !== 0 && ei !== ec - 1) {
    toast('非环线不能拆中间段：只能从线路两端逐段拆除');
    return false;
  }

  const liNo = S.lines.indexOf(line) + 1;
  const stA = stationById(line.stations[ei]);
  const stB = stationById(line.stations[(ei + 1) % n]);
  const segName = (stA && stA.name ? stA.name : '站') + '—' + (stB && stB.name ? stB.name : '站');

  // 这一段占整条线已付造价的比例（按各段几何造价比分摊）
  const geom = [];
  let geomTotal = 0;
  for (let i = 0; i < ec; i++) { const c = edgeCostDetail(line, i).total || 0; geom.push(c); geomTotal += c; }
  const segGeom = geom[ei] || 0;
  const paidShare = geomTotal > 0 ? (line.spent || 0) * segGeom / geomTotal : (line.spent || 0) / Math.max(1, ec);
  const refund = Math.round(Math.max(0, paidShare) * CFG.refundRate);
  const remainingSpent = Math.max(0, (line.spent || 0) - paidShare);

  const stOld = line.stations.slice();
  const bOld = [];
  for (let i = 0; i < ec; i++) bOld.push((line.bends && line.bends[i] ? line.bends[i] : []).map(function (q) { return { x: q.x, y: q.y }; }));

  const oldTrains = line.trains.length;
  let keepSt, keepB, msg = '';
  if (line.loop) {
    // 环线断开：从被拆段的后一站开始按原环序排成普通线
    keepSt = []; keepB = [];
    for (let k = 0; k < n; k++) keepSt.push(stOld[(ei + 1 + k) % n]);
    for (let k = 0; k < n - 1; k++) keepB.push(bOld[(ei + 1 + k) % n]);
    line.loop = false;
    msg = '已拆除 ' + liNo + ' 号线 ' + segName + ' 段：环线断开为普通线（' + keepSt.length + ' 站），返还 ¥' + refund.toLocaleString();
  } else {
    if (ei === 0) { keepSt = stOld.slice(1); keepB = bOld.slice(1); }
    else { keepSt = stOld.slice(0, n - 1); keepB = bOld.slice(0, ec - 1); }
    msg = '已拆除 ' + liNo + ' 号线 ' + segName + ' 段：线路缩短为 ' + keepSt.length + ' 站，返还 ¥' + refund.toLocaleString();
  }

  line.stations = keepSt;
  line.bends = keepB;
  line.spent = remainingSpent;
  line.index = Object.create(null);
  for (let i = 0; i < line.stations.length; i++) line.index[line.stations[i]] = i;

  setLineTrainCount(line, oldTrains);
  S.money += refund;
  bumpNetwork();
  replanWaitingAfterNetworkChange(new Set([line.id]));

  toast(msg);
  renderLineList();
  updateUI();
  refreshInbox();
  return true;
}

/* 车站是否被任何线路占用（含施工中的新线、等待切换的改线设计） */
function stationBusy(id) {
  for (const line of S.lines) {
    if (line.stations.indexOf(id) >= 0) return line;
    if (line.pending && line.pending.stations.indexOf(id) >= 0) return line;
  }
  return null;
}

function deleteStation(st) {
  if (S.drawing && S.drawing.points.indexOf(st.id) >= 0) { toast('该车站正在画线中，请先完成或取消'); return; }
  if (stationBusy(st.id)) { toast('该车站仍被线路使用：请先用拆除工具从线路两端逐段拆除轨道，直到该站不再被线路使用'); return; }
  if (st.cell) {
    const a = st.cell.stations;
    const di = a.indexOf(st);
    if (di >= 0) a.splice(di, 1);
    st.cell = null;
  }
  S.stations.splice(S.stations.indexOf(st), 1);
  bumpNetwork();
  const refund = Math.round((st.spent + (st.upSpent || 0)) * CFG.refundRate);
  S.money += refund;
  toast('已拆除车站' + (st.name ? '「' + st.name + '」' : '') + '，返还 ¥' + refund.toLocaleString());
}

/* ============================================================
   施工工期：车站 / 新建线路 / 改线工程
   ------------------------------------------------------------
   · 建站与铺轨都要时间；轨道工期按里程累计，线路越长工期越久
   · 新建线路：施工期间不接入线网；建成通车后才载客
   · 改线（延长或重设计某一段）：旧线路继续照常运营，新线建成后才切换
============================================================ */
function hasConstruction() {
  for (const st of S.stations) if (st.state === 'building' || st.expand) return true;
  for (const l of S.lines) if (l.build || l.pending || l.upNoise || l.upTrack || l.upCar) return true;
  return false;
}

function applyLinePending(line) {
  const p = line.pending;
  if (!p) return;
  line.pending = null;
  if (!p.keep) purgeLinePassengers(line);
  line.stations = p.stations;
  line.bends = p.bends;
  line.loop = !!p.loop;
  line.spent += p.cost || 0;
  line.index = Object.create(null);
  for (let i = 0; i < line.stations.length; i++) line.index[line.stations[i]] = i;
}

function updateConstruction(gm) {
  if (gm <= 0) return;
  if (!hasConstruction()) return;

  const wasLive = new Set();
  for (const l of S.lines) if (lineLive(l)) wasLive.add(l.id);

  let opened = 0;
  for (const st of S.stations) {
    if (st.state !== 'building') continue;
    st.buildLeft -= gm;
    if (st.buildLeft <= 0) { st.buildLeft = 0; st.state = 'open'; opened++; }
  }
  const doneEdit = [];
  const doneUp = [];
  for (const st of S.stations) {
    if (!st.expand) continue;
    st.expand.left -= gm;
    if (st.expand.left <= 0) {
      st.expand = null;
      st.capLv = Math.min(2, (st.capLv || 0) + 1);
      // 容量变大后，按新容量折算已记录的高峰候车量，意见箱反馈随之缓解
      st.peakDay = (st.peakDay || 0) * 0.55; st.peakYest = (st.peakYest || 0) * 0.55;
      doneUp.push('车站扩建完工：候车容量提升至 ' + stationCap(st) + ' 人');
    }
  }
  for (const line of S.lines) {
    const li = S.lines.indexOf(line) + 1;
    if (line.build) {
      line.build.left -= gm;
      if (line.build.left <= 0) line.build = null;
    }
    if (line.pending) {
      if (line.pending.left > 0) line.pending.left -= gm;
      if (line.pending.left <= 0) {
        line.pending.left = 0;
        // 新线经过的车站必须都建成，才切换（否则旧线会因为新站未启用而停运）
        let ready = true;
        for (const sid of line.pending.stations) {
          const st = stationById(sid);
          if (!st || st.state !== 'open') { ready = false; break; }
        }
        if (ready) { applyLinePending(line); doneEdit.push(line); }
      }
    }
    if (line.upNoise) {
      line.upNoise.left -= gm;
      if (line.upNoise.left <= 0) {
        line.upNoise = null;
        line.noiseLv = Math.min(2, (line.noiseLv || 0) + 1);
        doneUp.push(li + ' 号线' + (line.noiseLv >= 2 ? '全封闭声屏障' : '低噪声线路改造') + '完工（降噪 Lv.' + line.noiseLv + '）');
      }
    }
    if (line.upTrack) {
      line.upTrack.left -= gm;
      if (line.upTrack.left <= 0) {
        line.upTrack = null;
        line.trackLv = Math.min(2, (line.trackLv || 0) + 1);
        line.peakDay = (line.peakDay || 0) * 0.6; line.peakYest = (line.peakYest || 0) * 0.6;
        doneUp.push(li + ' 号线股道扩建完工（可容纳列车 ' + lineTrainLimit(line) + ' 列 · 单列容量 ' + lineTrainCap(line) + ' 人）');
      }
    }
    if (line.upCar) {
      line.upCar.left -= gm;
      if (line.upCar.left <= 0) {
        line.upCar = null;
        line.carLv = Math.min(2, (line.carLv || 0) + 1);
        line.peakDay = (line.peakDay || 0) * 0.6; line.peakYest = (line.peakYest || 0) * 0.6;
        doneUp.push(li + ' 号线车厢升级完工（全列 ' + lineCarCount(line) + ' 节 · 单列容量 ' + lineTrainCap(line) + ' 人，仅本线生效）');
      }
    }
  }
  const newLive = [];
  for (const line of S.lines) if (lineLive(line) && !wasLive.has(line.id)) newLive.push(line);
  if (!opened && !newLive.length && !doneEdit.length && !doneUp.length) return;

  if (opened || newLive.length || doneEdit.length) {
    bumpNetwork();
    for (const line of newLive) syncTrains(line);
    for (const line of doneEdit) if (lineLive(line)) syncTrains(line);
  }
  renderLineList();
  updateSatisfaction();
  refreshInbox();

  const parts = [];
  if (newLive.length) parts.push(newLive.map(l => (S.lines.indexOf(l) + 1) + ' 号线').join('、') + ' 建成通车');
  if (doneEdit.length) parts.push(doneEdit.map(l => (S.lines.indexOf(l) + 1) + ' 号线').join('、') + ' 改线完工：新线投运、旧线停运');
  if (opened && !newLive.length && !doneEdit.length) parts.push(opened + ' 座车站建成启用');
  for (const t of doneUp) parts.push(t);
  if (parts.length) toast(parts.join(' · '));
}

/* ============================================================
   地铁升级：站台容量 / 增购列车 / 扩建股道 / 升级车厢 / 低噪声线路
   ------------------------------------------------------------
   · 车站有候车容量（人）：候车人数超过容量后满意度会被明显拉低，可扩建车站提升容量
   · 站台候车队列最多为容量 + 5 人：满员后新到站的乘客无法进站，直接流失（计入未服务、不计票款）；
     但列车下来换乘的中转乘客不受容量限制，满员时仍可进站继续换乘
   · 每条线路有列车数上限（股道决定）：增购列车 +1 列，扩建股道 +2 列上限并提高单列容量
   · 升级车厢仅对当前线路生效：每列固定 4 节车厢，全线共「列车数 × 4」节；造价与工期随车厢总数增加
   · 噪音扰民只来自敏感设施：轨道紧邻学校（学校本体或周围 8 格）或从医院下方穿过；
     普通住宅 / 商业不再因线路路过而投诉，玩家可以改线绕开学校、医院
   · 低噪声改造按倍率降低该线路对学校 / 医院的噪音干扰
   · 改造工程不影响运营，完工后才生效
============================================================ */
function stationCap(st) {
  const lv = Math.max(0, Math.min(2, st.capLv || 0));
  return Math.round(CFG.stationCap * CFG.stationCapMul[lv]);
}
/* 统计车站候车队列中的中转乘客数（已完成至少一段乘车、在此等下一段车） */
function stationTransferWait(st) {
  const q = st && st.queue;
  if (!q) return 0;
  let n = 0;
  for (let i = 0; i < q.length; i++) if (q[i].legIndex > 0) n++;
  return n;
}

/* 站台候车队列建造/上限说明 */
function stationQueueLimit(st) {
  return stationCap(st) + CFG.stationQueueSlack;
}
function stationExpandCost(st) {
  const lv = st.capLv || 0;
  const lvPrice = st.cell ? cellLandValue(st.cell) : 0.55;
  return Math.round((CFG.stationExpandBase + CFG.stationExpandStep * lv) * cityCostIndex() * (0.72 + 0.56 * lvPrice) / 100) * 100;
}
function lineBaseTrains(line) {
  return Math.max(1, Math.min(4, Math.round(lineLength(line) / 280)));
}
function lineTrainLimit(line) {
  return lineBaseTrains(line) + 1 + 2 * (line.trackLv || 0);
}
function lineTrainCap(line) {
  return Math.round(CFG.trainCapacity * (1 + 0.35 * (line.trackLv || 0)) * CFG.carCapMul[Math.max(0, Math.min(2, line.carLv || 0))]);
}
function lineDesiredTrains(line) {
  return Math.min(lineTrainLimit(line), lineBaseTrains(line) + (line.extraTrains || 0));
}
/* 本线车厢总数 = 列车数 × 每列固定车厢数（车厢升级按此计价 / 维保） */
function lineCarCount(line) {
  if (!line) return CFG.carsPerTrain;
  const trains = lineLive(line) ? Math.max(1, line.trains.length) : Math.max(1, lineDesiredTrains(line));
  return trains * CFG.carsPerTrain;
}
function lineNoiseMul(line) {
  return CFG.noiseMul[Math.max(0, Math.min(CFG.noiseMul.length - 1, line.noiseLv || 0))];
}
function lineNoiseCost(line) {
  const lv = line.noiseLv || 0;
  return Math.round((CFG.noiseUpgradeBase + lineLength(line) * CFG.noiseUpgradePerPx) * Math.pow(1.6, lv) * cityCostIndex() / 100) * 100;
}
function lineNoiseMin(line) {
  return Math.round((CFG.noiseUpgradeMin + lineLength(line) * 0.8) * ((line.noiseLv || 0) ? 1.35 : 1));
}
function lineTrackCost(line) {
  const lv = line.trackLv || 0;
  return Math.round((CFG.trackUpgradeBase + lineLength(line) * CFG.trackUpgradePerPx) * Math.pow(1.6, lv) * cityCostIndex() / 100) * 100;
}
function lineTrackMin(line) {
  return Math.round((CFG.trackUpgradeMin + lineLength(line) * 0.8) * ((line.trackLv || 0) ? 1.35 : 1));
}
/* 车厢升级：只对当前线路生效；造价与工期随本线「车厢总数 = 列车数 × 每列 4 节」增加 */
function lineCarCost(line) {
  const lv = line.carLv || 0;
  return Math.round((CFG.carUpgradeBase + CFG.carUpgradePerCar * lineCarCount(line)) * Math.pow(1.55, lv) * cityCostIndex() / 100) * 100;
}
function lineCarMin(line) {
  const lv = line.carLv || 0;
  return Math.round((CFG.carUpgradeMinBase + CFG.carUpgradeMinPerCar * lineCarCount(line)) * (lv ? 1.3 : 1));
}
function trainBuyCost() { return Math.round(CFG.trainCost * cityCostIndex() / 100) * 100; }

/* 扩建车站（+1 级站台，提升候车容量；施工期间照常运营） */
function expandStation(st) {
  if (!st || st.state !== 'open') { toast('车站建成启用后才能扩建'); return false; }
  if ((st.capLv || 0) >= 2) { toast('该车站站台已达最大规模'); return false; }
  if (st.expand) { toast('该车站正在扩建中'); return false; }
  const cost = stationExpandCost(st);
  if (!canAfford(cost)) { toast('资金不足，扩建车站需要 ¥' + cost.toLocaleString()); return false; }
  S.money -= cost;
  st.upSpent = (st.upSpent || 0) + cost;
  st.expand = { total: CFG.stationExpandMin, left: CFG.stationExpandMin };
  toast('车站开始扩建（¥' + cost.toLocaleString() + ' · 工期约 ' + fmtDur(CFG.stationExpandMin) + '）：站台容量将提升至 ' + stationCap({ capLv: (st.capLv || 0) + 1 }) + ' 人（最多候车 ' + stationQueueLimit({ capLv: (st.capLv || 0) + 1 }) + ' 人），施工期间照常运营');
  updateUI(); renderLineList(); refreshInbox();
  return true;
}

/* 增购一列车（立即投运；每日运营费随列车数增加） */
function buyTrain(line) {
  if (!line) return false;
  if (!lineLive(line)) { toast('线路通车后才能增购列车'); return false; }
  const li = S.lines.indexOf(line) + 1;
  if (lineDesiredTrains(line) >= lineTrainLimit(line)) {
    if ((line.trackLv || 0) < 2) toast(li + ' 号线股道已满（列车上限 ' + lineTrainLimit(line) + ' 列）：先扩建股道才能继续加车');
    else toast(li + ' 号线股道与编组均已达上限');
    return false;
  }
  const cost = trainBuyCost();
  if (!canAfford(cost)) { toast('资金不足，增购一列车需要 ¥' + cost.toLocaleString()); return false; }
  S.money -= cost;
  line.extraTrains = (line.extraTrains || 0) + 1;
  syncTrains(line);
  line.peakDay = (line.peakDay || 0) * 0.6; line.peakYest = (line.peakYest || 0) * 0.6;
  toast('已为 ' + li + ' 号线增购 1 列车（¥' + cost.toLocaleString() + '）：现有 ' + line.trains.length + ' / ' + lineTrainLimit(line) + ' 列，每日运营费相应增加');
  updateSatisfaction(); updateUI(); renderLineList(); refreshInbox();
  return true;
}

/* 扩建线路股道：可容纳更多列车（+2 列上限）并提高单列编组容量（+35%） */
function upgradeTrack(line) {
  if (!line) return false;
  if (!lineLive(line)) { toast('线路通车后才能扩建股道'); return false; }
  if ((line.trackLv || 0) >= 2) { toast('该线路股道已达最大规模'); return false; }
  if (line.upTrack) { toast('该线路股道正在扩建中'); return false; }
  const li = S.lines.indexOf(line) + 1;
  const cost = lineTrackCost(line);
  if (!canAfford(cost)) { toast('资金不足，扩建股道需要 ¥' + cost.toLocaleString()); return false; }
  const mins = lineTrackMin(line);
  S.money -= cost;
  line.upSpent = (line.upSpent || 0) + cost;
  line.upTrack = { total: mins, left: mins };
  toast(li + ' 号线开始扩建股道（¥' + cost.toLocaleString() + ' · 工期约 ' + fmtDur(mins) + '）：完工后可容纳 ' + (lineTrainLimit(line) + 2) + ' 列车、单列容量 ' + Math.round(CFG.trainCapacity * (1 + 0.35 * ((line.trackLv || 0) + 1))) + ' 人，期间照常运营');
  updateUI(); renderLineList(); refreshInbox();
  return true;
}

/* 升级车厢：仅提升本线各列车的单列编组容量（不影响其他线路）；造价与工期按本线车厢总数计算 */
function upgradeCar(line) {
  if (!line) return false;
  if (!lineLive(line)) { toast('线路通车后才能升级车厢'); return false; }
  if ((line.carLv || 0) >= 2) { toast('该线路车厢已达最大规格'); return false; }
  if (line.upCar) { toast('该线路车厢正在升级中'); return false; }
  const li = S.lines.indexOf(line) + 1;
  const cost = lineCarCost(line);
  if (!canAfford(cost)) { toast('资金不足，升级车厢需要 ¥' + cost.toLocaleString()); return false; }
  const mins = lineCarMin(line);
  const cars = lineCarCount(line);
  const nextCap = lineTrainCap({ trackLv: line.trackLv, carLv: (line.carLv || 0) + 1 });
  S.money -= cost;
  line.upSpent = (line.upSpent || 0) + cost;
  line.upCar = { total: mins, left: mins };
  toast(li + ' 号线开始升级车厢（¥' + cost.toLocaleString() + ' · 工期约 ' + fmtDur(mins) + '）：全列 ' + cars + ' 节车厢扩容，单列容量 ' + lineTrainCap(line) + ' → ' + nextCap + ' 人（仅本线生效），期间照常运营');
  updateUI(); renderLineList(); refreshInbox();
  return true;
}

/* 低噪声线路改造：降低该线对紧邻学校、医院下方轨道的噪音干扰 */
function upgradeNoise(line) {
  if (!line) return false;
  if (!lineLive(line)) { toast('线路通车后才能做降噪改造'); return false; }
  if ((line.noiseLv || 0) >= 2) { toast('该线路已完成全封闭声屏障改造'); return false; }
  if (line.upNoise) { toast('该线路正在降噪改造中'); return false; }
  const li = S.lines.indexOf(line) + 1;
  const cost = lineNoiseCost(line);
  if (!canAfford(cost)) { toast('资金不足，降噪改造需要 ¥' + cost.toLocaleString()); return false; }
  const mins = lineNoiseMin(line);
  S.money -= cost;
  line.upSpent = (line.upSpent || 0) + cost;
  line.upNoise = { total: mins, left: mins };
  const nextLv = (line.noiseLv || 0) + 1;
  toast(li + ' 号线开始' + (nextLv >= 2 ? '全封闭声屏障' : '低噪声线路') + '改造（¥' + cost.toLocaleString() + ' · 工期约 ' + fmtDur(mins) + '）：学校 / 医院噪音干扰将降至原来的 ' + Math.round(CFG.noiseMul[nextLv] * 100) + '%，期间照常运营');
  updateUI(); renderLineList(); refreshInbox();
  return true;
}

/* ============================================================
   列车
============================================================ */
function syncTrains(line) {
  const n = line.stations.length;
  if (n < 2) return;
  const want = lineDesiredTrains(line);
  while (line.trains.length < want) {
    const spans = line.loop ? n : n - 1;       // 环线有 n 段，普通线有 n-1 段
    const k = line.trains.length;
    line.trains.push({
      lineId: line.id,
      idx: line.loop ? (k * 2) % spans : k % spans,
      dir: line.loop && k % 2 === 1 ? -1 : 1,  // 环线列车顺时针/逆时针交替发车
      t: 0,
      state: 'dwell',
      dwell: 0.4 + Math.random() * 0.8,
      passengers: []
    });
  }
}

function updateTrains(dt) {
  for (const line of S.lines) {
    if (!lineLive(line)) continue;
    const n = line.stations.length;
    if (n < 2) continue;
    syncTrains(line);
    const loop = !!line.loop;
    for (const tr of line.trains) {
      if (tr.state === 'dwell') {
        tr.dwell -= dt;
        if (tr.dwell <= 0) {
          // 普通线到端点掉头；环线继续往前绕圈
          if (!loop && (tr.idx + tr.dir < 0 || tr.idx + tr.dir >= n)) tr.dir = -tr.dir;
          tr.state = 'move';
          tr.t = 0;
        }
      } else {
        const ai = tr.idx;
        const bi = loop ? (ai + tr.dir + n) % n : ai + tr.dir;
        if (bi < 0 || bi >= n) { tr.dir = -tr.dir; tr.t = 0; continue; }
        const ei = loop ? (tr.dir === 1 ? ai : (ai - 1 + n) % n) : (tr.dir === 1 ? ai : ai - 1);
        const segLen = Math.max(1, edgeLen(line, ei));
        tr.t += (CFG.trainSpeed * dt) / segLen;
        if (tr.t >= 1) {
          tr.idx = bi;
          tr.t = 0;
          tr.state = 'dwell';
          tr.dwell = CFG.dwellTime;
          onArrive(tr, line);
        }
      }
    }
  }
}

function onArrive(tr, line) {
  if (!line.loop && (tr.idx + tr.dir < 0 || tr.idx + tr.dir >= line.stations.length)) tr.dir = -tr.dir;

  // ---- 下车：乘车中的乘客不参与每帧循环，只有到站这一刻才被处理 ----
  for (let i = tr.passengers.length - 1; i >= 0; i--) {
    const p = tr.passengers[i];
    const leg = p.legs ? p.legs[p.legIndex] : null;
    if (!leg) { tr.passengers.splice(i, 1); releasePassenger(p); continue; }
    if (leg.toIdx !== tr.idx) continue;
    tr.passengers.splice(i, 1);
    p.legIndex++;
    if (p.legIndex >= p.legs.length) {
      const dst = stationById(leg.to);            // 到达目的地下车 = 完成 1 次行程
      statAddGlobal('out');
      statAddObj(dst, 'out');
      arrive(p);
      releasePassenger(p);
    } else {
      p.state = 'wait';
      p.station = leg.to;
      const st = stationById(leg.to);
      if (!st) releasePassenger(p);
      else {
        // 线网自出发后有过变动（改线 / 删线 / 新站启用）：到中转站时按当前线网重新寻路，
        // 避免继续等一条已改走或已拆除的线路，卡在站台永远等不到车
        let ok = true;
        if (p.routeVer >= 0 && p.routeVer !== S.netVersion) {
          const res2 = planRoute(st.id, p.destStation);
          if (res2) {
            p.legs = res2.legs;
            p.legIndex = 0;
            p.routeVer = S.netVersion;
          } else {
            ok = false;
            p.legs = null;
            p.legIndex = 0;
            turnAwayPassenger(p, st);
            S.passengers.push(p);
          }
        }
        if (ok) {
          st.queue.push(p);   // 中转乘客不受站台容量上限限制：即使队列已满也能进站继续换乘
          // 24h 统计：一次换乘事件；换出（刚下车）与换入（下一段）两条线路各记 1 次换乘衔接
          statAddGlobal('xfer');
          statAddObj(st, 'xfer');
          statAddObj(line, 'xfer');
          const nextLeg = p.legs && p.legs[p.legIndex];
          if (nextLeg) statAddObj(lineById(nextLeg.lineId), 'xfer');
        }
      }
    }
  }

  // ---- 上车 ----
  const st = stationById(line.stations[tr.idx]);
  if (!st) return;
  const q = st.queue;
  const tcap = Math.max(1, lineTrainCap(line));
  // 先进站先上车（FIFO）：从队首依次找符合本线本次方向的乘客，避免老乘客在拥挤站一直排不上车
  for (let i = 0; i < q.length && tr.passengers.length < tcap; ) {
    const p = q[i];
    const leg = p.legs ? p.legs[p.legIndex] : null;
    if (!leg || leg.lineId !== line.id) { i++; continue; }
    if (leg.dir !== tr.dir) {
      if (!line.loop) { i++; continue; }
      // 环线：优先按计划方向乘车；若当前没有该方向的车（例如只配了 1 列车），
      // 允许上反方向列车绕一圈到达，避免乘客在站台永远等不到所标方向的车
      let wantedServed = false;
      for (let k = 0; k < line.trains.length; k++) if (line.trains[k].dir === leg.dir) { wantedServed = true; break; }
      if (wantedServed) { i++; continue; }
    }
    q.splice(i, 1);
    p.state = 'ride';
    p.train = tr;
    p.station = null;
    tr.passengers.push(p);
    line.riders = (line.riders || 0) + 1;   // 今日线路客流：每乘一段计 1 人次
    statAddGlobal('ride');                  // 24h 统计：分段乘车人次
    statAddObj(line, 'ride');
  }
  // 记录今日高峰满载率（意见箱判断「车厢拥挤」用）
  const lf = tr.passengers.length / tcap;
  if (lf > (line.peakDay || 0)) line.peakDay = lf;
}

/* 同一对 (起点, 终点) 的路径在路网不变时完全一样 —— 缓存起来，线路一改就整体清空 */
function planRoute(fromId, toId) {
  if (fromId === toId) return null;
  const key = fromId + '>' + toId;
  const hit = routeCache.get(key);
  if (hit !== undefined) return hit;
  const res = computeRoute(fromId, toId);
  routeCache.set(key, res);
  return res;
}

/* 状态 = (站点, 所在线路)，Dijkstra + 二叉堆 */
function computeRoute(fromId, toId) {
  const best = new Map();
  const heap = [];
  let hn = 0;

  const push = (st) => {
    let i = hn++;
    heap[i] = st;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (heap[par].cost <= heap[i].cost) break;
      const t = heap[par]; heap[par] = heap[i]; heap[i] = t;
      i = par;
    }
  };
  const pop = () => {
    const top = heap[0];
    hn--;
    if (hn > 0) {
      heap[0] = heap[hn];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < hn && heap[l].cost < heap[m].cost) m = l;
        if (r < hn && heap[r].cost < heap[m].cost) m = r;
        if (m === i) break;
        const t = heap[m]; heap[m] = heap[i]; heap[i] = t;
        i = m;
      }
    }
    heap.length = hn;
    return top;
  };

  const liveLines = S.lines.filter(lineLive);
  for (const line of liveLines) {
    if (line.index[fromId] !== undefined) {
      const st = { s: fromId, line: line.id, cost: 0, prev: null };
      best.set(fromId + '|' + line.id, st);
      push(st);
    }
  }

  let found = null;
  while (hn > 0) {
    const cur = pop();
    const rec = best.get(cur.s + '|' + cur.line);
    if (rec && cur.cost > rec.cost) continue;
    if (cur.s === toId) { found = cur; break; }

    const line = lineById(cur.line);
    if (!line) continue;
    const idx = line.index[cur.s];

    // 沿线路前后移动（环线首尾相接，可以绕圈）
    const nSt = line.stations.length;
    for (let d = -1; d <= 1; d += 2) {
      let ni = idx + d;
      if (line.loop) ni = (ni + nSt) % nSt;
      else if (ni < 0 || ni >= nSt) continue;
      const ns = line.stations[ni];
      const eIdx = d === 1 ? idx : ni;              // 相邻两站之间的那一段（含弯折）
      const c = cur.cost + edgeLen(line, eIdx);
      const k = ns + '|' + cur.line;
      const old = best.get(k);
      if (!old || c < old.cost) {
        const st = { s: ns, line: cur.line, cost: c, prev: cur };
        best.set(k, st);
        push(st);
      }
    }
    // 换乘
    for (const other of liveLines) {
      if (other.id === cur.line) continue;
      if (other.index[cur.s] === undefined) continue;
      const c = cur.cost + CFG.transferPenalty;
      const k = cur.s + '|' + other.id;
      const old = best.get(k);
      if (!old || c < old.cost) {
        const st = { s: cur.s, line: other.id, cost: c, prev: cur };
        best.set(k, st);
        push(st);
      }
    }
  }

  if (!found) return null;

  // 还原路径
  const path = [];
  for (let p = found; p; p = p.prev) path.unshift(p);
  const legs = [];
  let curLeg = null;
  for (let i = 0; i < path.length; i++) {
    const node = path[i];
    if (!curLeg || curLeg.lineId !== node.line) {
      if (curLeg) { curLeg.to = node.s; legs.push(curLeg); }
      curLeg = { lineId: node.line, from: node.s, dir: 0 };
    } else if (!curLeg.dir) {
      // 用路径里第一步判断乘车方向：对环线来说「0 → 最后一站」是 -1 方向，不能用下标大小直接比
      const ln = lineById(node.line);
      if (ln) {
        const a = ln.index[curLeg.from], b = ln.index[node.s], n = ln.stations.length;
        curLeg.dir = (b === (a + 1) % n) ? 1 : -1;
      }
    }
  }
  if (curLeg) { curLeg.to = toId; legs.push(curLeg); }

  let totalDist = 0;
  for (const leg of legs) {
    const ln = lineById(leg.lineId);
    if (!ln) return null;
    const a = ln.index[leg.from], b = ln.index[leg.to];
    if (a === undefined || b === undefined || a === b) return null;
    if (!leg.dir) leg.dir = b > a ? 1 : -1;
    leg.toIdx = b;
    const n = ln.stations.length;
    let i = a, guard = 0;
    while (i !== b && guard++ <= n) {
      const eIdx = leg.dir === 1 ? i : (i - 1 + n) % n;
      totalDist += edgeLen(ln, eIdx);
      i = (i + leg.dir + n) % n;
    }
  }
  // legs 会被缓存并共享给多个乘客：调用方只读
  return { legs: legs, distance: totalDist };
}

/* ============================================================
   乘客
============================================================ */
/* 该格居民选择地铁的意愿系数：覆盖区内为 1；仅影响范围内为 influenceShare；范围外为 0 */
function spawnFactorAt(i) {
  if (coverMap[i]) return 1;
  if (influenceMap[i]) return CFG.influenceShare;
  return 0;
}

function updateSpawning(dt) {
  let total = totalAgents();
  if (total >= CFG.maxPassengers) {
    for (const cell of S.cells) if (cell.spawnAcc > 1) cell.spawnAcc = 1;
    return;
  }
  const h = S.time / 60;
  const cells = S.cells;
  const areaScale = GRID.baseArea / (GRID.cols * GRID.rows);   // 格子多则每格摊薄，总客流保持稳定
  const fareDemand = fareInfo().demand;                       // 票价越高，愿意坐地铁的人越少
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const g = cellGen(cell, h);
    if (g < 0.01) { cell.spawnAcc = 0; continue; }
    const f = spawnFactorAt(i);
    if (!f) continue;             // 覆盖 / 影响范围外：不产生地铁乘客（保留原有随机相位，接入后就有客流）
    // 火车站 / 机场：客流接入量随「车站离枢纽的远近」递减（相邻 100%，覆盖圈内越远越少）
    const hubF = cell.area ? hubFlowFactor(cell.area, coverMap[i] || influenceMap[i]) : 1;
    cell.spawnAcc += CFG.baseGenRate * areaScale * g * dt * satDemandFactor() * fareDemand * f * hubF;
    if (cell.spawnAcc > 3) cell.spawnAcc = 3;
    while (cell.spawnAcc >= 1 && total < CFG.maxPassengers) {
      cell.spawnAcc -= 1;
      spawnPassenger(cell, h, coverMap[i] || influenceMap[i], i);
      total++;
    }
  }
}

function spawnOrphan(x, y, color) {
  const p = acquirePassenger();
  p.x = x; p.y = y;
  p.state = 'orphan';
  p.timer = 1.5;
  p.color = color;
  S.passengers.push(p);
  S.totalUnserved++; S.dayUnserved++;
}

function spawnPassenger(origin, h, best, originIdx) {
  const x = origin.x + 4 + Math.random() * (origin.w - 8);
  const y = origin.y + 4 + Math.random() * (origin.h - 8);
  const originColor = TYPES[origin.type].color;

  // 出发地必须在某个运营车站的覆盖范围 / 影响范围内（由索引直接给出最近的那个）
  if (!best || !lineStations.has(best.id)) return;
  // 河流阻断步行：出发地与车站必须在同一岸
  if (stationBank(best) !== bankOfCell[origin.row * GRID.cols + origin.col]) return;

  // 郊区、河流、山地无人居住：既不产生乘客，也不能作为目的地
  if (origin.type === 'suburb' || origin.type === 'water' || origin.terrain === 'mountain') return;

  // 目的地：在所有「覆盖范围 + 影响范围」的格子里按到达吸引加权抽样（蓄水池抽样）；
  // 仅影响范围的地块权重乘以 influenceShare：能去，但不是最优，被选为地铁目的地的概率更低
  let pick = null, pickIdx = -1, totalW = 0;
  const cells = S.cells;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (i === originIdx) continue;
    const cov = coverMap[i], inf = cov ? null : influenceMap[i];
    if (!cov && !inf) continue;
    if (c.type === 'suburb' || c.type === 'water' || c.terrain === 'mountain') continue;
    const w = (cellAttr(c, h) + 0.02) * (cov ? 1 : CFG.influenceShare) * (c.area ? hubFlowFactor(c.area, cov || inf) : 1);
    totalW += w;
    if (Math.random() * totalW < w) { pick = c; pickIdx = i; }
  }
  // 目的地和出发地属于同一个车站的服务范围 → 走路就到，不会坐地铁（不计入未服务）
  if (!pick) return;
  const dest = coverMap[pickIdx] || influenceMap[pickIdx];
  if (!dest || dest.id === best.id) return;

  const p = acquirePassenger();
  p.x = x; p.y = y;
  p.state = 'walk';
  p.ti = TYPES[pick.type].i;
  p.color = TYPE_COLORS[p.ti];
  p.targetStation = best.id;
  p.destStation = dest.id;
  S.passengers.push(p);
}

function acquirePassenger() {
  let p = pool.pop();
  if (!p) p = {};
  p.pooled = false;
  p.id = S.nextId++;
  p.state = '';
  p.legs = null;
  p.legIndex = 0;
  p.station = null;
  p.train = null;
  p.targetStation = null;
  p.destStation = null;
  p.routeVer = -1;          // 生成当前 legs 时的线网版本；线网变动后中转时据此重新寻路
  p.fare = 0;
  p.timer = 0;
  p.ti = 0;
  return p;
}

function releasePassenger(p) {
  if (p.pooled) return;
  p.pooled = true;
  p.legs = null;
  p.train = null;
  p.station = null;
  if (pool.length < 4096) pool.push(p);
}

function arrive(p) {
  S.money += p.fare;
  S.dayRevenue += p.fare;
  S.dayRiders++;
  S.totalRiders++;
  p.state = 'done';
}

/* 新到站乘客站台已满（队列达到容量 + 5）：无法进站，只能流失。
   仅用于从街区步行来乘车的起始乘客；列车中转乘客不受此限制。
   计入「未服务」人次；不进入候车队列、不产生票款，短暂显示为虚影后消失。 */
function turnAwayPassenger(p, st) {
  p.state = 'orphan';
  p.timer = 2.0;
  p.station = null;
  p.train = null;
  S.totalUnserved++;
  S.dayUnserved++;
}

/* 返回值：0 = 仍在步行数组里（变成未服务 / 被站台拒收流失），1 = 已进站台排队，2 = 已到达目的地
   只接待步行来乘车的起始乘客；满员后直接流失。中转乘客走 onArrive，不受此上限限制 */
function arriveAtStation(p, st) {
  if (st.id === p.destStation) { arrive(p); return 2; }
  const res = planRoute(st.id, p.destStation);
  if (!res) { p.state = 'orphan'; p.timer = 2.5; S.totalUnserved++; S.dayUnserved++; return 0; }
  if (st.queue.length >= stationQueueLimit(st)) { turnAwayPassenger(p, st); return 0; }
  p.legs = res.legs;
  p.legIndex = 0;
  p.routeVer = S.netVersion;
  p.fare = Math.round((CFG.fareBase + res.distance * CFG.farePerPx) * fareInfo().mul);
  p.state = 'wait';
  p.station = st.id;
  st.queue.push(p);
  statAddGlobal('in');          // 24h 统计：进站人次
  statAddObj(st, 'in');
  return 1;
}

/* 每帧只遍历步行中的乘客：原地 swap-pop 删除，不产生临时数组 */
function updatePassengers(dt) {
  const arr = S.passengers;
  const step = CFG.walkSpeed * dt;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    let leave = false, dead = false;
    if (p.state === 'walk') {
      const st = stationById(p.targetStation);
      if (!st) {
        leave = true; dead = true;
      } else {
        const dx = st.x - p.x, dy = st.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d <= step) {
          p.x = st.x; p.y = st.y;
          const r = arriveAtStation(p, st);
          if (r === 1) leave = true;                      // 进站台排队，对象交给 queue 保管
          else if (r === 2) { leave = true; dead = true; } // 直接到达目的地，可以回收
        } else {
          p.x += dx / d * step;
          p.y += dy / d * step;
        }
      }
    } else if (p.state === 'orphan') {
      p.timer -= dt;
      if (p.timer <= 0) { leave = true; dead = true; }
    }
    if (leave) {
      const last = arr.pop();
      if (i < arr.length) arr[i] = last;
      if (dead) releasePassenger(p);
    }
  }
}

/* ============================================================
   时间
============================================================ */
/* ---- 失败机制：市民信任度（满意度长期过低会被撤换）+ 借债 / 破产 ---- */
const TRUST = { start: 70, grace: 3, low: 45, high: 65, dropK: 0.8, riseK: 0.35, debtDrain: 2 };
const DEBT = { rate: 0.03, maxDays: 10, bankruptMul: 1.25 };
function creditLimit() { return Math.round(CFG.startMoney * 0.5 * cityCostIndex()); }   // 可借款额度
function canAfford(cost) { return S.money - cost >= -creditLimit(); }
/* 信任度每个游戏日的变化量：满意度低于 low 下降，高于 high 回升；负债期间额外流失 */
function trustRate() {
  const s = S.satisfaction;
  let r = 0;
  if (s > TRUST.high) r += (s - TRUST.high) * TRUST.riseK;
  if (S.day <= TRUST.grace) return r;           // 开局保护期：只升不降
  if (s < TRUST.low) r -= (TRUST.low - s) * TRUST.dropK;
  if (S.money < 0) r -= TRUST.debtDrain;
  return r;
}
function trustTick(gm) {
  if (S.gameOver) return;
  const prev = S.trust;
  S.trust = Math.max(0, Math.min(100, S.trust + trustRate() * gm / 1440));
  if (prev >= 30 && S.trust < 30) toast('⚠ 市民信任度跌破 30，市政府开始质疑你的规划');
  if (prev >= 15 && S.trust < 15) toast('🚨 市民信任度跌破 15！再不提升满意度就会被撤换');
  if (S.trust <= 0) gameOver('trust');
}
/* 每日结算后处理负债：计息、累计负债天数、判定破产；返回结算提示文本 */
function settleDebt() {
  if (S.money >= 0) {
    const was = S.debtDays; S.debtDays = 0;
    return was ? ' · ✅ 已还清债务' : '';
  }
  const interest = Math.ceil(-S.money * DEBT.rate);
  S.money -= interest;
  S.debtDays = (S.debtDays || 0) + 1;
  if (S.money < -creditLimit() * DEBT.bankruptMul) gameOver('debt');
  else if (S.debtDays >= DEBT.maxDays) gameOver('debtDays');
  return ' · 💸 利息 -¥' + interest.toLocaleString() + ' · 负债第 ' + S.debtDays + '/' + DEBT.maxDays + ' 天';
}
function gameOver(reason) {
  if (S.gameOver) return;
  S.gameOver = reason;
  S.speed = 0;
  document.querySelectorAll('.speed button').forEach(b => b.classList.toggle('active', b.dataset.speed === '0'));
  if (S.drawing) cancelDrawing();
  const T = {
    trust:    ['🏛', '你被撤换了', '市民信任度归零，市政府决定另请高明。多留意意见箱，别让满意度长期偏低。'],
    debt:     ['🏦', '地铁公司破产', '负债超过 ¥' + Math.round(creditLimit() * DEBT.bankruptMul).toLocaleString() + '，银行停止放贷。'],
    debtDays: ['🏦', '地铁公司破产', '连续负债 ' + DEBT.maxDays + ' 天仍未扭亏，银行收回了贷款。']
  }[reason] || ['⛔', '游戏结束', ''];
  const modal = document.getElementById('goModal');
  if (!modal) return;
  document.getElementById('goIcon').textContent = T[0];
  document.getElementById('goTitle').textContent = T[1];
  document.getElementById('goReason').textContent = T[2];
  const live = S.lines.filter(lineLive).length;
  const rows = [['运营天数', S.day + ' 天'], ['累计客流', (S.totalRiders || 0).toLocaleString() + ' 人次'],
                ['车站 / 线路', S.stations.length + ' 座 / ' + live + ' 条'], ['最终满意度', S.satisfaction + '%']];
  document.getElementById('goStats').innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
  modal.hidden = false;
}

function update(dt) {
  if (S.gameOver) return;
  const gm = dt * (1440 / CFG.daySeconds);   // 本帧推进的游戏分钟数
  S.time += gm;
  trustTick(gm);
  for (const st of S.stations) if (st.state === 'open' && st.queue.length > (st.peakDay || 0)) st.peakDay = st.queue.length;
  S._satT = (S._satT || 0) + dt;
  if (S._satT >= 2.5) { S._satT = 0; updateSatisfaction(); }   // 定期刷新满意度（候车拥挤会变化）
  // 城市生长：每 3 小时（180 游戏分钟）按当天额度释放新街区，只从现有城区边缘邻近外扩（地铁覆盖圈附近优先）
  S._growClock = (S._growClock || 0) + gm;
  while (S._growClock >= 180) { S._growClock -= 180; growCityTick(); }
  if (S.time >= 1440) {
    S.time -= 1440;
    S.day++;
    // ---- 每日结算：运营维护支出 + 满意度补贴 / 罚金 ----
    const op = operatingCostPerDay();
    const idx = cityCostIndex();
    const grant = Math.round((S.satisfaction - 55) * 20 * idx);    // 高于 55 补贴，低于 55 罚款
    S.money -= op;
    S.money += grant;
    const debtTxt = settleDebt();
    S.dayExpense = op;
    const gainTxt = grant >= 0 ? '满意度补贴 +¥' + grant.toLocaleString() : '满意度罚金 -¥' + Math.abs(grant).toLocaleString();
    const prevUnserved = S.dayUnserved;
    const grew = S._growAdded || 0;
    S._growAdded = 0;
    S.yestUnserved = prevUnserved;
    // 跨天：保留今天的拥挤 / 满载高峰，作为明天意见箱的依据（只保留最近一天）
    for (const st of S.stations) { st.peakYest = st.peakDay || 0; st.peakDay = st.queue.length; }
    for (const l of S.lines) { l.peakYest = l.peakDay || 0; l.peakDay = 0; }
    const fbN = collectFeedback().length;
    if (!S.gameOver) toast('第 ' + S.day + ' 天 · 运营 -¥' + op.toLocaleString() + ' · ' + gainTxt + debtTxt +
          ' · 满意度 ' + S.satisfaction + '% · 城区扩展 +' + grew + ' 格（已开发 ' + Math.round(S.devProgress * 100) + '%）' +
          (fbN ? ' · 📬 意见箱 ' + fbN + ' 条' : ''));
    S.dayRiders = 0; S.dayRevenue = 0; S.dayUnserved = 0; S.dayExpense = 0;
    for (const l of S.lines) l.riders = 0;   // 线路客流按天统计
    updateSatisfaction();
    refreshInbox();
  }
  if (!S.airportOpen) checkAirportOpen();
  updateConstruction(gm);
  updateSpawning(dt);
  updatePassengers(dt);
  updateTrains(dt);
}

/* ============================================================
   渲染
============================================================ */
/* ============================================================
   2.5D 斜俯视视角（悬浮的立体城市）
   ------------------------------------------------------------
   逻辑世界始终是 2D 满幅网格（模拟、寻路、覆盖都不受影响）。
   2.5D 用一台可动的相机：静止时从屏幕正下方（正南）向下俯看，
   与 2D 网格同向——屏幕 x 向右 = 世界 +x，屏幕 y 向下 = 世界 +y，
   不做水平旋转、不镜像；只改变俯角（默认 58°，离正上方 32°），近大远小。
   切换视角时相机从正上方俯视（俯角 90°）慢慢降到 58°，
   形成「镜头从头顶往下压」的过渡动画。
   网格之外不补任何画面：深色背景上只有一块带厚度的悬浮地块。
   建筑是带轻微区域染色的极简体块，不画门窗、不做树模型。
============================================================ */
const PITCH25 = 58 * Math.PI / 180;     // 静止时的俯角（离正上方 32°，贴近俯视；90° 为正上方）
const PITCH_TOP = 90 * Math.PI / 180;   // 正上方俯视（过渡动画的起点 / 终点）
const P25 = {
  on: false, pitch: PITCH25,
  F: 1, D: 1, cx: 0, cy: 0, sc: 1, sp: 1, cp: 0,
  wcx: 0, wcy: 0, thick: 24
};
/* 过渡动画期间 2.5D 城市按较低分辨率重建，保证每帧流畅 */
let animScale = 1;
function animQuality() { return Math.max(W, H) > 1500 ? 0.44 : (Math.max(W, H) > 1100 ? 0.52 : 0.66); }
/* 视角切换动画：{ dir:'to25'|'to2d', t0, dur }；viewFade 为切换收尾时淡出的画面快照 */
let viewAnim = null, viewFade = null;

function computeP25() {
  P25.on = (S.view === '25d');
  if (!P25.on) return;
  P25.sp = Math.sin(P25.pitch); P25.cp = Math.cos(P25.pitch);
  P25.wcx = GRID.ox + GRID.cols * GRID.cw / 2;
  P25.wcy = GRID.oy + GRID.rows * GRID.ch / 2;
  P25.D = Math.max(W, H) * 1.5;
  const sp = P25.sp, cp = P25.cp, D = P25.D;
  // 相机位于城市正南方上空朝北俯看：屏幕 x 与世界 x 同向，屏幕 y 与世界 y 同向（与 2D 网格一致）
  const raw = (fx, fy) => {
    const dx = fx - P25.wcx, dy = fy - P25.wcy;
    const den = D - dy * cp;
    return { x: dx / den, y: dy * sp / den };
  };
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const mb = mapRect();
  for (const corner of [[mb.x0, mb.y0], [mb.x1, mb.y0], [mb.x1, mb.y1], [mb.x0, mb.y1]]) {
    const p = raw(corner[0], corner[1]);
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
  }
  // 视野刚好放下整座城市（留一点边距给悬浮投影与顶部 UI）
  const fit = Math.min(W * 0.94 / (x1 - x0), H * 0.88 / (y1 - y0));
  P25.F = fit;
  P25.cx = W / 2 - fit * (x0 + x1) / 2;
  P25.cy = H / 2 - fit * (y0 + y1) / 2;
  P25.sc = fit / D;            // 画面中心处 1 世界像素对应的屏幕像素
}

/* 世界坐标 (wx, wy, z) → 屏幕坐标，k 为相对画面中心的透视缩放 */
function proj25(wx, wy, z) {
  if (!P25.on) return { x: wx, y: wy, k: 1 };
  const dx = wx - P25.wcx, dy = wy - P25.wcy;
  const zz = z || 0;
  const den = P25.D - dy * P25.cp - zz * P25.sp;
  return {
    x: P25.cx + P25.F * dx / den,
    y: P25.cy + P25.F * (dy * P25.sp - zz * P25.cp) / den,
    k: Math.max(0.5, Math.min(1.8, P25.D / den))
  };
}

/* 2.5D 高架轨道：线路、列车、站台顶面统一抬高到 RAIL_Z，形成立体的高架线网 */
const RAIL_Z = 12, RAIL_GIRDER = 3;
function projR(wx, wy) { return proj25(wx, wy, P25.on ? RAIL_Z : 0); }
/* 鼠标拾取高架线：屏幕上看到的高架位置对应的世界点在地面点的南侧 */
function railPick(p) { return P25.on ? { x: p.x, y: p.y + RAIL_Z * P25.cp / Math.max(0.2, P25.sp) } : p; }
/* 高架桥墩：沿线等距立柱，从地面连到梁底 */
function drawPillars25(paths) {
  const step = Math.max(GRID.cw, GRID.ch) * 1.6;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(96,106,124,0.9)';
  let acc = step * 0.5;
  for (const pts of paths) {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      while (acc <= d) {
        const f = acc / d, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        const g = proj25(x, y, 0), t = proj25(x, y, RAIL_Z - RAIL_GIRDER);
        ctx.lineWidth = 2.6 * g.k;
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(t.x, t.y); ctx.stroke();
        acc += step;
      }
      acc -= d;
    }
  }
  ctx.restore();
}

/* 屏幕 → 世界地面（z = 0 平面）的解析反解，供鼠标拾取使用 */
function unproj25(sx, sy) {
  if (!P25.on) return { x: sx, y: sy };
  const a = (sx - P25.cx) / P25.F;
  const b = (sy - P25.cy) / P25.F;
  const d = 1 + b * P25.cp / P25.sp;
  if (d <= 0.02) return { x: -1e5, y: -1e5 };   // 地平线以上：不在城市平面上
  const den = P25.D / d;
  return {
    x: P25.wcx + a * den,
    y: P25.wcy + b * den / P25.sp
  };
}

/* 俯视图下的地面底色：低饱和淡色，保留区域区分 */
const GROUND25 = {
  residential: '#D3DCC4', suburb: '#E3D9C7', office: '#CBD3E0', school: '#EADFC4',
  commercial: '#E7D2D9', medical: '#CCE0DB', park: '#C3D7AE', water: '#8FBAD0',
  mountain: '#CDBFA8', rail: '#D9C6B0', airport: '#C6D4E2'
};
/* 建筑体块染色：受光屋顶 + 两侧墙面，按区域给一点克制的色相 */
const TINT25 = {
  residential: { roof: '#EADCC2', south: '#CBB89D', side: '#B3A086' },  // 暖米色
  suburb:      { roof: '#E5C2A6', south: '#C7A186', side: '#AD8970' },  // 浅陶土
  office:      { roof: '#B7C9DD', south: '#8B9DB4', side: '#74869C' },  // 灰蓝玻璃
  commercial:  { roof: '#E6B8B3', south: '#C4908C', side: '#A67976' },  // 灰粉
  school:      { roof: '#E7D093', south: '#C3AB72', side: '#A8925F' },  // 赭黄
  medical:     { roof: '#B9DED4', south: '#90B9AF', side: '#79A198' },  // 青绿
  park:        { roof: '#AECB93', south: '#8DAE79', side: '#799A66' },  // 草绿
  rail:        { roof: '#D2A48A', south: '#AD7C64', side: '#8E6451' },  // 站房砖红
  airport:     { roof: '#DCE6EF', south: '#AABACB', side: '#8C9DB0' },  // 航站楼银灰
  mountain:    { lit: '#C9BA98', mid: '#AD9C7C', dark: '#8E7F64' }
};

/* ============================================================
   2.5D 模型库
   ------------------------------------------------------------
   导入 GLB / glTF（几何 + baseColorFactor / COLOR_0）、OBJ、STL。
   2.5D 相机是固定的斜俯视，不需要实时渲染三维网格：模型导入后按
   几个俯角档位做「正交投影 + 平面光照 + 由远到近排序」，一次性烘焙成
   透明精灵图；绘制城市时按格子位置 / 朝向 / 缩放直接 drawImage。
   模型文件与指派关系存在本机（IndexedDB + localStorage）。
============================================================ */
const MODEL_SLOTS = [
  { id: 'residential', kind: 'building', label: '住宅' },
  { id: 'suburb', kind: 'building', label: '郊区' },
  { id: 'office', kind: 'building', label: '办公' },
  { id: 'commercial', kind: 'building', label: '商业' },
  { id: 'school', kind: 'building', label: '学校' },
  { id: 'medical', kind: 'building', label: '医疗' },
  { id: 'park', kind: 'building', label: '公园' },
  { id: 'station', kind: 'station', label: '地铁站' },
  { id: 'train', kind: 'train', label: '列车' }
];
const BUILDING_FOOT = { residential: 0.60, suburb: 0.56, office: 0.58, commercial: 0.60, school: 0.64, medical: 0.58, park: 0.56 };
const BAKE_PPU = 96;                       // 烘焙分辨率：每个归一化单位 = 多少像素
const PITCH_BUCKETS = [58, 70, 82, 90];    // 烘焙用的俯角档位（度）
const TRAIN_HEADINGS = 16;                 // 列车朝向档位数
const LIGHT25 = (function () {
  const l = [-0.40, 0.32, 0.86];
  const n = Math.sqrt(l[0] * l[0] + l[1] * l[1] + l[2] * l[2]);
  return { x: l[0] / n, y: l[1] / n, z: l[2] / n };
})();
function hexRGB25(h) {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
/* 无颜色模型按区域类型套用现有配色（屋顶 / 受光侧 / 背光侧） */
const PAL25 = (function () {
  const out = {};
  for (const k in TINT25) {
    const t = TINT25[k];
    out[k] = t.roof ? { roof: hexRGB25(t.roof), lit: hexRGB25(t.south), dark: hexRGB25(t.side) }
                    : { roof: hexRGB25(t.lit), lit: hexRGB25(t.mid), dark: hexRGB25(t.dark) };
  }
  out.station = { roof: hexRGB25('#ffffff'), lit: hexRGB25('#d5deea'), dark: hexRGB25('#96a5b8') };
  out.train = { roof: hexRGB25('#f7f9fc'), lit: hexRGB25('#d2dae5'), dark: hexRGB25('#8e9bac') };
  return out;
})();
const MODEL_LIB = new Map();     // id -> { id, name, source, ext, norm, colored }
const MODEL_SPRITES = new Map(); // 烘焙精灵缓存
let MODEL_ASSIGN = {};           // slotId -> modelId
let modelYUp = false;
let modelDB = null;
let pendingSlot = null;

/* ---------- 几何小工具：代码生成内置示例模型 ---------- */
function MeshB() { this.pos = []; this.idx = []; }
MeshB.prototype.addPoint = function (x, y, z) {
  const i = this.pos.length / 3;
  this.pos.push(x, y, z);
  return i;
};
MeshB.prototype.quad = function (a, b, c, d) {
  const i = this.pos.length / 3;
  this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
};
MeshB.prototype.tri = function (a, b, c) {
  const i = this.pos.length / 3;
  this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  this.idx.push(i, i + 1, i + 2);
};
/* 体块：x 向东、y 向南、z 向上，外法线朝外（CCW） */
MeshB.prototype.box = function (x0, x1, y0, y1, z0, z1) {
  this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);   // 顶
  this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);   // 底
  this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);   // 南
  this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);   // 北
  this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);   // 东
  this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);   // 西
};
MeshB.prototype.cyl = function (cx, cy, r, z0, z1, seg) {
  const base = this.pos.length / 3;
  for (let i = 0; i < seg; i++) {
    const a = i / seg * PI2;
    this.addPoint(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0);
  }
  for (let i = 0; i < seg; i++) {
    const a = i / seg * PI2;
    this.addPoint(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1);
  }
  const cTop = this.addPoint(cx, cy, z1);
  const cBot = this.addPoint(cx, cy, z0);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const b0 = base + i, b1 = base + j, t0 = base + seg + i, t1 = base + seg + j;
    this.idx.push(b0, b1, t1, b0, t1, t0, cTop, t0, t1, cBot, b1, b0);
  }
};
/* 双坡屋顶（山墙沿 x 方向，屋脊在 y 中间） */
MeshB.prototype.gable = function (x0, x1, y0, y1, z0, zr) {
  const ym = (y0 + y1) / 2;
  this.quad([x0, y1, z0], [x0, ym, zr], [x1, ym, zr], [x1, y1, z0]);   // 南坡
  this.quad([x0, y0, z0], [x1, y0, z0], [x1, ym, zr], [x0, ym, zr]);   // 北坡
  this.tri([x1, y0, z0], [x1, y1, z0], [x1, ym, zr]);                  // 东山墙
  this.tri([x0, y0, z0], [x0, ym, zr], [x0, y1, z0]);                  // 西山墙
};

/* ---------- 归一化：占地缩放到 1×1 以内、底面中心落在原点、z 从 0 起 ---------- */
function normalizeMesh(pos, idx, col) {
  const n = pos.length / 3;
  if (!n || idx.length < 3) throw new Error('模型中没有三角面');
  if (idx.length / 3 > 40000) throw new Error('模型面数过多（' + Math.round(idx.length / 3) + ' 个三角面），请先减面到 4 万以内再导入');
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) continue;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const w = maxX - minX, d = maxY - minY, h = maxZ - minZ;
  const span = Math.max(w, d);
  if (!(span > 1e-6) || !isFinite(span)) throw new Error('模型水平尺寸为 0，无法显示');
  const sc = 1 / span;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const out = new Float32Array(pos.length);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    out[i * 3] = (isFinite(x) ? (x - cx) * sc : 0);
    out[i * 3 + 1] = (isFinite(y) ? (y - cy) * sc : 0);
    out[i * 3 + 2] = (isFinite(z) ? Math.max(0, z - minZ) * sc : 0);
  }
  const idxA = new Uint32Array(idx.length - (idx.length % 3));
  for (let i = 0; i < idxA.length; i++) idxA[i] = idx[i];
  // 有些导出器是「里外翻转」的绕序：用朝向镜头的三角面积占比检测并整体翻转
  const cp = Math.cos(58 * Math.PI / 180), sp = Math.sin(58 * Math.PI / 180);
  let facing = 0, total = 0;
  for (let t = 0; t + 2 < idxA.length; t += 3) {
    const a = idxA[t], b = idxA[t + 1], c = idxA[t + 2];
    if (a >= n || b >= n || c >= n) continue;
    const e1x = out[b * 3] - out[a * 3], e1y = out[b * 3 + 1] - out[a * 3 + 1], e1z = out[b * 3 + 2] - out[a * 3 + 2];
    const e2x = out[c * 3] - out[a * 3], e2y = out[c * 3 + 1] - out[a * 3 + 1], e2z = out[c * 3 + 2] - out[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const area = Math.hypot(nx, ny, nz);
    total += area;
    if (ny * cp + nz * sp > 0) facing += area;
  }
  if (total > 0 && facing < total * 0.12) {
    for (let t = 0; t + 2 < idxA.length; t += 3) { const tmp = idxA[t + 1]; idxA[t + 1] = idxA[t + 2]; idxA[t + 2] = tmp; }
  }
  return { pos: out, idx: idxA, col: col || null, w: w * sc, d: d * sc, h: h * sc };
}

/* ---------- 解析：OBJ / STL / glTF / GLB ---------- */
function parseOBJ(text, yUp) {
  const pos = [], idx = [];
  const lines = text.split(/\r?\n/);
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    if (!line || line.charAt(0) === '#') continue;
    if (line.charAt(0) === 'v' && line.charAt(1) === ' ') {
      const p = line.split(/\s+/);
      const x = parseFloat(p[1]), y = parseFloat(p[2]), z = parseFloat(p[3]);
      if (isFinite(x) && isFinite(y) && isFinite(z)) { if (yUp) pos.push(x, z, y); else pos.push(x, y, z); }
    } else if (line.charAt(0) === 'f' && line.charAt(1) === ' ') {
      const p = line.split(/\s+/).slice(1);
      const vi = [];
      const vcount = pos.length / 3;
      for (let i = 0; i < p.length; i++) {
        let k = parseInt(p[i].split('/')[0], 10);
        if (!isFinite(k)) continue;
        k = k < 0 ? vcount + k : k - 1;
        if (k >= 0 && k < vcount) vi.push(k);
      }
      for (let i = 1; i + 1 < vi.length; i++) idx.push(vi[0], vi[i], vi[i + 1]);
    }
  }
  if (!pos.length || !idx.length) throw new Error('OBJ 中没有三角面（需要 v / f 记录）');
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), col: null };
}

function parseSTL(buf, yUp) {
  const dv = new DataView(buf);
  let pos = [], idx = [];
  let binary = false, nTri = 0;
  if (buf.byteLength >= 84) {
    nTri = dv.getUint32(80, true);
    if (84 + nTri * 50 === buf.byteLength) binary = true;
  }
  if (binary) {
    for (let i = 0; i < nTri; i++) {
      const o = 84 + i * 50 + 12;
      for (let j = 0; j < 3; j++) {
        const x = dv.getFloat32(o + j * 12, true), y = dv.getFloat32(o + j * 12 + 4, true), z = dv.getFloat32(o + j * 12 + 8, true);
        if (yUp) pos.push(x, z, y); else pos.push(x, y, z);
        idx.push(idx.length);
      }
    }
  } else {
    const text = new TextDecoder().decode(new Uint8Array(buf));
    const re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
    let m, cnt = 0;
    while ((m = re.exec(text))) {
      const x = parseFloat(m[1]), y = parseFloat(m[2]), z = parseFloat(m[3]);
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) continue;
      if (yUp) pos.push(x, z, y); else pos.push(x, y, z);
      idx.push(cnt++);
    }
    if (cnt % 3 !== 0) throw new Error('STL 顶点数不是 3 的倍数');
  }
  if (!pos.length || idx.length < 3) throw new Error('STL 中没有可用的三角面');
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), col: null };
}

function mat4Mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}
function gltfNodeMatrix(nd) {
  if (nd.matrix && nd.matrix.length === 16) return nd.matrix.slice();
  const t = nd.translation || [0, 0, 0];
  const q = nd.rotation || [0, 0, 0, 1];
  const s = nd.scale || [1, 1, 1];
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}
function gltfAccessor(json, buffers, ai) {
  const acc = json.accessors[ai];
  const comps = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 })[acc.type] || 1;
  if (acc.bufferView == null) throw new Error('不支持的 glTF 数据（缺少 bufferView）');
  const bv = json.bufferViews[acc.bufferView];
  const buf = buffers[bv.buffer];
  const ct = acc.componentType;
  const cs = ({ 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 })[ct];
  if (!cs) throw new Error('不支持的 glTF 数据类型 ' + ct);
  const stride = bv.byteStride || cs * comps;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const dv = new DataView(buf);
  const out = new Float32Array(acc.count * comps);
  const normDiv = ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 })[ct];
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < comps; c++) {
      const o = base + i * stride + c * cs;
      let v;
      if (ct === 5126) v = dv.getFloat32(o, true);
      else if (ct === 5125) v = dv.getUint32(o, true);
      else if (ct === 5123) v = dv.getUint16(o, true);
      else if (ct === 5121) v = dv.getUint8(o);
      else if (ct === 5122) v = dv.getInt16(o, true);
      else v = dv.getInt8(o);
      out[i * comps + c] = (acc.normalized && normDiv) ? v / normDiv : v;
    }
  }
  return { data: out, comps: comps };
}
function parseGLTF(raw, isGLB) {
  let json = null, binChunk = null;
  if (isGLB) {
    const dv = new DataView(raw);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('不是有效的 GLB 文件');
    let off = 12;
    while (off + 8 <= raw.byteLength) {
      const clen = dv.getUint32(off, true), ctype = dv.getUint32(off + 4, true);
      off += 8;
      if (ctype === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, off, Math.min(clen, raw.byteLength - off))));
      else if (ctype === 0x004E4942) binChunk = raw.slice(off, Math.min(off + clen, raw.byteLength));
      off += clen;
    }
  } else {
    json = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(new Uint8Array(raw)));
  }
  if (!json) throw new Error('glTF 内容为空');
  const buffers = (json.buffers || []).map(function (b, i) {
    if (i === 0 && binChunk) return binChunk;
    if (b.uri && b.uri.indexOf('data:') === 0) {
      const bs = atob(b.uri.slice(b.uri.indexOf(',') + 1));
      const u = new Uint8Array(bs.length);
      for (let k = 0; k < bs.length; k++) u[k] = bs.charCodeAt(k);
      return u.buffer;
    }
    throw new Error('glTF 引用了外部文件 ' + (b.uri || '') + '，请改用 .glb 或内嵌数据的 .gltf');
  });
  const posOut = [], colOut = [], idxOut = [];
  let anyColored = false;
  const visited = {};
  function walk(ni, parent) {
    if (ni == null || visited[ni] || !json.nodes || !json.nodes[ni]) return;
    visited[ni] = 1;
    const nd = json.nodes[ni];
    const m = mat4Mul(parent, gltfNodeMatrix(nd));
    if (nd.mesh != null && json.meshes && json.meshes[nd.mesh]) {
      const mesh = json.meshes[nd.mesh];
      const prims = mesh.primitives || [];
      for (let pi = 0; pi < prims.length; pi++) {
        const pr = prims[pi];
        if (pr.mode != null && pr.mode !== 4) continue;
        if (!pr.attributes || pr.attributes.POSITION == null) continue;
        const P = gltfAccessor(json, buffers, pr.attributes.POSITION);
        const I = pr.indices != null ? gltfAccessor(json, buffers, pr.indices).data : null;
        let C = null, Cc = 3;
        if (pr.attributes.COLOR_0 != null) {
          const ca = gltfAccessor(json, buffers, pr.attributes.COLOR_0);
          if (ca.comps >= 3) { C = ca.data; Cc = ca.comps; anyColored = true; }
        }
        let matCol = null;
        if (pr.material != null && json.materials && json.materials[pr.material]) {
          const pm = json.materials[pr.material].pbrMetallicRoughness;
          if (pm && pm.baseColorFactor && (pm.baseColorFactor[0] < 0.93 || pm.baseColorFactor[1] < 0.93 || pm.baseColorFactor[2] < 0.93)) {
            matCol = pm.baseColorFactor; anyColored = true;
          }
        }
        const base = posOut.length / 3;
        const cnt = P.data.length / 3;
        for (let i = 0; i < cnt; i++) {
          const x = P.data[i * 3], y = P.data[i * 3 + 1], z = P.data[i * 3 + 2];
          const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
          const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
          const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
          posOut.push(wx, wz, wy);            // glTF：Y 向上、Z 朝观察者 → 本项目：x 东、y 南、z 上
          if (C) colOut.push(C[i * Cc], C[i * Cc + 1], C[i * Cc + 2]);
          else if (matCol) colOut.push(matCol[0], matCol[1], matCol[2]);
          else colOut.push(0.86, 0.87, 0.9);
        }
        if (I) for (let k = 0; k < I.length; k++) idxOut.push(base + I[k]);
        else for (let k = 0; k < cnt; k++) idxOut.push(base + k);
      }
    }
    const ch = nd.children || [];
    for (let i = 0; i < ch.length; i++) walk(ch[i], m);
  }
  const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const scene = json.scenes ? json.scenes[json.scene || 0] : null;
  const roots = scene && scene.nodes ? scene.nodes : (json.nodes || []).map(function (_, i) { return i; });
  for (let i = 0; i < roots.length; i++) walk(roots[i], ident);
  if (!posOut.length || idxOut.length < 3) throw new Error('glTF 中没有三角网格');
  return {
    pos: new Float32Array(posOut),
    idx: new Uint32Array(idxOut),
    col: anyColored ? new Float32Array(colOut) : null
  };
}

function parseModelFile(ext, buf) {
  ext = String(ext || '').toLowerCase();
  if (ext === 'glb') return parseGLTF(buf, true);
  if (ext === 'gltf') {
    const text = new TextDecoder().decode(new Uint8Array(buf));
    if (text.charCodeAt(0) === 0xFEFF) return parseGLTF(text.slice(1), false);
    return parseGLTF(text, false);
  }
  if (ext === 'obj') return parseOBJ(new TextDecoder().decode(new Uint8Array(buf)), modelYUp);
  if (ext === 'stl') return parseSTL(buf, modelYUp);
  throw new Error('不支持的格式 .' + ext + '（支持 GLB / glTF / OBJ / STL）');
}

/* ---------- 烘焙：正交投影 + 平面光照 → 透明精灵图 ---------- */
function bakeModel(mod, pitch, heading, pal) {
  const norm = mod.norm, pos = norm.pos, idx = norm.idx, vcol = norm.col;
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const chh = Math.cos(heading), shh = Math.sin(heading);
  const n = pos.length / 3;
  const wx = new Float32Array(n), wy = new Float32Array(n), wz = new Float32Array(n);
  const px = new Float32Array(n), py = new Float32Array(n);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  let minWX = 1e9, maxWX = -1e9, minWY = 1e9, maxWY = -1e9;
  for (let i = 0; i < n; i++) {
    const x0 = pos[i * 3], y0 = pos[i * 3 + 1], z0 = pos[i * 3 + 2];
    const x = x0 * chh - y0 * shh, y = x0 * shh + y0 * chh;
    wx[i] = x; wy[i] = y; wz[i] = z0;
    if (x < minWX) minWX = x; if (x > maxWX) maxWX = x;
    if (y < minWY) minWY = y; if (y > maxWY) maxWY = y;
    const sx = x, sy = y * sp - z0 * cp;
    px[i] = sx; py[i] = sy;
    if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
  }
  const pad = 3;
  const spanX = Math.max(0.001, maxX - minX), spanY = Math.max(0.001, maxY - minY);
  const ppu = Math.min(BAKE_PPU, 720 / spanX, 720 / spanY);
  const cvW = Math.max(2, Math.ceil(spanX * ppu) + pad * 2);
  const cvH = Math.max(2, Math.ceil(spanY * ppu) + pad * 2);
  const ax = (-minX) * ppu + pad, ay = (-minY) * ppu + pad;   // 模型原点（地面中心）在精灵里的像素位置
  const cv = document.createElement('canvas');
  cv.width = cvW; cv.height = cvH;
  const c = cv.getContext('2d');
  // 地面淡影
  const fw = maxWX - minWX, fd = maxWY - minWY;
  c.beginPath();
  c.ellipse(ax + fw * 0.08 * ppu, ay + fd * 0.08 * ppu, Math.max(fw * 0.44, 0.14) * ppu, Math.max(fd * 0.44, 0.14) * ppu * sp, 0, 0, PI2);
  c.fillStyle = 'rgba(10,14,20,0.14)';
  c.fill();
  // 逐三角面：背面剔除 + 平面光照 + 由远到近排序（模型内部用画家算法足够）
  const tris = [];
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], cc = idx[t + 2];
    const ax0 = wx[a], ay0 = wy[a], az0 = wz[a];
    const e1x = wx[b] - ax0, e1y = wy[b] - ay0, e1z = wz[b] - az0;
    const e2x = wx[cc] - ax0, e2y = wy[cc] - ay0, e2z = wz[cc] - az0;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) continue;
    nx /= nl; ny /= nl; nz /= nl;
    if (ny * cp + nz * sp <= 0.0001) continue;        // 背向镜头（镜头在正南偏上）
    const dot = Math.max(0, nx * LIGHT25.x + ny * LIGHT25.y + nz * LIGHT25.z);
    let r, g, bl;
    if (vcol) {
      r = (vcol[a * 3] + vcol[b * 3] + vcol[cc * 3]) / 3;
      g = (vcol[a * 3 + 1] + vcol[b * 3 + 1] + vcol[cc * 3 + 1]) / 3;
      bl = (vcol[a * 3 + 2] + vcol[b * 3 + 2] + vcol[cc * 3 + 2]) / 3;
      const f = 0.72 + 0.40 * dot;
      r *= f; g *= f; bl *= f;
    } else {
      let base, f;
      if (nz > 0.55) { base = pal.roof; f = 0.86 + 0.16 * dot; }
      else if (nx < -0.15) { base = pal.lit; f = 0.76 + 0.28 * dot; }
      else { base = pal.dark; f = 0.72 + 0.32 * dot; }
      r = base[0] * f; g = base[1] * f; bl = base[2] * f;
    }
    const css = 'rgb(' + Math.round(Math.min(1, r) * 255) + ',' + Math.round(Math.min(1, g) * 255) + ',' + Math.round(Math.min(1, bl) * 255) + ')';
    const depth = (wy[a] + wy[b] + wy[cc]) / 3 * cp + (wz[a] + wz[b] + wz[cc]) / 3 * sp;
    tris.push({ a: a, b: b, c: cc, d: depth, css: css });
  }
  tris.sort(function (p, q) { return p.d - q.d; });
  c.lineWidth = 0.8;
  c.lineJoin = 'round';
  for (let i = 0; i < tris.length; i++) {
    const tr = tris[i];
    c.beginPath();
    c.moveTo(ax + px[tr.a] * ppu, ay + py[tr.a] * ppu);
    c.lineTo(ax + px[tr.b] * ppu, ay + py[tr.b] * ppu);
    c.lineTo(ax + px[tr.c] * ppu, ay + py[tr.c] * ppu);
    c.closePath();
    c.fillStyle = tr.css;
    c.fill();
    c.strokeStyle = tr.css;
    c.stroke();
  }
  return { img: cv, ax: ax, ay: ay, w: cvW, h: cvH, ppu: ppu };
}

function pitchBucketIndex(rad) {
  const deg = rad * 180 / Math.PI;
  let best = 0, bd = 1e9;
  for (let i = 0; i < PITCH_BUCKETS.length; i++) {
    const d = Math.abs(deg - PITCH_BUCKETS[i]);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function spriteFor(mod, palKey, headingIdx, pidx) {
  const pi = pidx == null ? pitchBucketIndex(P25.pitch) : pidx;
  const hi = headingIdx || 0;
  const key = mod.id + '|' + pi + '|' + hi + '|' + palKey;
  let sp = MODEL_SPRITES.get(key);
  if (!sp) {
    sp = bakeModel(mod, PITCH_BUCKETS[pi] * Math.PI / 180, hi * PI2 / TRAIN_HEADINGS, PAL25[palKey] || PAL25.residential);
    MODEL_SPRITES.set(key, sp);
  }
  return sp;
}
function slotModel(slotId) {
  const id = MODEL_ASSIGN[slotId];
  return id ? (MODEL_LIB.get(id) || null) : null;
}

/* 2.5D 建筑模型：按占地比例把烘焙图贴在格子地面上（底面中心对齐格心） */
function drawBuildingModel25(c, cell, m, mod) {
  const sp = spriteFor(mod, cell.type, 0);
  const P = proj25(cell.x + cell.w / 2, cell.y + cell.h / 2, 0);
  const foot = BUILDING_FOOT[cell.type] || 0.58;
  const jitter = 0.9 + m.r2 * 0.14;
  const k = (cell.w * foot * jitter * P.k) / sp.ppu;
  if (!(k > 0.001)) return;
  c.drawImage(sp.img, P.x - sp.ax * k, P.y - sp.ay * k, sp.w * k, sp.h * k);
}
/* 2.5D 车站模型：贴在地面中心，换乘站略大一点 */
function drawStationModel25(P, k, n, mod) {
  const sp = spriteFor(mod, 'station', 0);
  const size = (n > 1 ? 21 : 18) * k;
  const sc = size / sp.ppu;
  ctx.drawImage(sp.img, P.x - sp.ax * sc, P.y - sp.ay * sc, sp.w * sc, sp.h * sc);
}

/* ---------- 内置示例模型（代码生成的网格，走同一套规范化 / 烘焙流程） ---------- */
function buildSampleModels() {
  function add(id, name, build) {
    const b = new MeshB();
    build(b);
    const norm = normalizeMesh(new Float32Array(b.pos), new Uint32Array(b.idx), null);
    MODEL_LIB.set(id, { id: id, name: name, source: 'builtin', ext: 'sample', norm: norm, colored: false });
  }
  add('b:tower', '示例 · 玻璃塔楼', function (b) {
    b.box(-0.50, 0.50, -0.42, 0.42, 0, 0.24);
    b.box(-0.34, 0.34, -0.34, 0.34, 0.24, 1.52);
    b.box(-0.25, 0.25, -0.25, 0.25, 1.52, 2.02);
    b.box(-0.31, 0.31, -0.31, 0.31, 2.02, 2.14);
    b.box(-0.10, 0.10, -0.10, 0.10, 2.14, 2.40);
  });
  add('b:apartment', '示例 · 板式住宅', function (b) {
    b.box(-0.46, -0.04, -0.34, 0.34, 0, 1.42);
    b.box(0.08, 0.44, -0.26, 0.26, 0, 1.08);
    b.box(-0.30, 0.24, -0.16, 0.16, 0, 0.42);
    b.box(-0.40, -0.10, -0.40, 0.40, 0, 0.22);
  });
  add('b:house', '示例 · 坡顶小屋', function (b) {
    b.box(-0.36, 0.36, -0.28, 0.28, 0, 0.56);
    b.gable(-0.40, 0.40, -0.32, 0.32, 0.56, 0.95);
  });
  add('b:station', '示例 · 圆形地铁站', function (b) {
    b.cyl(0, 0, 0.50, 0, 0.12, 14);
    b.cyl(0, 0, 0.30, 0.12, 0.20, 12);
    for (const sx of [-0.30, 0.30]) for (const sy of [-0.30, 0.30]) b.box(sx - 0.03, sx + 0.03, sy - 0.03, sy + 0.03, 0.12, 0.56);
    b.cyl(0, 0, 0.43, 0.56, 0.64, 14);
    b.box(-0.11, 0.11, -0.11, 0.11, 0.20, 0.46);
  });
  add('b:train', '示例 · 地铁列车', function (b) {
    b.box(-0.48, 0.48, -0.125, 0.125, 0.06, 0.34);
    b.box(-0.50, 0.50, -0.085, 0.085, 0, 0.07);
    b.box(-0.36, -0.26, -0.10, 0.10, 0.34, 0.40);
    b.box(0.26, 0.36, -0.10, 0.10, 0.34, 0.40);
  });
}
function sampleOBJText() {
  const mod = MODEL_LIB.get('b:house');
  if (!mod) return '';
  const p = mod.norm.pos, idx = mod.norm.idx;
  let out = '# 地铁规划师 2.5D 示例模型（Z 轴向上；地面中心在原点；占地约 1×0.8；高约 1.2）\n';
  for (let i = 0; i < p.length / 3; i++) {
    out += 'v ' + p[i * 3].toFixed(4) + ' ' + p[i * 3 + 1].toFixed(4) + ' ' + p[i * 3 + 2].toFixed(4) + '\n';
  }
  for (let t = 0; t < idx.length; t += 3) {
    out += 'f ' + (idx[t] + 1) + ' ' + (idx[t + 1] + 1) + ' ' + (idx[t + 2] + 1) + '\n';
  }
  return out;
}

/* ---------- 本机存储：IndexedDB 存模型文件，localStorage 存指派 ---------- */
function loadModelAssign() {
  try {
    const raw = localStorage.getItem('metro.models.assign.v1');
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        for (const k in o) if (typeof o[k] === 'string') MODEL_ASSIGN[k] = o[k];
      }
    }
  } catch (e) {}
  try { modelYUp = localStorage.getItem('metro.models.yup') === '1'; } catch (e) {}
}
function saveModelAssign() {
  try { localStorage.setItem('metro.models.assign.v1', JSON.stringify(MODEL_ASSIGN)); } catch (e) {}
}
function openModelDB() {
  return new Promise(function (res) {
    try {
      const rq = indexedDB.open('metro-planner-models', 1);
      rq.onupgradeneeded = function () {
        const db = rq.result;
        if (!db.objectStoreNames.contains('models')) db.createObjectStore('models', { keyPath: 'id' });
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { res(null); };
      rq.onblocked = function () { res(null); };
    } catch (e) { res(null); }
  });
}
function dbGetAll(db) {
  return new Promise(function (res) {
    if (!db) return res([]);
    try {
      const rq = db.transaction('models', 'readonly').objectStore('models').getAll();
      rq.onsuccess = function () { res(rq.result || []); };
      rq.onerror = function () { res([]); };
    } catch (e) { res([]); }
  });
}
function dbPut(db, rec) {
  return new Promise(function (res) {
    if (!db) return res(false);
    try {
      const tx = db.transaction('models', 'readwrite');
      tx.objectStore('models').put(rec);
      tx.oncomplete = function () { res(true); };
      tx.onerror = function () { res(false); };
    } catch (e) { res(false); }
  });
}
function dbDel(db, id) {
  return new Promise(function (res) {
    if (!db) return res(false);
    try {
      const tx = db.transaction('models', 'readwrite');
      tx.objectStore('models').delete(id);
      tx.oncomplete = function () { res(true); };
      tx.onerror = function () { res(false); };
    } catch (e) { res(false); }
  });
}
function invalidateModels() { cityDirty = true; }
function registerModelBuffer(id, name, ext, buf, source) {
  const raw = parseModelFile(ext, buf);
  const norm = normalizeMesh(raw.pos, raw.idx, raw.col);
  const mod = {
    id: id, name: String(name || '模型').replace(/\.[^.]+$/, ''), source: source || 'imported', ext: String(ext || '').toLowerCase(),
    norm: norm, colored: !!raw.col
  };
  MODEL_LIB.set(id, mod);
  return mod;
}
async function importFiles(fileList, slotId) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  modelMsg('');
  let ok = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const buf = await f.arrayBuffer();
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const id = 'imp:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const mod = registerModelBuffer(id, f.name, ext, buf, 'imported');
      const saved = await dbPut(modelDB, { id: id, name: f.name, ext: ext, buf: buf });
      if (slotId) { MODEL_ASSIGN[slotId] = id; slotId = null; }
      if (!saved) modelMsg('已导入，但本机存储不可用（刷新页面后需要重新导入）', false);
      ok++;
      toast('已导入模型：' + mod.name);
    } catch (err) {
      modelMsg('导入 ' + f.name + ' 失败：' + (err && err.message ? err.message : err), true);
    }
  }
  if (ok) {
    saveModelAssign();
    invalidateModels();
    refreshModelUI();
  }
}
function deleteModel(id) {
  const mod = MODEL_LIB.get(id);
  if (!mod || mod.source !== 'imported') return;
  MODEL_LIB.delete(id);
  let changed = false;
  for (const k in MODEL_ASSIGN) if (MODEL_ASSIGN[k] === id) { delete MODEL_ASSIGN[k]; changed = true; }
  for (const k of Array.from(MODEL_SPRITES.keys())) {
    if (k.indexOf(id + '|') === 0) MODEL_SPRITES.delete(k);
  }
  dbDel(modelDB, id);
  if (changed) saveModelAssign();
  invalidateModels();
  refreshModelUI();
  toast('已删除模型');
}

/* ---------- 模型库界面 ---------- */
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
}
function modelMsg(text, isErr) {
  const el = document.getElementById('modelMsg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'model-msg' + (isErr ? ' err' : '');
}
function refreshModelSlots() {
  const el = document.getElementById('modelSlots');
  if (!el) return;
  let html = '';
  for (const sl of MODEL_SLOTS) {
    const cur = MODEL_ASSIGN[sl.id] || '';
    html += '<div class="model-slot"><span>' + sl.label + '</span><select data-slot="' + sl.id + '">' +
            '<option value="">内置默认</option>';
    for (const mod of MODEL_LIB.values()) {
      html += '<option value="' + escHtml(mod.id) + '"' + (mod.id === cur ? ' selected' : '') + '>' +
              escHtml((mod.source === 'builtin' ? '' : '导入 · ') + mod.name) + '</option>';
    }
    html += '</select><button class="m-slot-imp" data-slot="' + sl.id + '" title="选择文件导入并用于「' + sl.label + '」">导入</button></div>';
  }
  el.innerHTML = html;
  el.querySelectorAll('select').forEach(function (sel) {
    sel.addEventListener('change', function () {
      const sid = sel.dataset.slot;
      if (sel.value) MODEL_ASSIGN[sid] = sel.value; else delete MODEL_ASSIGN[sid];
      saveModelAssign();
      invalidateModels();
      refreshModelLib();
    });
  });
  el.querySelectorAll('.m-slot-imp').forEach(function (btn) {
    btn.addEventListener('click', function () {
      pendingSlot = btn.dataset.slot;
      document.getElementById('modelFile').click();
    });
  });
}
function drawModelPreview(cv, mod) {
  if (!mod) return;
  const c2 = cv.getContext('2d');
  c2.clearRect(0, 0, cv.width, cv.height);
  let sp;
  try { sp = spriteFor(mod, 'residential', 0, 0); } catch (e) { return; }
  const s = Math.min((cv.width - 10) / sp.w, (cv.height - 10) / sp.h);
  c2.drawImage(sp.img, (cv.width - sp.w * s) / 2, (cv.height - sp.h * s) / 2 - 1, sp.w * s, sp.h * s);
}
function refreshModelLib() {
  const lib = document.getElementById('modelLib');
  if (!lib) return;
  let html = '';
  for (const mod of MODEL_LIB.values()) {
    const usedBy = MODEL_SLOTS.filter(function (sl) { return MODEL_ASSIGN[sl.id] === mod.id; }).map(function (sl) { return sl.label; });
    html += '<div class="model-item"><canvas data-preview="' + escHtml(mod.id) + '" width="92" height="92"></canvas>' +
            '<div class="mi-main"><b>' + escHtml(mod.name) + '</b><span>' +
            (mod.source === 'builtin' ? '内置示例' : '导入 · ' + escHtml(String(mod.ext || '').toUpperCase())) +
            ' · 占地 ' + Math.round(mod.norm.w * 100) + '×' + Math.round(mod.norm.d * 100) + ' · 高 ' + mod.norm.h.toFixed(2) +
            (usedBy.length ? ' · 用于 ' + escHtml(usedBy.join('、')) : ' · 未使用') +
            '</span></div>' +
            (mod.source === 'imported' ? '<button class="mi-del" data-del="' + escHtml(mod.id) + '">删除</button>' : '') +
            '</div>';
  }
  if (!html) html = '<div class="model-empty">还没有模型</div>';
  lib.innerHTML = html;
  lib.querySelectorAll('canvas[data-preview]').forEach(function (cv) {
    drawModelPreview(cv, MODEL_LIB.get(cv.dataset.preview));
  });
  lib.querySelectorAll('[data-del]').forEach(function (btn) {
    btn.addEventListener('click', function () { deleteModel(btn.dataset.del); });
  });
}
function refreshModelUI() {
  refreshModelSlots();
  refreshModelLib();
}
function initModelUI() {
  loadModelAssign();
  buildSampleModels();
  const modal = document.getElementById('modelModal');
  document.getElementById('modelBtn').addEventListener('click', function () {
    modal.hidden = false;
    modelMsg('');
    refreshModelUI();
  });
  document.getElementById('modelClose').addEventListener('click', function () { modal.hidden = true; });
  modal.addEventListener('click', function (e) { if (e.target === modal) modal.hidden = true; });
  document.getElementById('modelFile').addEventListener('change', function (e) {
    const files = Array.from(e.target.files || []);   // 先拷一份，清空 input 会清掉 FileList
    const slot = pendingSlot;
    pendingSlot = null;
    e.target.value = '';
    importFiles(files, slot);
  });
  const yup = document.getElementById('modelYUp');
  yup.checked = modelYUp;
  yup.addEventListener('change', function () {
    modelYUp = yup.checked;
    try { localStorage.setItem('metro.models.yup', modelYUp ? '1' : '0'); } catch (e) {}
  });
  const drop = document.getElementById('modelDrop');
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('drag'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('drag'); });
  });
  drop.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) importFiles(e.dataTransfer.files, null);
  });
  document.getElementById('modelSample').addEventListener('click', function () {
    try {
      const blob = new Blob([sampleOBJText()], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'metro-sample-house.obj';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) {}
  });
  openModelDB().then(async function (db) {
    modelDB = db;
    const recs = await dbGetAll(db);
    let changed = false;
    for (const rec of recs) {
      try {
        registerModelBuffer(rec.id, rec.name, rec.ext, rec.buf, 'imported');
        changed = true;
      } catch (e) { /* 跳过损坏的记录 */ }
    }
    if (changed) {
      MODEL_SPRITES.clear();
      invalidateModels();
      if (!modal.hidden) refreshModelUI();
    }
  });
}

let cityGround = null, cityBld = null, cityDirty = true;
let MTN25 = null, MTN25Ref = null;     // 合并后的山地网格缓存（随地图 / 尺寸重建）

/* 稳定的格子随机数（只跟格子位置有关，重绘/缓存结果一致） */
function hash25(a, b, k) {
  let h = (Math.imul(a + 1013, 374761393) + Math.imul(b + 7919, 668265263) + Math.imul(k + 31, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function shade25(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = Math.round(((n >> 16) & 255) * f);
  let g = Math.round(((n >> 8) & 255) * f);
  let b = Math.round((n & 255) * f);
  r = r < 0 ? 0 : r > 255 ? 255 : r;
  g = g < 0 ? 0 : g > 255 ? 255 : g;
  b = b < 0 ? 0 : b > 255 ? 255 : b;
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/* 住宅格是否真的起楼：用低频起伏划出成片的院子 / 绿地，约三成住宅格留空，避免整片楼群密不透风 */
function lotBuilt(cell) {
  if (cell.type !== 'residential') return true;
  const c = cell.col, r = cell.row;
  const wave = Math.sin(c * 0.62 + 1.4) * Math.cos(r * 0.55 + 0.6)
             + 0.45 * Math.sin((c - r) * 0.34 + 2.2);
  const jitter = (hash25(c, r, 17) - 0.5) * 0.42;
  return wave + jitter < 0.30;
}

/* 一个格子的模型参数：体块高度（世界像素）与随机数 */
function cellModel(cell) {
  const r1 = hash25(cell.col, cell.row, 1);
  const r2 = hash25(cell.col, cell.row, 2);
  const r3 = hash25(cell.col, cell.row, 3);
  const m = { r1: r1, r2: r2, r3: r3, h: 0, kind: cell.type };
  switch (cell.type) {
    case 'residential': m.h = 9 + r1 * 11 + (r2 - 0.5) * 3.5; break;  // 住宅：中高层，高度随机浮动更大
    case 'suburb':      m.h = 3.4 + r1 * 2.2; break;      // 郊区：更矮的小屋
    case 'office':      m.h = 20 + r1 * 10; break;        // 办公：高长方体（20–30）
    case 'commercial':  m.h = 11 + r1 * 6; break;         // 商业：中低层
    case 'school':      m.h = 7 + r1 * 3; break;
    case 'medical':     m.h = 12 + r1 * 6; break;
    case 'park':        m.h = 1.4 + r1 * 1.0; break;      // 公园：最低的绿地薄块
    case 'rail':        m.h = 22; break;                  // 火车站：站房 + 钟楼（仅用于 2.5D 定位针高度）
    case 'airport':     m.h = 15; break;                  // 机场：航站楼 + 塔台
  }
  if (cell.terrain === 'mountain') {
    m.kind = 'mountain';
    const w1 = 0.5 + 0.5 * Math.sin(cell.col * 0.9 + 1.7) * Math.cos(cell.row * 0.85 + 0.6);
    const w2 = hash25(cell.col, cell.row, 1);
    m.h = 26 + w1 * 15 + w2 * 9;
  }
  return m;
}

/* 城市缓存：整座悬浮城市（地块侧面 + 地面 + 立体建筑）只画一次 */
function buildCityCache() {
  const mx = 48, my = 48;
  const lw = W + mx * 2, lh = H + my * 2;
  let cs = Math.min(dpr, 1.4, 4096 / lw, 4096 / lh) * animScale;
  if (!(cs > 0.4)) cs = 0.4;
  const pw = Math.max(1, Math.round(lw * cs)), ph = Math.max(1, Math.round(lh * cs));
  const prep = (cv) => {
    if (!cv) cv = document.createElement('canvas');
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, pw, ph);
    c.setTransform(cs, 0, 0, cs, mx * cs, my * cs);
    return { cv: cv, c: c };
  };
  // 地面层：悬浮板、地块、区域轮廓（地铁线与覆盖范围会画在这层之上，被建筑挡住）
  const G = prep(cityGround); cityGround = G.cv;
  drawSlab25(G.c);
  drawGround25(G.c);
  drawClusterOutlines25D(G.c);
  // 建筑层：透明底，只画建筑与山丘
  const B = prep(cityBld); cityBld = B.cv;
  drawBuildings25D(B.c);
  cityDirty = false;
}

/* 2.5D 的区域标志：与 2D 同一套图标，像地图定位针一样立在簇中心建筑上方
   放大到清晰可辨的尺寸，并用一条白色小尾巴指向簇中心格 */
function drawClusterSymbols25D(alpha) {
  const clusters = S.clusters;
  if (!clusters || !clusters.length) return;
  ctx.save();
  for (let k = 0; k < clusters.length; k++) {
    const cl = clusters[k];
    if (!TYPE_DARK[cl.type]) continue;
    const cell = cl.anchor;
    let cxw = cell.x + cell.w / 2, cyw = cell.y + cell.h / 2, roofZ;
    if (cl.type === 'rail' || cl.type === 'airport') {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const c of cl.cells) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h); }
      cxw = (x0 + x1) / 2; cyw = (y0 + y1) / 2;
      roofZ = cl.type === 'rail' ? 22 : 15;
    } else {
      const m = cellModel(cell);
      roofZ = m.kind === 'mountain' ? 0 : m.h;
    }
    const roof = proj25(cxw, cyw, roofZ);
    const ground = proj25(cxw, cyw, 0);
    const kScale = Math.max(0.95, Math.min(1.3, ground.k));
    const r = Math.max(8.5, clusterSymbolRadius(cl) * 0.95 * kScale);
    const cx = roof.x, cy = roof.y - r - 8;
    // 指向簇中心的白色小尾巴
    ctx.save();
    ctx.globalAlpha = (alpha == null ? 1 : alpha);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.36, cy + r * 0.66);
    ctx.lineTo(cx + r * 0.36, cy + r * 0.66);
    ctx.lineTo(roof.x, roof.y + 1.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.shadowColor = 'rgba(8,16,28,0.5)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fill();
    ctx.restore();
    drawClusterSymbol(cl, false, cx, cy, r, alpha);
  }
  ctx.restore();
}

/* 2.5D 的区域轮廓：沿簇的外边缘在地面上描一圈类型色，和 2D 的区域划分对应 */
function drawClusterOutlines25D(c) {
  const clusters = S.clusters;
  if (!clusters || !clusters.length) return;
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  const inset = 0.07;
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.lineWidth = 1.8;
  c.globalAlpha = 0.8;
  for (let k = 0; k < clusters.length; k++) {
    const cl = clusters[k];
    const dark = TYPE_DARK[cl.type];
    if (!dark) continue;
    c.beginPath();
    for (let i = 0; i < cl.cells.length; i++) {
      const cell = cl.cells[i];
      const x0 = cell.x + cell.w * inset, y0 = cell.y + cell.h * inset;
      const x1 = cell.x + cell.w * (1 - inset), y1 = cell.y + cell.h * (1 - inset);
      const up = cell.row > 0 && cells[(cell.row - 1) * cols + cell.col].cid === cl.id;
      const dn = cell.row < rows - 1 && cells[(cell.row + 1) * cols + cell.col].cid === cl.id;
      const lf = cell.col > 0 && cells[cell.row * cols + cell.col - 1].cid === cl.id;
      const rt = cell.col < cols - 1 && cells[cell.row * cols + cell.col + 1].cid === cl.id;
      if (!up) { const a = proj25(x0, y0), b = proj25(x1, y0); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
      if (!dn) { const a = proj25(x0, y1), b = proj25(x1, y1); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
      if (!lf) { const a = proj25(x0, y0), b = proj25(x0, y1); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
      if (!rt) { const a = proj25(x1, y0), b = proj25(x1, y1); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    }
    c.strokeStyle = dark;
    c.stroke();
  }
  c.restore();
}

function drawCells25D() {
  if (S.layer === 'demand') { drawDemand25D(); return; }
  if (S.layer === 'satis') { drawSatis25D(); return; }
  if (cityDirty || !cityGround) buildCityCache();
  const mx = 48, my = 48;
  if (S.layer === 'flow') {
    // 客流图层：地面与建筑一起压淡，突出线路粗细
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.drawImage(cityGround, -mx, -my, W + mx * 2, H + my * 2);
    ctx.drawImage(cityBld, -mx, -my, W + mx * 2, H + my * 2);
    ctx.restore();
    drawClusterSymbols25D(0.32);
    return;
  }
  // 区域地图：先铺地面层，建筑层在 drawLines 之后叠加
  ctx.drawImage(cityGround, -mx, -my, W + mx * 2, H + my * 2);
}

/* 2.5D 建筑层：在地铁线与覆盖范围之后叠上去，这样线路贴着地面、会被楼体自然遮挡 */
function drawBuildings25DLayer() {
  if (!P25.on || S.layer !== 'map') return;
  if (cityDirty || !cityBld) buildCityCache();
  const mx = 48, my = 48;
  ctx.drawImage(cityBld, -mx, -my, W + mx * 2, H + my * 2);
  drawClusterSymbols25D(0.9);
}

/* 2.5D 区域地图：高架线路画在建筑层之上（取代旧的平面引导线） */
function drawLineGuides25D() {
  if (!P25.on || S.layer !== 'map') return;
  drawLinesCore();
}

/* 四个世界角点投影成屏幕上的四边形 */
function quadPath25(c, x0, y0, x1, y1) {
  const a = proj25(x0, y0), b = proj25(x1, y0), d = proj25(x1, y1), e = proj25(x0, y1);
  c.beginPath();
  c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y);
  c.closePath();
  return { tl: a, tr: b, br: d, bl: e };
}

/* 深色背景：悬浮城市之外的留白，不放任何补画内容 */
/* ============================================================
   昼夜更替
   ------------------------------------------------------------
   S.time（0–1440 游戏分钟）驱动整张地图的昼夜表现：
   · 白天明亮；傍晚 / 黎明有短暂的暖色霞光；夜晚整体压暗偏冷蓝
   · 夜间车站周围亮起暖黄站灯（未接线路的站灯光更弱）
   · 2D 地图与 2.5D 悬浮城市都生效；提示文字 / 标签画在夜色之上保持清晰
   ============================================================ */
function smooth01(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function bell01(center, halfW, x) {
  const t = 1 - Math.abs(x - center) / halfW;
  if (t <= 0) return 0;
  return t * t * (3 - 2 * t);
}
/* 当前昼夜状态：day 白天程度 0–1，night 夜晚程度 0–1，warm 晨昏霞光 0–1，lights 站灯亮度 0–1 */
function daylightInfo(mins) {
  let h = ((mins === undefined ? S.time : mins) / 60) % 24;
  if (h < 0) h += 24;
  const day = h < 12 ? smooth01(4.5, 6.5, h) : 1 - smooth01(17.5, 19.5, h);
  const night = 1 - day;
  const dawn = bell01(5.6, 1.5, h);                    // 黎明暖光：4.1–7.1 点
  const dusk = bell01(18.6, 1.6, h);                   // 黄昏暖光：17.0–20.2 点
  const warm = Math.max(dawn, dusk);
  const lights = Math.max(night, Math.min(1, warm * 0.92));
  return { h: h, day: day, night: night, warm: warm, dawn: dawn, dusk: dusk, lights: lights };
}

/* 地图夜色叠加（画在地图物件之上、标签提示之下）
   · 夜晚：multiply 压暗并偏冷蓝（保留色相），两层叠加让深夜更沉
   · 黎明 / 黄昏：从东侧（日出）/ 西侧（日落）扫来暖橙霞光（screen 提亮） */
function drawDayNight() {
  const d = daylightInfo();
  if (d.night < 0.004 && d.warm < 0.004) return;
  const is25 = S.view === '25d' && P25.on;
  let bx0, by0, bx1, by1;
  const mb = mapRect();
  if (is25) {
    const q = [proj25(mb.x0, mb.y0), proj25(mb.x1, mb.y0), proj25(mb.x1, mb.y1), proj25(mb.x0, mb.y1)];
    bx0 = Math.min(q[0].x, q[1].x, q[2].x, q[3].x) - 40;
    bx1 = Math.max(q[0].x, q[1].x, q[2].x, q[3].x) + 40;
    by0 = Math.min(q[0].y, q[1].y, q[2].y, q[3].y) - 110;   // 给向上冒出的高层建筑留余量
    by1 = Math.max(q[0].y, q[1].y, q[2].y, q[3].y) + 60;
  } else {
    bx0 = mb.x0; by0 = mb.y0; bx1 = mb.x1; by1 = mb.y1;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx0, by0, bx1 - bx0, by1 - by0);
  ctx.clip();
  if (d.night > 0.004) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    // 夜色乘色：偏冷蓝但整体保持通透，夜景下仍能看清地块、建筑与线路细节
    const k = d.warm * 0.85;
    const mr = Math.round(138 + (196 - 138) * k), mg = Math.round(156 + (152 - 156) * k), mb = Math.round(200 + (146 - 200) * k);
    ctx.globalAlpha = d.night * 0.92;
    ctx.fillStyle = 'rgb(' + mr + ',' + mg + ',' + mb + ')';
    ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    const nr = Math.round(84 + (128 - 84) * k), ng = Math.round(100 + (92 - 100) * k), nb = Math.round(144 + (86 - 144) * k);
    ctx.globalAlpha = d.night * 0.14;
    ctx.fillStyle = 'rgb(' + nr + ',' + ng + ',' + nb + ')';
    ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.restore();
  }
  if (d.warm > 0.004) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // 晨昏一层薄暖雾 + 由日出 / 日落方向扫来的霞光，克制的暖色，不盖住地图细节
    ctx.fillStyle = 'rgba(255, 126, 64, ' + (d.warm * 0.07).toFixed(3) + ')';
    ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    const cx = d.dawn >= d.dusk ? bx0 : bx1;
    const cy = by1;
    const rad = Math.hypot(bx1 - bx0, by1 - by0) * 1.05;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const a = d.warm * 0.46;
    g.addColorStop(0, 'rgba(255, 138, 66, ' + a.toFixed(3) + ')');
    g.addColorStop(0.42, 'rgba(255, 112, 78, ' + (a * 0.52).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 96, 120, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    ctx.restore();
  }
  ctx.restore();
}

/* 夜间灯光：车站留一圈柔和、范围偏大的暖光晕（不刺眼，也不额外铺街道灯） */
function drawNightLights() {
  const d = daylightInfo();
  const a = d.lights;
  if (a < 0.03) return;
  const is25 = S.view === '25d' && P25.on;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const st of S.stations) {
    if (st.state !== 'open') continue;
    const q = proj25(st.x, st.y);
    const k = is25 ? q.k : 1;
    const r = (is25 ? 74 : 86) * k;
    const on = lineStations.has(st.id) ? 1 : 0.5;
    const al = a * on;
    // 外层更大范围的柔暖光雾：亮度压低，衰减更慢，像散在夜色里的一片灯火
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
    g.addColorStop(0, 'rgba(255, 206, 112, ' + (0.28 * al).toFixed(3) + ')');
    g.addColorStop(0.22, 'rgba(255, 168, 64, ' + (0.24 * al).toFixed(3) + ')');
    g.addColorStop(0.52, 'rgba(255, 126, 30, ' + (0.15 * al).toFixed(3) + ')');
    g.addColorStop(0.82, 'rgba(255, 112, 26, ' + (0.05 * al).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 100, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    if (is25) ctx.ellipse(q.x, q.y, r, r * P25.sp, 0, 0, PI2);
    else ctx.arc(q.x, q.y, r, 0, PI2);
    ctx.fill();
    // 灯芯：小范围暖黄光点，比原来更淡
    const r2 = r * 0.2;
    const g2 = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r2);
    g2.addColorStop(0, 'rgba(255, 238, 178, ' + (0.22 * al).toFixed(3) + ')');
    g2.addColorStop(0.5, 'rgba(255, 208, 116, ' + (0.10 * al).toFixed(3) + ')');
    g2.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g2;
    ctx.beginPath();
    if (is25) ctx.ellipse(q.x, q.y, r2, r2 * P25.sp, 0, 0, PI2);
    else ctx.arc(q.x, q.y, r2, 0, PI2);
    ctx.fill();
    ctx.globalCompositeOperation = 'screen';
  }
  // 特殊枢纽夜景：火车站暖黄、机场冷白的地面光晕（范围收一点，亮度与街区灯协调）
  for (const area of (S.specialAreas || [])) {
    if (!area || !area.open) continue;
    const b = areaBBox2D(area);
    if (!(b.w > 0 && b.h > 0)) continue;
    const q = proj25((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    const k = is25 ? q.k : 1;
    const air = area.kind === 'airport';
    const r = (air ? 64 : 50) * k;
    const al = a * (air ? 0.42 : 0.44);
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
    if (air) {
      g.addColorStop(0, 'rgba(214,232,255,' + (0.62 * al).toFixed(3) + ')');
      g.addColorStop(0.35, 'rgba(150,194,255,' + (0.42 * al).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(96,150,255,0)');
    } else {
      g.addColorStop(0, 'rgba(255,214,130,' + (0.66 * al).toFixed(3) + ')');
      g.addColorStop(0.35, 'rgba(255,166,64,' + (0.44 * al).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,120,24,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    if (is25) ctx.ellipse(q.x, q.y, r, r * P25.sp, 0, 0, PI2);
    else ctx.arc(q.x, q.y, r, 0, PI2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBackdrop25(c) {
  const d = daylightInfo();
  const mixC = function (a, b, k) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')';
  };
  const g = c.createRadialGradient(W * 0.5, H * 0.46, 40, W * 0.5, H * 0.52, Math.max(W, H) * 0.8);
  g.addColorStop(0, mixC([44, 62, 88], [30, 43, 72], d.night));
  g.addColorStop(0.5, mixC([27, 41, 60], [17, 26, 46], d.night));
  g.addColorStop(1, mixC([10, 16, 25], [7, 11, 21], d.night));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  if (d.warm > 0.01) {
    // 黎明 / 黄昏：城市背后天空一侧泛起暖色
    const dawnSide = d.dawn >= d.dusk;
    const cx = dawnSide ? 0 : W, cy = H * 0.72;
    const g2 = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.9);
    const a = d.warm * 0.22;
    g2.addColorStop(0, 'rgba(255, 132, 76, ' + a.toFixed(3) + ')');
    g2.addColorStop(0.5, 'rgba(180, 92, 110, ' + (a * 0.35).toFixed(3) + ')');
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.save();
    c.globalCompositeOperation = 'screen';
    c.fillStyle = g2;
    c.fillRect(0, 0, W, H);
    c.restore();
  }
}

/* 悬浮地块：底面柔和投影 + 一圈有厚度的侧面 + 顶边高光 */
function drawSlab25(c) {
  const T = P25.thick;
  const mb = mapRect();
  const top = [proj25(mb.x0, mb.y0), proj25(mb.x1, mb.y0), proj25(mb.x1, mb.y1), proj25(mb.x0, mb.y1)];
  const bot = [proj25(mb.x0, mb.y0, -T), proj25(mb.x1, mb.y0, -T), proj25(mb.x1, mb.y1, -T), proj25(mb.x0, mb.y1, -T)];
  // 悬空投影
  c.save();
  c.beginPath();
  bot.forEach((p, i) => i ? c.lineTo(p.x, p.y + 10) : c.moveTo(p.x, p.y + 10));
  c.closePath();
  c.shadowColor = 'rgba(0,0,0,0.62)';
  c.shadowBlur = animScale < 1 ? 16 : 46;
  c.shadowOffsetY = 22;
  c.fillStyle = 'rgba(5,8,13,0.9)';
  c.fill();
  c.restore();
  // 地块侧面（北 / 东 / 南 / 西）
  const sideCols = ['#2b3542', '#18202b', '#111821', '#222b37'];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    c.beginPath();
    c.moveTo(top[i].x, top[i].y); c.lineTo(top[j].x, top[j].y);
    c.lineTo(bot[j].x, bot[j].y); c.lineTo(bot[i].x, bot[i].y);
    c.closePath();
    c.fillStyle = sideCols[i];
    c.fill();
  }
  // 顶面外沿高光，强调悬浮板的边界
  c.beginPath();
  top.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
  c.closePath();
  c.strokeStyle = 'rgba(255,255,255,0.30)';
  c.lineWidth = 1.3;
  c.stroke();
}

/* 地面：逐格填色并封住格间细缝；水面沿陆地一侧压暗一圈 */
function drawGround25(c) {
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const x0 = cell.x, y0 = cell.y, x1 = x0 + cell.w, y1 = y0 + cell.h;
    let colr;
    if (cell.type === 'water') colr = GROUND25.water;
    else if (cell.terrain === 'mountain') colr = GROUND25.mountain;
    else if (cell.type === 'suburb') colr = hash25(cell.col, cell.row, 21) < 0.5 ? '#CEDBA8' : '#C5D5A0';
    else if (cell.type === 'residential' && !lotBuilt(cell)) colr = hash25(cell.col, cell.row, 23) < 0.5 ? '#CAD8B2' : '#C5D4AC';   // 留空的宅间绿地
    else colr = GROUND25[cell.type] || '#DDD8CD';
    quadPath25(c, x0, y0, x1, y1);
    c.fillStyle = colr;
    c.fill();
    if (animScale >= 1) {
      c.strokeStyle = colr;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  // 河岸内侧的深色收边
  c.save();
  c.strokeStyle = 'rgba(44,84,108,0.42)';
  c.lineWidth = 1.6;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cell = cells[r * cols + col];
      if (cell.type !== 'water') continue;
      const x0 = cell.x, y0 = cell.y, x1 = x0 + cell.w, y1 = y0 + cell.h;
      const nb = (cc, rr) => (cc >= 0 && cc < cols && rr >= 0 && rr < rows) ? cells[rr * cols + cc] : null;
      const land = q => q && q.type !== 'water';
      const p0 = proj25(x0, y0), p1 = proj25(x1, y0), p2 = proj25(x1, y1), p3 = proj25(x0, y1);
      const segs = [];
      if (land(nb(col, r - 1))) segs.push([p0, p1]);
      if (land(nb(col, r + 1))) segs.push([p3, p2]);
      if (land(nb(col - 1, r))) segs.push([p0, p3]);
      if (land(nb(col + 1, r))) segs.push([p1, p2]);
      for (const sg of segs) {
        c.beginPath();
        c.moveTo(sg[0].x, sg[0].y); c.lineTo(sg[1].x, sg[1].y);
        c.stroke();
      }
    }
  }
  c.restore();
}

/* 按景深（旋转后的前后距离）从远到近排序：斜视角下不能按行号顺序画 */
function cellOrder(cells) {
  const order = new Array(cells.length);
  for (let i = 0; i < cells.length; i++) order[i] = i;
  const wcy = P25.wcy;
  const depth = cell => wcy - (cell.y + cell.h / 2);   // 越靠北（y 越小）越远
  order.sort((ia, ib) => depth(cells[ib]) - depth(cells[ia]));
  return order;
}

/* 2.5D 任意长方体：给特殊区域（火车站站房 / 机场跑道与航站楼）拼体块用 */
function box25(c, x0, y0, x1, y1, z0, z1, roof, south, side) {
  const g0 = proj25(x0, y0, z0), g1 = proj25(x1, y0, z0), g2 = proj25(x1, y1, z0), g3 = proj25(x0, y1, z0);
  const t0 = proj25(x0, y0, z1), t1 = proj25(x1, y0, z1), t2 = proj25(x1, y1, z1), t3 = proj25(x0, y1, z1);
  const face = function (a, b, d, e, col) {
    c.beginPath();
    c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y);
    c.closePath();
    c.fillStyle = col; c.fill();
    c.strokeStyle = col; c.lineWidth = 0.7; c.stroke();
  };
  face(g0, g1, t1, t0, side);       // 北
  face(g1, g2, t2, t1, side);       // 东
  face(g0, g3, t3, t0, side);       // 西
  face(g3, g2, t2, t3, south);      // 南（朝向镜头）
  face(t0, t1, t2, t3, roof);       // 顶
}

/* 2.5D 火车站：横放 / 竖放都沿长边展开站房，中央钟楼，侧面月台雨棚 */
function drawRailArea25(c, area) {
  const b = areaBBox2D(area);
  if (!(b.w > 0 && b.h > 0)) return;
  const x0 = b.x0, y0 = b.y0, x1 = b.x1, y1 = b.y1, W = b.w, H = b.h;
  if (b.horiz) {
    box25(c, x0 + 0.07 * W, y0 + 0.26 * H, x1 - 0.07 * W, y1 - 0.25 * H, 0, 1.3, '#D2C1A8', '#AD9A82', '#8C7B66');
    box25(c, x0 + 0.13 * W, y0 + 0.30 * H, x1 - 0.13 * W, y1 - 0.54 * H, 0, 13.0, '#D3A58C', '#B07F68', '#8D6452');
    box25(c, x0 + 0.10 * W, y0 + 0.27 * H, x1 - 0.10 * W, y1 - 0.51 * H, 13.0, 14.6, '#B76E55', '#9A5844', '#7C4635');
    box25(c, x0 + 0.39 * W, y0 + 0.32 * H, x0 + 0.61 * W, y1 - 0.56 * H, 14.6, 20.2, '#D9B592', '#B58C6C', '#916D54');
    box25(c, x0 + 0.36 * W, y0 + 0.29 * H, x0 + 0.64 * W, y1 - 0.53 * H, 20.2, 21.8, '#8FA6B4', '#6F8494', '#566A7A');
    // 南侧月台雨棚
    box25(c, x0 + 0.15 * W, y1 - 0.47 * H, x1 - 0.15 * W, y1 - 0.28 * H, 2.6, 3.8, '#9BB4C5', '#7B92A4', '#62798A');
  } else {
    box25(c, x0 + 0.26 * W, y0 + 0.08 * H, x1 - 0.26 * W, y1 - 0.08 * H, 0, 1.3, '#D2C1A8', '#AD9A82', '#8C7B66');
    box25(c, x0 + 0.29 * W, y0 + 0.12 * H, x1 - 0.29 * W, y1 - 0.16 * H, 0, 13.0, '#D3A58C', '#B07F68', '#8D6452');
    box25(c, x0 + 0.26 * W, y0 + 0.10 * H, x1 - 0.26 * W, y1 - 0.13 * H, 13.0, 14.6, '#B76E55', '#9A5844', '#7C4635');
    box25(c, x0 + 0.34 * W, y0 + 0.38 * H, x1 - 0.34 * W, y0 + 0.64 * H, 14.6, 20.2, '#D9B592', '#B58C6C', '#916D54');
    box25(c, x0 + 0.31 * W, y0 + 0.35 * H, x1 - 0.31 * W, y0 + 0.67 * H, 20.2, 21.8, '#8FA6B4', '#6F8494', '#566A7A');
    // 东侧月台雨棚
    box25(c, x1 - 0.47 * W, y0 + 0.14 * H, x1 - 0.28 * W, y1 - 0.14 * H, 2.6, 3.8, '#9BB4C5', '#7B92A4', '#62798A');
  }
}

/* 2.5D 机场：2×2 地块——下排跑道（虚线中线）、上排停机坪 + 航站楼 + 塔台 */
function drawAirportArea25(c, area) {
  const b = areaBBox2D(area);
  if (!(b.w > 0 && b.h > 0)) return;
  const x0 = b.x0, y0 = b.y0, x1 = b.x1, y1 = b.y1, W = b.w, H = b.h;
  // 停机坪底座与跑道
  box25(c, x0 + 0.035 * W, y0 + 0.06 * H, x1 - 0.035 * W, y0 + 0.57 * H, 0, 0.9, '#C9D3DE', '#A9B6C4', '#8B99A9');
  box25(c, x0 + 0.025 * W, y0 + 0.65 * H, x1 - 0.025 * W, y1 - 0.045 * H, 0, 0.8, '#505C6C', '#3C4654', '#2E3742');
  // 跑道中线虚线
  c.save();
  c.strokeStyle = 'rgba(255,255,255,0.86)';
  c.lineWidth = 2.2;
  c.setLineDash([7, 6]);
  const ra = proj25(x0 + 0.10 * W, y0 + 0.83 * H, 0.95), rb = proj25(x1 - 0.10 * W, y0 + 0.83 * H, 0.95);
  c.beginPath(); c.moveTo(ra.x, ra.y); c.lineTo(rb.x, rb.y); c.stroke();
  c.setLineDash([]);
  c.restore();
  // 航站楼（主楼 + 蓝色采光顶）与塔台
  box25(c, x0 + 0.10 * W, y0 + 0.15 * H, x0 + 0.56 * W, y0 + 0.44 * H, 0.9, 8.2, '#E2EAF2', '#B5C4D3', '#93A5B8');
  box25(c, x0 + 0.13 * W, y0 + 0.18 * H, x0 + 0.53 * W, y0 + 0.25 * H, 8.2, 9.4, '#7FA1C2', '#64819F', '#4D6986');
  box25(c, x0 + 0.68 * W, y0 + 0.22 * H, x0 + 0.78 * W, y0 + 0.31 * H, 0.9, 10.0, '#D6DEE8', '#ACB9C8', '#8A98A8');
  box25(c, x0 + 0.65 * W, y0 + 0.19 * H, x0 + 0.81 * W, y0 + 0.34 * H, 10.0, 13.2, '#8FB7D9', '#6E96BA', '#52789A');
  box25(c, x0 + 0.69 * W, y0 + 0.22 * H, x0 + 0.77 * W, y0 + 0.31 * H, 13.2, 14.2, '#C7D4E0', '#9FB0C0', '#7F91A3');
}

function drawBuildings25D(c) {
  const cells = S.cells;
  const order = cellOrder(cells);
  const allowModel = animScale === 1;    // 视角切换动画期间用简化体块，保证帧率
  const mtn = ensureMountains25();
  const drawnAreas = new Set();
  for (let k = 0; k < order.length; k++) {
    const cell = cells[order[k]];
    if (cell.type === 'water') continue;
    if (cell.area) {
      // 特殊区域（火车站 / 机场）整块只画一次，按最远一格参与景深排序
      const ar = cell.area;
      if (drawnAreas.has(ar.id)) continue;
      drawnAreas.add(ar.id);
      if (ar.kind === 'rail') drawRailArea25(c, ar);
      else if (ar.kind === 'airport') drawAirportArea25(c, ar);
      continue;
    }
    if (cell.terrain === 'mountain') {
      const rec = mtn.map.get(order[k]);
      if (rec) drawMountainPatch25(c, rec);
      continue;
    }
    if (cell.type === 'suburb' && !(allowModel && slotModel('suburb'))) continue;   // 郊区：默认只留绿色色块，不建模
    if (cell.type === 'residential' && !lotBuilt(cell)) continue;                   // 留空宅间绿地：不起楼
    const m = cellModel(cell);
    const mod = allowModel ? slotModel(cell.type) : null;
    if (mod) drawBuildingModel25(c, cell, m, mod);
    else drawBuilding25(c, cell, m);
  }
}

/* 建筑体块在地面上的占地（世界坐标矩形） */
function cellFoot(cell, m) {
  const w = cell.w, h = cell.h;
  let px, py;
  switch (m.kind) {
    case 'office':      px = 0.22; py = 0.20; break;
    case 'commercial':  px = 0.15; py = 0.16; break;
    case 'residential': px = 0.25; py = 0.22; break;
    case 'suburb':      px = 0.31; py = 0.27; break;
    case 'school':      px = 0.16; py = 0.18; break;
    case 'medical':     px = 0.22; py = 0.20; break;
    case 'park':        px = 0.05; py = 0.05; break;
    default:            px = 0.20; py = 0.20;
  }
  px += (m.r2 - 0.5) * 0.05;
  py += (m.r3 - 0.5) * 0.05;
  return { x: cell.x + w * px, y: cell.y + h * py, w: w * (1 - px * 2), h: h * (1 - py * 2) };
}

/* 一个极简建筑体块：地面淡影 + 四面墙（远到近）+ 受光屋顶
   不画窗、门、招牌；按区域类型轻轻染色，高低由 cellModel 决定 */
function drawBuilding25(c, cell, m) {
  const fp = cellFoot(cell, m);
  const x0 = fp.x, y0 = fp.y, x1 = fp.x + fp.w, y1 = fp.y + fp.h;
  const g = [proj25(x0, y0), proj25(x1, y0), proj25(x1, y1), proj25(x0, y1)];
  const z = [proj25(x0, y0, m.h), proj25(x1, y0, m.h), proj25(x1, y1, m.h), proj25(x0, y1, m.h)];
  const midG = proj25((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const midR = proj25((x0 + x1) / 2, (y0 + y1) / 2, m.h);
  const Hpx = midG.y - midR.y;
  if (Hpx < 0.4) return;

  const tint = TINT25[m.kind] || TINT25.residential;
  const jit = 0.94 + m.r3 * 0.1;
  const roofC = shade25(tint.roof, jit);
  const wallLit = shade25(tint.south, jit);
  const wallDark = shade25(tint.side, jit);

  const lite = animScale < 1;          // 过渡动画期间走简化画法，保证帧率

  // 地面淡影：光从左上方来，影子落向右下
  if (!lite) {
    const shx = Hpx * 0.46, shy = Hpx * 0.15;
    c.beginPath();
    c.moveTo(g[0].x + shx, g[0].y + shy);
    c.lineTo(g[1].x + shx, g[1].y + shy);
    c.lineTo(g[2].x + shx, g[2].y + shy);
    c.lineTo(g[3].x + shx, g[3].y + shy);
    c.closePath();
    c.fillStyle = 'rgba(10,14,20,0.16)';
    c.fill();
  }

  // 四个侧面按景深从远到近画，正面自然盖住背面
  const wcy = P25.wcy;
  const px = [x0, x1, x1, x0], py = [y0, y0, y1, y1];
  const nx4 = [0, 1, 0, -1], ny4 = [-1, 0, 1, 0];     // 北 / 东 / 南 / 西 四个面的外法线
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const visible = ny4[i] > 0;                        // 法线朝向镜头（正南方向）
    if (lite && !visible) continue;
    const mx2 = (px[i] + px[j]) / 2, my2 = (py[i] + py[j]) / 2;
    faces.push({
      i: i, j: j,
      d: wcy - my2,
      col: (nx4[i] < 0) ? wallLit : wallDark          // 朝屏幕左的墙面受光
    });
  }
  if (!lite) faces.sort((a, b) => b.d - a.d);
  for (const f of faces) {
    const i = f.i, j = f.j;
    c.beginPath();
    c.moveTo(g[i].x, g[i].y); c.lineTo(g[j].x, g[j].y);
    c.lineTo(z[j].x, z[j].y); c.lineTo(z[i].x, z[i].y);
    c.closePath();
    c.fillStyle = f.col;
    c.fill();
  }
  // 受光屋顶
  c.beginPath();
  c.moveTo(z[0].x, z[0].y); c.lineTo(z[1].x, z[1].y);
  c.lineTo(z[2].x, z[2].y); c.lineTo(z[3].x, z[3].y);
  c.closePath();
  c.fillStyle = roofC;
  c.fill();
  c.strokeStyle = roofC;
  c.lineWidth = 0.8;
  c.stroke();
}

/* 合并后的低多边形山体：相邻山地格共用格点高度，一整簇山连成一张连续曲面。
   每格拆成 4 个三角坡面（北/西/东/南），坡面按固定光照预计算颜色，绘制时直接投影填充 */
function ensureMountains25() {
  if (MTN25 && MTN25Ref === S.cells) return MTN25;
  MTN25Ref = S.cells;
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  const CW = GRID.cw, CH = GRID.ch;
  const peak = new Float32Array(cells.length);
  let any = false;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].terrain === 'mountain') { peak[i] = cellModel(cells[i]).h; any = true; }
  }
  if (!any) { MTN25 = { list: [], map: new Map(), peaks: [] }; return MTN25; }

  // 山脚收坡：贴着边缘的格子降低一些、并和邻格高度做一次平滑，让整簇山从外围向里隆起，不再是一颗颗独立尖锥
  const hgt = new Float32Array(cells.length);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const i = r * cols + col;
      if (peak[i] <= 0) continue;
      let sum8 = 0, cnt8 = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const cc = col + dc, rr2 = r + dr;
          if (cc < 0 || rr2 < 0 || cc >= cols || rr2 >= rows) continue;
          const j = rr2 * cols + cc;
          if (peak[j] > 0) { sum8 += peak[j]; cnt8++; }
        }
      }
      const sm = 0.60 * peak[i] + (cnt8 ? 0.40 * sum8 / cnt8 : 0.40 * peak[i]);
      const f = cnt8 >= 7 ? 1.06 : cnt8 >= 5 ? 0.86 : cnt8 >= 3 ? 0.64 : 0.48;
      hgt[i] = sm * f;
    }
  }
  // 格点高度：取相邻山地格峰高的平均，并按相邻山地格数收边（山脚低、山腰高），相邻格共用同一格点
  const taper = [0, 0.28, 0.52, 0.76, 0.92];
  const V = new Float32Array((cols + 1) * (rows + 1));
  for (let vr = 0; vr <= rows; vr++) {
    for (let vc = 0; vc <= cols; vc++) {
      let sum = 0, cnt = 0;
      for (let dr = -1; dr <= 0; dr++) {
        const r = vr + dr; if (r < 0 || r >= rows) continue;
        for (let dc = -1; dc <= 0; dc++) {
          const c = vc + dc; if (c < 0 || c >= cols) continue;
          const i = r * cols + c;
          if (hgt[i] > 0) { sum += hgt[i]; cnt++; }
        }
      }
      if (cnt) V[vr * (cols + 1) + vc] = (sum / cnt) * taper[cnt];
    }
  }

  // 山体光照：光从左前上方来，左坡亮、右坡暗，南坡次亮、北坡收在阴影里
  const L = (function () {
    const lx = -0.58, ly = 0.24, lz = 0.66, n = Math.hypot(lx, ly, lz);
    return { x: lx / n, y: ly / n, z: lz / n };
  })();
  const rgbLit = [214, 198, 162], rgbMid = [164, 146, 112], rgbDark = [118, 104, 84];
  const faceCol = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const len = Math.hypot(nx, ny, nz) || 1;
    const dot = (nx * L.x + ny * L.y + nz * L.z) / len;
    const k = Math.max(0, Math.min(1, (dot - 0.16) / 0.80));
    let r, g, bl;
    if (k < 0.5) {
      const u = k * 2;
      r = rgbDark[0] + (rgbMid[0] - rgbDark[0]) * u;
      g = rgbDark[1] + (rgbMid[1] - rgbDark[1]) * u;
      bl = rgbDark[2] + (rgbMid[2] - rgbDark[2]) * u;
    } else {
      const u = (k - 0.5) * 2;
      r = rgbMid[0] + (rgbLit[0] - rgbMid[0]) * u;
      g = rgbMid[1] + (rgbLit[1] - rgbMid[1]) * u;
      bl = rgbMid[2] + (rgbLit[2] - rgbMid[2]) * u;
    }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')';
  };

  const list = [], map = new Map();
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const i = r * cols + col;
      if (peak[i] <= 0) continue;
      const cell = cells[i];
      const x0 = cell.x, y0 = cell.y, x1 = x0 + CW, y1 = y0 + CH;
      const z0 = V[r * (cols + 1) + col], z1 = V[r * (cols + 1) + col + 1];
      const z2 = V[(r + 1) * (cols + 1) + col + 1], z3 = V[(r + 1) * (cols + 1) + col];
      const zc = hgt[i] * 1.05 + 1;
      const pw = [
        [x0, y0, z0], [x1, y0, z1], [x1, y1, z2], [x0, y1, z3],
        [(x0 + x1) / 2, (y0 + y1) / 2, zc]
      ];
      const fc = [
        faceCol(pw[0], pw[1], pw[4]),   // 北坡
        faceCol(pw[0], pw[4], pw[3]),   // 西坡
        faceCol(pw[1], pw[2], pw[4]),   // 东坡
        faceCol(pw[2], pw[3], pw[4])    // 南坡
      ];
      const rec = { cell: cell, pw: pw, cols: fc };
      list.push(rec); map.set(i, rec);
    }
  }
  list.sort((a, b) => (a.cell.row - b.cell.row) || (a.cell.col - b.cell.col));   // 由北向南画

  // 2D 视图里每簇山只在山脊高点（局部最高格）画一个山峰符号，不再一格一个
  const peaks2d = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let col = 1; col < cols - 1; col++) {
      const i = r * cols + col;
      if (peak[i] <= 0) continue;
      let top = true;
      for (let k = 0; k < 4 && top; k++) {
        const j = i + [1, -1, cols, -cols][k];
        if (peak[j] > peak[i] || (peak[j] === peak[i] && j < i)) top = false;
      }
      if (top) peaks2d.push(i);
    }
  }
  MTN25 = { list: list, map: map, peaks: peaks2d };
  return MTN25;
}

function drawMountainPatch25(c, rec) {
  const pw = rec.pw;
  const p0 = proj25(pw[0][0], pw[0][1], pw[0][2]);
  const p1 = proj25(pw[1][0], pw[1][1], pw[1][2]);
  const p2 = proj25(pw[2][0], pw[2][1], pw[2][2]);
  const p3 = proj25(pw[3][0], pw[3][1], pw[3][2]);
  const pc = proj25(pw[4][0], pw[4][1], pw[4][2]);
  const tris = [[p0, p1, pc], [p0, pc, p3], [p1, p2, pc], [p2, p3, pc]];
  const cols = rec.cols;
  c.save();
  c.lineJoin = 'round';
  c.lineWidth = 0.7;
  for (let i = 0; i < 4; i++) {
    const tr = tris[i];
    c.beginPath();
    c.moveTo(tr[0].x, tr[0].y);
    c.lineTo(tr[1].x, tr[1].y);
    c.lineTo(tr[2].x, tr[2].y);
    c.closePath();
    c.fillStyle = cols[i];
    c.fill();
    c.strokeStyle = cols[i];        // 同色描边封住坡面之间的细缝
    c.stroke();
  }
  c.restore();
}

/* 满意度图层（2.5D）：按分格满意度着色，红=不满意、黄=一般、绿=满意 */
function drawSatis25D() {
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  drawSlab25(ctx);
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const x0 = cell.x, y0 = cell.y, x1 = x0 + cell.w, y1 = y0 + cell.h;
    let fill;
    if (cell.type === 'water') fill = GROUND25.water;
    else if (cell.terrain === 'mountain') fill = GROUND25.mountain;
    else if (cell.area) fill = '#D7DEE8';
    else if (cell.dev === false || cell.type === 'suburb') fill = '#DDE3CD';
    else fill = satColor(satMap[i] == null ? 50 : satMap[i]);
    quadPath25(ctx, x0, y0, x1, y1);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const mtn = ensureMountains25();
  for (let k = 0; k < mtn.list.length; k++) drawMountainPatch25(ctx, mtn.list[k]);
}

/* 需求图层：地面格按需求着色（红=到达多、蓝=出发多），山地仍是山丘 */
function drawDemand25D() {
  const h = S.time / 60;
  const cells = S.cells, cols = GRID.cols, rows = GRID.rows;
  drawSlab25(ctx);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cell = cells[r * cols + col];
      const x0 = cell.x, y0 = cell.y, x1 = x0 + cell.w, y1 = y0 + cell.h;
      let fill;
      if (cell.type === 'water') fill = '#6E94AE';
      else if (cell.terrain === 'mountain') fill = GROUND25.mountain;
      else {
        const gv = Math.min(1, cellGen(cell, h) / FLOW_VIS);
        const av = Math.min(1, cellAttr(cell, h) / FLOW_VIS);
        const diff = av - gv;
        const mag = Math.min(1, Math.abs(diff) / DEMAND_FULL);
        fill = mag < 0.06 ? hexA(DEMAND_BAL, 0.62)
                          : hexA(diff > 0 ? DEMAND_RED : DEMAND_BLUE, 0.30 + mag * 0.68);
      }
      quadPath25(ctx, x0, y0, x1, y1);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  const mtn = ensureMountains25();
  for (let k = 0; k < mtn.list.length; k++) drawMountainPatch25(ctx, mtn.list[k]);
}

/* ---------- 网格地图 ---------- */
/* 满意度图层（2D）：用红→黄→绿表示每格居民满意度 */
function drawSatisCells() {
  const cells = S.cells;
  ctx.save();
  ctx.globalAlpha = 0.86;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.type === 'water' || cell.terrain === 'mountain') continue;
    rr(ctx, cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2, 3);
    const urban = cell.dev !== false && cell.type !== 'suburb';
    ctx.fillStyle = cell.area ? '#D7DEE8' : (urban ? satColor(satMap[i] == null ? 50 : satMap[i]) : '#E8E3D8');
    ctx.fill();
  }
  ctx.restore();
}

/* 特殊区域（火车站 / 机场）在地面上的标识：2D 用轨道 / 跑道图案，2.5D 另有立体建筑 */
function areaBBox2D(area) {
  const cells = S.cells, arr = area.cells || [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, minC = 1e9, maxC = -1e9, minR = 1e9, maxR = -1e9;
  for (let k = 0; k < arr.length; k++) {
    const c = cells[arr[k]];
    if (!c) continue;
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h);
    minC = Math.min(minC, c.col); maxC = Math.max(maxC, c.col);
    minR = Math.min(minR, c.row); maxR = Math.max(maxR, c.row);
  }
  return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0, minC: minC, maxC: maxC, minR: minR, maxR: maxR, horiz: maxC > minC };
}

function drawSpecialGround2D() {
  const areas = S.specialAreas || [];
  if (!areas.length) return;
  const dim = S.layer === 'flow';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = dim ? 0.3 : 1;
  for (let a = 0; a < areas.length; a++) {
    const area = areas[a];
    if (!area || !area.open) continue;
    const b = areaBBox2D(area);
    if (!(b.w > 0 && b.h > 0)) continue;
    const cw = GRID.cw, ch = GRID.ch;
    if (area.kind === 'rail') {
      // 铁路轨道：两条钢轨 + 枕木，沿两格的长边贯通
      const across = ch * 0.11;
      if (b.horiz) {
        const cy = b.y0 + b.h * 0.76;
        ctx.strokeStyle = 'rgba(74,46,28,0.55)';
        ctx.lineWidth = Math.max(1.4, ch * 0.085);
        for (let x = b.x0 + b.w * 0.05; x <= b.x1 - b.w * 0.03; x += ch * 0.27) {
          ctx.beginPath(); ctx.moveTo(x, cy - ch * 0.20); ctx.lineTo(x, cy + ch * 0.20); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(52,32,20,0.92)';
        ctx.lineWidth = Math.max(1.3, ch * 0.065);
        for (const dy of [-across, across]) {
          ctx.beginPath(); ctx.moveTo(b.x0 + b.w * 0.04, cy + dy); ctx.lineTo(b.x1 - b.w * 0.04, cy + dy); ctx.stroke();
        }
      } else {
        const cx = b.x0 + b.w * 0.76;
        ctx.strokeStyle = 'rgba(74,46,28,0.55)';
        ctx.lineWidth = Math.max(1.4, cw * 0.085);
        for (let y = b.y0 + b.h * 0.05; y <= b.y1 - b.h * 0.03; y += cw * 0.27) {
          ctx.beginPath(); ctx.moveTo(cx - cw * 0.20, y); ctx.lineTo(cx + cw * 0.20, y); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(52,32,20,0.92)';
        ctx.lineWidth = Math.max(1.3, cw * 0.065);
        for (const dx of [-across, across]) {
          ctx.beginPath(); ctx.moveTo(cx + dx, b.y0 + b.h * 0.04); ctx.lineTo(cx + dx, b.y1 - b.h * 0.04); ctx.stroke();
        }
      }
      // 站房月台：一块浅色站台条，贴着轨道
      ctx.fillStyle = 'rgba(245,231,208,0.78)';
      if (b.horiz) {
        rr(ctx, b.x0 + b.w * 0.10, b.y0 + b.h * 0.55, b.w * 0.80, b.h * 0.15, 2); ctx.fill();
      } else {
        rr(ctx, b.x0 + b.w * 0.55, b.y0 + b.h * 0.10, b.w * 0.15, b.h * 0.80, 2); ctx.fill();
      }
    } else if (area.kind === 'airport') {
      // 机场：下排整条跑道（虚线中线 + 两端阈值标线）+ 上排停机坪
      const ry = b.y0 + b.h * 0.75, rh = ch * 0.30;
      ctx.fillStyle = 'rgba(52,62,78,0.86)';
      rr(ctx, b.x0 + b.w * 0.025, ry - rh / 2, b.w * 0.95, rh, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = Math.max(1, ch * 0.035);
      rr(ctx, b.x0 + b.w * 0.042, ry - rh / 2 + 2.5, b.w * 0.916, rh - 5, 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.86)';
      ctx.lineWidth = Math.max(1.4, ch * 0.05);
      ctx.setLineDash([Math.max(4, cw * 0.28), Math.max(4, cw * 0.22)]);
      ctx.beginPath(); ctx.moveTo(b.x0 + b.w * 0.10, ry); ctx.lineTo(b.x1 - b.w * 0.10, ry); ctx.stroke();
      ctx.setLineDash([]);
      // 跑道两端的阈值条
      for (const ex of [b.x0 + b.w * 0.07, b.x1 - b.w * 0.07]) {
        for (let k = 0; k < 3; k++) {
          const yy = ry - rh * 0.28 + k * rh * 0.28;
          ctx.beginPath(); ctx.moveTo(ex, yy); ctx.lineTo(ex, yy + rh * 0.12); ctx.stroke();
        }
      }
      // 停机坪（上排）
      ctx.fillStyle = 'rgba(224,233,243,0.72)';
      rr(ctx, b.x0 + b.w * 0.52, b.y0 + b.h * 0.12, b.w * 0.43, b.h * 0.34, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCells() {
  if (S.view === '25d') { drawCells25D(); return; }
  if (S.layer === 'demand') { drawDemandCells(); drawTerrain(); drawClusters(true); return; }
  if (S.layer === 'satis') { drawSatisCells(); drawTerrain(); drawClusters(true); return; }
  const h = S.time / 60;
  const dim = S.layer === 'flow';       // 客流图层把底图压暗，突出线路
  const cells = S.cells;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.type === 'water') continue;
    const t = TYPES[cell.type];
    const demand = Math.min(1, (cellGen(cell, h) * 0.5 + cellAttr(cell, h) * 0.5) / FLOW_VIS);
    rr(ctx, cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2, 3);
    const special = cell.type === 'rail' || cell.type === 'airport';
    ctx.fillStyle = hexA(t.color, dim ? 0.10 + demand * 0.08 : (special ? 0.60 + demand * 0.22 : 0.27 + demand * 0.42));
    ctx.fill();
  }
  drawSpecialGround2D();
  drawTerrain();
  drawClusters();
}

/* 区域簇：给每个片区描一圈轮廓线，并在靠近质心的那一格里只画一个符号
   这样即使颜色相近，也能一眼看出「这是一片商业区 / 公园 / 写字楼群」 */
function clusterSymbolRadius(cl) {
  const minDim = Math.min(GRID.cw, GRID.ch);
  if (cl.type === 'rail') return Math.min(minDim * 0.46, 11.2 + Math.log2(1 + cl.size) * 0.5);
  if (cl.type === 'airport') return Math.min(minDim * 0.52, 13.2 + Math.log2(1 + cl.size) * 0.5);
  return Math.min(minDim * 0.43, 8.8 + Math.log2(1 + cl.size) * 1.15);
}

function drawClusters(onlyOutline) {
  const clusters = S.clusters;
  if (!clusters || !clusters.length) return;
  const dim = S.layer === 'flow';
  const cells = S.cells;
  const cols = GRID.cols, rows = GRID.rows;
  ctx.save();

  // ---- 1) 轮廓：沿簇的外边缘描一圈（簇内相邻格之间的边不画）----
  const inset = 0.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = dim ? 1 : (onlyOutline ? 1.1 : 1.25);
  ctx.globalAlpha = dim ? 0.28 : (onlyOutline ? 0.55 : 0.7);
  for (let k = 0; k < clusters.length; k++) {
    const cl = clusters[k];
    const dark = TYPE_DARK[cl.type];
    if (!dark) continue;
    ctx.beginPath();
    for (let i = 0; i < cl.cells.length; i++) {
      const c = cl.cells[i];
      const x = c.x + inset, y = c.y + inset, w = c.w - inset * 2, h = c.h - inset * 2;
      const up = c.row > 0 && cells[(c.row - 1) * cols + c.col].cid === cl.id;
      const dn = c.row < rows - 1 && cells[(c.row + 1) * cols + c.col].cid === cl.id;
      const lf = c.col > 0 && cells[c.row * cols + c.col - 1].cid === cl.id;
      const rt = c.col < cols - 1 && cells[c.row * cols + c.col + 1].cid === cl.id;
      if (!up) { ctx.moveTo(x, y); ctx.lineTo(x + w, y); }
      if (!dn) { ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); }
      if (!lf) { ctx.moveTo(x, y); ctx.lineTo(x, y + h); }
      if (!rt) { ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); }
    }
    ctx.strokeStyle = dark;
    ctx.stroke();
  }

  if (onlyOutline) { ctx.restore(); return; }

  // ---- 2) 符号：一簇一个，画在 anchor 格中心 ----
  ctx.globalAlpha = 1;
  for (let k = 0; k < clusters.length; k++) drawClusterSymbol(clusters[k], dim);
  ctx.restore();
}

function drawClusterSymbol(cl, dim, px, py, pr, alpha) {
  const dark = TYPE_DARK[cl.type];
  if (!dark) return;
  const cell = cl.anchor;
  const cx = (px == null) ? cell.x + cell.w / 2 : px;
  const cy = (py == null) ? cell.y + cell.h / 2 : py;
  const r = (pr == null) ? clusterSymbolRadius(cl) : pr;
  const u = (r - 1.6) / 9.2;       // 图标坐标系缩放：以半径 9.2 设计
  ctx.save();
  ctx.globalAlpha = (dim ? 0.3 : 1) * (alpha == null ? 1 : alpha);

  // 白色底环 + 轻微投影
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, PI2);
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.shadowColor = 'rgba(18,28,42,0.3)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1.5;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // 类型色圆底
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.6, 0, PI2);
  ctx.fillStyle = dark;
  ctx.fill();

  // 白色图标
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  if (cl.type === 'office') {
    // 写字楼：高低两栋楼 + 窗格
    ctx.fillRect(cx - 5.4 * u, cy - 5.6 * u, 4.6 * u, 10.6 * u);
    ctx.fillRect(cx + 0.4 * u, cy - 1.4 * u, 5.2 * u, 6.4 * u);
    ctx.fillStyle = dark;
    for (let i = 0; i < 3; i++) ctx.fillRect(cx - 4.3 * u, cy - 4.2 * u + i * 2.6 * u, 2.4 * u, 1.2 * u);
    ctx.fillRect(cx + 1.6 * u, cy - 0.1 * u, 1.3 * u, 1.2 * u);
    ctx.fillRect(cx + 3.3 * u, cy - 0.1 * u, 1.3 * u, 1.2 * u);
    ctx.fillRect(cx + 1.6 * u, cy + 2.0 * u, 1.3 * u, 1.2 * u);
    ctx.fillRect(cx + 3.3 * u, cy + 2.0 * u, 1.3 * u, 1.2 * u);
  } else if (cl.type === 'commercial') {
    // 商业区：遮阳棚小店（梯形棚顶 + 波浪棚边 + 店身 + 门）
    ctx.beginPath();
    ctx.moveTo(cx - 5.0 * u, cy - 5.2 * u);
    ctx.lineTo(cx + 5.0 * u, cy - 5.2 * u);
    ctx.lineTo(cx + 6.3 * u, cy - 1.2 * u);
    ctx.lineTo(cx - 6.3 * u, cy - 1.2 * u);
    ctx.closePath();
    ctx.fill();
    const sw = 4.2 * u, sr = 2.0 * u;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * sw, cy - 1.2 * u, sr, 0, Math.PI);
      ctx.fill();
    }
    ctx.fillRect(cx - 4.4 * u, cy + 1.2 * u, 8.8 * u, 4.4 * u);
    ctx.fillStyle = dark;
    ctx.fillRect(cx - 1.4 * u, cy + 2.5 * u, 2.8 * u, 3.1 * u);
  } else if (cl.type === 'park') {
    // 公园：一团树冠 + 树干
    ctx.beginPath(); ctx.arc(cx, cy - 2.4 * u, 4.4 * u, 0, PI2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - 3.4 * u, cy + 0.6 * u, 3.0 * u, 0, PI2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3.4 * u, cy + 0.6 * u, 3.0 * u, 0, PI2); ctx.fill();
    ctx.fillRect(cx - 1.2 * u, cy + 2.6 * u, 2.4 * u, 4.0 * u);
  } else if (cl.type === 'medical') {
    // 医疗：白十字
    ctx.fillRect(cx - 1.9 * u, cy - 5.6 * u, 3.8 * u, 11.2 * u);
    ctx.fillRect(cx - 5.6 * u, cy - 1.9 * u, 11.2 * u, 3.8 * u);
  } else if (cl.type === 'school') {
    // 学区：学士帽 + 流苏
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6.0 * u);
    ctx.lineTo(cx + 6.6 * u, cy - 2.6 * u);
    ctx.lineTo(cx, cy + 0.8 * u);
    ctx.lineTo(cx - 6.6 * u, cy - 2.6 * u);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 3.4 * u, cy - 0.1 * u);
    ctx.lineTo(cx - 3.4 * u, cy + 3.2 * u);
    ctx.quadraticCurveTo(cx, cy + 6.0 * u, cx + 3.4 * u, cy + 3.2 * u);
    ctx.lineTo(cx + 3.4 * u, cy - 0.1 * u);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(cx + 5.7 * u, cy - 1.8 * u);
    ctx.lineTo(cx + 5.7 * u, cy + 2.6 * u);
    ctx.stroke();
  } else if (cl.type === 'rail') {
    // 火车站：列车车头（圆角车身 + 风挡 + 车灯 + 排障器 + 钢轨）
    rr(ctx, cx - 5.0 * u, cy - 6.2 * u, 10.0 * u, 10.6 * u, 2.8 * u);
    ctx.fill();
    ctx.fillStyle = dark;
    rr(ctx, cx - 3.4 * u, cy - 4.6 * u, 6.8 * u, 3.0 * u, 1.1 * u);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 2.8 * u, cy + 0.4 * u, 0.95 * u, 0, PI2);
    ctx.arc(cx + 2.8 * u, cy + 0.4 * u, 0.95 * u, 0, PI2);
    ctx.fill();
    rr(ctx, cx - 4.3 * u, cy + 2.4 * u, 8.6 * u, 1.9 * u, 0.8 * u);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.35 * u;
    ctx.beginPath();
    ctx.moveTo(cx - 5.8 * u, cy + 6.8 * u); ctx.lineTo(cx - 3.4 * u, cy + 5.0 * u);
    ctx.moveTo(cx + 5.8 * u, cy + 6.8 * u); ctx.lineTo(cx + 3.4 * u, cy + 5.0 * u);
    ctx.moveTo(cx - 6.0 * u, cy + 6.9 * u); ctx.lineTo(cx + 6.0 * u, cy + 6.9 * u);
    ctx.stroke();
  } else if (cl.type === 'airport') {
    // 机场：朝右上方起飞的客机剪影
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8.6 * u);
    ctx.quadraticCurveTo(1.45 * u, -7.4 * u, 1.45 * u, -4.4 * u);
    ctx.lineTo(1.45 * u, -1.6 * u);
    ctx.lineTo(8.4 * u, 2.1 * u);
    ctx.lineTo(8.4 * u, 3.6 * u);
    ctx.lineTo(1.4 * u, 1.6 * u);
    ctx.lineTo(1.15 * u, 4.8 * u);
    ctx.lineTo(3.6 * u, 6.5 * u);
    ctx.lineTo(3.6 * u, 7.8 * u);
    ctx.lineTo(0, 6.7 * u);
    ctx.lineTo(-3.6 * u, 7.8 * u);
    ctx.lineTo(-3.6 * u, 6.5 * u);
    ctx.lineTo(-1.15 * u, 4.8 * u);
    ctx.lineTo(-1.4 * u, 1.6 * u);
    ctx.lineTo(-8.4 * u, 3.6 * u);
    ctx.lineTo(-8.4 * u, 2.1 * u);
    ctx.lineTo(-1.45 * u, -1.6 * u);
    ctx.lineTo(-1.45 * u, -4.4 * u);
    ctx.quadraticCurveTo(-1.45 * u, -7.4 * u, 0, -8.6 * u);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* 地形层：河流（水面）与山地（半透明盖在区域颜色之上） */
function drawTerrain() {
  const cells = S.cells;
  const dim = S.layer === 'flow';
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.type === 'water') {
      rr(ctx, cell.x + 0.8, cell.y + 0.8, cell.w - 1.6, cell.h - 1.6, 3);
      ctx.fillStyle = dim ? 'rgba(126,183,214,0.42)' : '#9CCEE8';
      ctx.fill();
    }
  }
  // 山地：整簇铺成连续色块，只在山脊高点画一个山峰符号，看起来是一整片山脉而不是一格格三角形
  const mtn = ensureMountains25();
  if (!mtn.peaks.length) return;
  ctx.fillStyle = dim ? 'rgba(120,104,84,0.16)' : 'rgba(138,117,92,0.42)';
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.terrain !== 'mountain') continue;
    ctx.fillRect(cell.x - 0.5, cell.y - 0.5, cell.w + 1, cell.h + 1);
  }
  for (let k = 0; k < mtn.peaks.length; k++) {
    const cell = cells[mtn.peaks[k]];
    const rr2 = Math.min(cell.w, cell.h) * 0.30;
    const cx = cell.x + cell.w / 2, by = cell.y + cell.h / 2 + rr2 * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, by - rr2 * 1.7);
    ctx.lineTo(cx + rr2, by);
    ctx.lineTo(cx - rr2, by);
    ctx.closePath();
    ctx.fillStyle = dim ? 'rgba(96,80,62,0.28)' : 'rgba(96,80,62,0.66)';
    ctx.fill();
    // 山脊受光面
    ctx.beginPath();
    ctx.moveTo(cx, by - rr2 * 1.7);
    ctx.lineTo(cx, by);
    ctx.lineTo(cx - rr2, by);
    ctx.closePath();
    ctx.fillStyle = dim ? 'rgba(255,255,255,0.05)' : 'rgba(255,246,228,0.26)';
    ctx.fill();
  }
}

/* ---------- 目的地统计图层：每格只涂一个颜色 ----------
   红色 = 到达（吸引）多于出发，蓝色 = 出发多于到达，深浅 = 不平衡的大小（|到达 - 出发|） */
const DEMAND_RED = '#E4572E';    // 到达多于出发
const DEMAND_BLUE = '#2E86DE';   // 出发多于到达
const DEMAND_BAL = '#C8D2DE';    // 基本平衡的中性灰
const DEMAND_FULL = 0.45;        // |到达-出发| 归一化值达到多少时颜色最深

function drawDemandCell(cell, gv, av) {
  const pad = 1;
  const x = cell.x + pad, y = cell.y + pad, w = cell.w - pad * 2, h = cell.h - pad * 2;
  const diff = av - gv;                                  // >0 到达更多，<0 出发更多
  const mag = Math.min(1, Math.abs(diff) / DEMAND_FULL);
  rr(ctx, x, y, w, h, 3);
  if (mag < 0.06) {
    ctx.fillStyle = hexA(DEMAND_BAL, 0.55);
  } else {
    ctx.fillStyle = hexA(diff > 0 ? DEMAND_RED : DEMAND_BLUE, 0.16 + mag * 0.8);
  }
  ctx.fill();
}

function drawDemandCells() {
  const h = S.time / 60;
  const cells = S.cells;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.type === 'water') continue;
    const gv = Math.min(1, cellGen(cell, h) / FLOW_VIS);
    const av = Math.min(1, cellAttr(cell, h) / FLOW_VIS);
    drawDemandCell(cell, gv, av);
  }
}

/* 客流图层：线宽按「该线今日客流 ÷ 全部线路今日总客流」的比例来定
   占比 0 → 5px，占比 100%（只有一条线在跑）→ 28px，中间线性过渡 */
const FLOW_MIN_W = 5, FLOW_MAX_W = 28;
function flowTotal() {
  let t = 0;
  for (let i = 0; i < S.lines.length; i++) t += Math.max(0, S.lines[i].riders || 0);
  return t;
}
function flowShare(line) {
  const t = flowTotal();
  if (t <= 0) return 0;
  return Math.max(0, Math.min(1, (line.riders || 0) / t));
}
function flowWidth(line) {
  return FLOW_MIN_W + (FLOW_MAX_W - FLOW_MIN_W) * flowShare(line);
}

function drawLines() {
  if (P25.on && S.layer === 'map') return;      // 2.5D 区域地图：高架线在建筑之后绘制（drawLineGuides25D）
  drawLinesCore();
}
function drawLinesCore() {
  const flow = S.layer === 'flow';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of S.lines) {
    if (line.build || !lineLive(line)) continue;  // 新建线路还没通车：由施工轨道（虚线 + 进度）显示
    // 正在延长的线路交给 overlay 的「绘制中」样式显示；改线时旧线仍照常显示（压暗）
    if (S.drawing && S.drawing.mode === 'extend' && S.drawing.editLineId === line.id) continue;
    const dim = (S.drawing && S.drawing.mode === 'redraw' && S.drawing.editLineId === line.id) ? 0.42 : 1;
    const w = flow ? flowWidth(line) : 7;
    const ec = edgeCountOf(line);
    const paths = [];
    for (let i = 0; i < ec; i++) {
      const pts = lineEdgeOffsetPts(line, i);
      if (pts) paths.push(pts);
    }
    if (!paths.length) continue;
    if (P25.on) {
      // 2.5D：高架轨道——地面投影 + 桥墩 + 梁体侧面 + 顶面色带，线宽随透视缩放
      const projSegs = (z) => {
        const segs = [];
        for (const pts of paths) {
          let prev = proj25(pts[0].x, pts[0].y, z);
          for (let k = 1; k < pts.length; k++) {
            const cur = proj25(pts[k].x, pts[k].y, z);
            segs.push({ pa: prev, pb: cur, s: (prev.k + cur.k) * 0.5 });
            prev = cur;
          }
        }
        return segs;
      };
      const paint = (segs, lw, col) => {
        ctx.strokeStyle = col;
        for (const sg of segs) {
          ctx.beginPath();
          ctx.moveTo(sg.pa.x, sg.pa.y);
          ctx.lineTo(sg.pb.x, sg.pb.y);
          ctx.lineWidth = lw * sg.s;
          ctx.stroke();
        }
      };
      const bw = flow ? w : w * 0.9;
      const top = projSegs(RAIL_Z), side = projSegs(RAIL_Z - RAIL_GIRDER);
      ctx.globalAlpha = dim;
      paint(projSegs(0), bw + 2, 'rgba(10,16,24,0.16)');   // 地面投影
      drawPillars25(paths);                                 // 桥墩
      if (flow) paint(top, bw + 5, 'rgba(255,255,255,0.9)');
      paint(side, bw, shade25(line.color, 0.6));            // 梁体侧面
      paint(top, bw, line.color);                           // 顶面色带
      paint(top, bw * 0.28, 'rgba(255,255,255,0.28)');      // 顶部细高光
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = dim;
    ctx.beginPath();
    for (const pts of paths) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    }
    if (flow) {
      // 白色描边，让粗细在浅色底图上更清楚
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = w + 5;
      ctx.stroke();
    }
    ctx.strokeStyle = line.color;
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawConstructionLines();
}

/* ---------- 施工中的线路（新建 / 改线新段）：已铺好的实线 + 未铺完的虚线 + 进度头 ---------- */
function constructionGhosts() {
  const out = [];
  for (let li = 0; li < S.lines.length; li++) {
    const line = S.lines[li];
    if (line.build || !lineLive(line)) {
      // 新建线路施工中（或轨道已铺完、还在等沿途车站建成）
      const b = line.build;
      const buildPaths = [];
      if (b) {
        const ec = edgeCountOf(line);
        for (let i = 0; i < ec; i++) { const q = lineEdgeOffsetPts(line, i); if (q) buildPaths.push(q); }
      }
      out.push({
        line: line, index: li, color: line.color,
        paths: b ? buildPaths : routePaths(line.stations, line.bends, line.loop),
        progress: b ? 1 - Math.max(0, b.left) / Math.max(1, b.total) : 1,
        left: b ? b.left : 0,
        title: (li + 1) + ' 号线' + (b ? '施工中' : '（待车站建成）')
      });
    } else if (line.pending) {
      const p = line.pending;
      out.push({
        line: line, index: li, color: line.color,
        paths: p.ghostPaths || [],
        progress: 1 - Math.max(0, p.left) / Math.max(1, p.total),
        left: p.left,
        title: (li + 1) + ' 号线' + (p.left <= 0 ? '改线待新站建成' : ((p.kind === 'extend' ? '延长' : '改线') + '施工中'))
      });
    }
  }
  return out;
}
/* 折线路径上按累计长度取点 */
function pathPointAtLen(paths, target) {
  for (const pts of paths) {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= 0) continue;
      if (target <= d) {
        const f = Math.max(0, Math.min(1, target / d));
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      }
      target -= d;
    }
  }
  return null;
}
function strokeProjSeg(a, b, t0, t1, color, width, alpha, dashed) {
  const ax = a.x + (b.x - a.x) * t0, ay = a.y + (b.y - a.y) * t0;
  const bx = a.x + (b.x - a.x) * t1, by = a.y + (b.y - a.y) * t1;
  const pa = projR(ax, ay), pb = projR(bx, by);
  const k = (pa.k + pb.k) * 0.5;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width * k;
  ctx.setLineDash(dashed ? [7 * k, 7 * k] : []);
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  ctx.lineTo(pb.x, pb.y);
  ctx.stroke();
  ctx.setLineDash([]);
}
function strokeGhostPaths(paths, color, progress, width) {
  let total = 0;
  for (const pts of paths) total += polyLen(pts);
  if (total <= 0) return;
  const frac = Math.max(0, Math.min(1, progress));
  let done = total * frac;
  for (const pts of paths) {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= 0) continue;
      const doneHere = Math.max(0, Math.min(d, done));
      if (doneHere > 0) {
        strokeProjSeg(a, b, 0, doneHere / d, color, width, 0.86, false);
      }
      if (doneHere < d) {
        strokeProjSeg(a, b, doneHere / d, 1, color, width * 0.62, 0.5, true);
      }
      done = Math.max(0, done - d);
    }
  }
  // 进度头：已铺到哪里的白色标记
  if (frac > 0.002 && frac < 0.998) {
    const head = pathPointAtLen(paths, total * frac);
    if (head) {
      const q = projR(head.x, head.y), k = q.k;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 5.2 * k, 0, PI2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.4 * k;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
}
function drawConstructionLines() {
  const gs = constructionGhosts();
  if (!gs.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const g of gs) {
    if (!g.paths.length) continue;
    // 底部淡影 + 线路色（实线=已建，虚线=待建）
    strokeGhostPaths(g.paths, 'rgba(10,16,24,0.22)', 1, 8.5);
    strokeGhostPaths(g.paths, g.color, g.progress, 5.6);
  }
  ctx.restore();
}

/* 取折线按长度比例 t 处的点（用于线路标签定位） */
function polyPointAt(line, t) {
  const ec = edgeCountOf(line);
  const info = [];
  let total = 0;
  for (let i = 0; i < ec; i++) {
    const len = edgeLen(line, i);
    if (len > 0) { info.push({ i: i, len: len }); total += len; }
  }
  if (!total) return null;
  let target = total * t;
  for (const it of info) {
    if (target <= it.len || it === info[info.length - 1]) {
      const p = edgePointAt(line, it.i, target / it.len);
      return p ? { x: p.x, y: p.y } : null;
    }
    target -= it.len;
  }
  return null;
}

function drawFlowLabels() {
  if (S.layer !== 'flow') return;
  const n = S.lines.length;
  const boxes = [];
  const collides = (x, y, w, h) => {
    for (let k = 0; k < boxes.length; k++) {
      const b = boxes[k];
      if (x + w > b.x && x < b.x + b.w && y + h > b.y && y < b.y + b.h) return true;
    }
    return false;
  };
  for (let li = 0; li < n; li++) {
    const line = S.lines[li];
    if (!lineLive(line)) continue;          // 施工中的线路不显示客流标签
    const pt0 = polyPointAt(line, 0.5);
    if (!pt0) continue;
    const pt = proj25(pt0.x, pt0.y);
    const share = Math.round(flowShare(line) * 100);
    const label = (li + 1) + ' 号线 · 今日 ' + Math.round(line.riders || 0) + ' 人次 · 占比 ' + share + '%';
    ctx.save();
    ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(label).width + 36;
    const lx = Math.max(6, Math.min(W - tw - 6, pt.x - tw / 2));
    const base = Math.max(6, Math.min(H - 30, pt.y - 36));
    let ly = base;
    // 标签互相避让：上下逐级挪开，避免两条线在同一路口标签叠在一起
    const offs = [0, -32, 32, -64, 64, -96, 96];
    for (let oi = 0; oi < offs.length; oi++) {
      const cand = Math.max(6, Math.min(H - 30, base + offs[oi]));
      if (!collides(lx, cand, tw, 24)) { ly = cand; break; }
    }
    boxes.push({ x: lx, y: ly, w: tw, h: 24 });
    rr(ctx, lx, ly, tw, 24, 8);
    ctx.fillStyle = 'rgba(28,36,48,0.92)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx + 13, ly + 12, 4.5, 0, PI2);
    ctx.fillStyle = line.color;
    ctx.fill();
    ctx.fillStyle = '#e6ecf5';
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + 23, ly + 16);
    ctx.restore();
  }
}

/* 覆盖圈被河流截断：把绘制裁剪到车站所在一侧的河岸（用覆盖圈附近的同岸陆地格拼成裁剪区）。
   附近没有河流时不需要裁剪，直接整圆绘制。返回 true 表示已经施加了裁剪，调用方需 restore。 */
function clipCoverageToBank(st, R) {
  const cols = GRID.cols, rows = GRID.rows, cells = S.cells;
  const sc = st.cell || cellAt(st);
  if (!sc) return false;
  const bank = bankOfCell[sc.row * cols + sc.col];
  if (bank == null || bank < 0) return false;
  const r0 = Math.max(0, Math.floor((st.y - R - GRID.oy) / GRID.ch) - 1);
  const r1 = Math.min(rows - 1, Math.floor((st.y + R - GRID.oy) / GRID.ch) + 1);
  const c0 = Math.max(0, Math.floor((st.x - R - GRID.ox) / GRID.cw) - 1);
  const c1 = Math.min(cols - 1, Math.floor((st.x + R - GRID.ox) / GRID.cw) + 1);
  let hasWater = false;
  for (let r = r0; r <= r1 && !hasWater; r++) {
    for (let c = c0; c <= c1; c++) {
      const q = cells[r * cols + c];
      if (q && q.type === 'water') { hasWater = true; break; }
    }
  }
  if (!hasWater) return false;
  ctx.beginPath();
  let any = false;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const i = r * cols + c;
      if (bankOfCell[i] !== bank) continue;
      const q = cells[i];
      if (!q) continue;
      if (P25.on) {
        const a = proj25(q.x, q.y), b = proj25(q.x + q.w, q.y);
        const d = proj25(q.x + q.w, q.y + q.h), e = proj25(q.x, q.y + q.h);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.closePath();
      } else {
        ctx.rect(q.x - 0.5, q.y - 0.5, q.w + 1, q.h + 1);
      }
      any = true;
    }
  }
  if (!any) return false;
  ctx.save();
  ctx.clip();
  return true;
}

/* 车站覆盖范围：每个站画一个虚线圆，被河流截断（只画车站同一岸的部分）
   已接入线路的站用蓝色，未接线的站用灰色；河对岸不在覆盖圈内 */
function drawCoverage() {
  const stations = S.stations;
  if (!stations.length) return;
  if (S.layer === 'flow') return;                 // 客流图层不叠覆盖圈，避免干扰线宽读取
  const R = coverageRadius();
  const demand = S.layer === 'demand';
  ctx.save();
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    if (st.state === 'building') continue;          // 施工中的车站还没有服务范围
    const active = lineStations.has(st.id);
    const hov = S.hoverStation === st;
    // 2.5D 区域地图：覆盖圈只在建站时或悬停车站时显示，避免满屏虚线圈
    if (P25.on && S.layer === 'map' && S.tool !== 'station' && !hov) continue;
    const clipped = clipCoverageToBank(st, R);
    ctx.beginPath();
    if (P25.on) {
      // 2.5D：地面上的圆形覆盖范围投影成透视椭圆
      const N = 26;
      for (let k = 0; k <= N; k++) {
        const a = k / N * PI2;
        const q = proj25(st.x + Math.cos(a) * R, st.y + Math.sin(a) * R);
        if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      ctx.closePath();
    } else {
      ctx.arc(st.x, st.y, R, 0, PI2);
    }
    if (!demand && S.layer !== 'satis') {
      ctx.fillStyle = active ? 'rgba(61,127,255,' + (hov ? 0.16 : 0.09) + ')'
                             : 'rgba(110,122,140,' + (hov ? 0.10 : 0.05) + ')';
      ctx.fill();
    }
    ctx.setLineDash(active ? [6, 6] : [3, 5]);
    ctx.lineWidth = hov ? 2 : 1.2;
    ctx.strokeStyle = active
      ? (demand ? 'rgba(61,127,255,' + (hov ? 0.85 : 0.45) + ')' : 'rgba(61,127,255,' + (hov ? 0.9 : 0.5) + ')')
      : 'rgba(110,122,140,' + (hov ? 0.75 : 0.45) + ')';
    ctx.stroke();
    ctx.setLineDash([]);
    if (clipped) ctx.restore();
  }
  ctx.restore();
}

/* 建站预览：放置车站时，按鼠标所在格（与点击落点一致，吸附格心）给出
   该站建成后的覆盖范围与站台虚影；覆盖圈同样按河岸截断。
   可建站用蓝色，河道 / 山地 / 已有车站等不可建站的位置用红色提示。 */
function stationPreviewInfo() {
  if (S.tool !== 'station' || !S.mouse) return null;
  if (dragPan && dragPan.moved) return null;
  const cell = S.hoverCell;
  if (!cell) return null;
  const cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2;
  let ok = true;
  if (cell.type === 'water') ok = false;
  else if (cell.terrain === 'mountain') ok = false;
  else if (cell.stations && cell.stations.length) ok = false;
  else {
    // 与点击建站时的占位判定一致：离已有车站太近也不可建
    const minGap = Math.min(GRID.cw, GRID.ch) * 0.6;
    for (const s of S.stations) {
      if (dist(s, { x: cx, y: cy }) < minGap) { ok = false; break; }
    }
  }
  return { cell: cell, cx: cx, cy: cy, ok: ok };
}

function drawStationPreviewCoverage() {
  const pv = stationPreviewInfo();
  if (!pv) return;
  const R = coverageRadius();
  const rgb = pv.ok ? '61,127,255' : '230,80,70';
  const clipped = clipCoverageToBank({ x: pv.cx, y: pv.cy, cell: pv.cell }, R);
  ctx.save();
  ctx.beginPath();
  if (P25.on) {
    const N = 30;
    for (let k = 0; k <= N; k++) {
      const a = k / N * PI2;
      const q = proj25(pv.cx + Math.cos(a) * R, pv.cy + Math.sin(a) * R);
      if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    }
    ctx.closePath();
  } else {
    ctx.arc(pv.cx, pv.cy, R, 0, PI2);
  }
  ctx.fillStyle = 'rgba(' + rgb + ',' + (pv.ok ? 0.13 : 0.09) + ')';
  ctx.fill();
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  if (clipped) ctx.restore();
}

/* 建站预览的站台虚影（画在站台层，不被线路 / 建筑遮挡） */
function drawStationPreviewMarker() {
  const pv = stationPreviewInfo();
  if (!pv) return;
  const P = P25.on ? proj25(pv.cx, pv.cy) : { x: pv.cx, y: pv.cy, k: 1 };
  if (P25.on) P.h = P.y - projR(pv.cx, pv.cy).y;
  const k = P.k;
  const sp = P25.on ? P25.sp : 1;
  ctx.save();
  if (pv.ok) {
    ctx.globalAlpha = P25.on ? 0.72 : 0.9;
    if (P25.on) {
      drawStation25D(P, k, 1);
    } else {
      ctx.beginPath();
      ctx.arc(P.x, P.y, 6.5 * k, 0, PI2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.setLineDash([3.5, 3]);
      ctx.lineWidth = 2.2 * k;
      ctx.strokeStyle = '#2b3340';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  } else {
    // 不可建站：红色虚线环 + 叉号
    ctx.beginPath();
    ctx.ellipse(P.x, P.y, 12 * k, 12 * k * sp, 0, 0, PI2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.setLineDash([4 * k, 3 * k]);
    ctx.lineWidth = 1.8 * k;
    ctx.strokeStyle = 'rgba(230,80,70,0.95)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(P.x - 5 * k, P.y - 5 * k * sp);
    ctx.lineTo(P.x + 5 * k, P.y + 5 * k * sp);
    ctx.moveTo(P.x + 5 * k, P.y - 5 * k * sp);
    ctx.lineTo(P.x - 5 * k, P.y + 5 * k * sp);
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }
  ctx.restore();
}

/* 2.5D 车站：贴在地面的椭圆影子 + 矮圆柱站台 + 白色顶面，像立在地面上的站台 */
function drawStation25D(P, k, n) {
  const sp = P25.sp;
  const rx = Math.max(6.2, (n > 1 ? 10 : 7.8) * k);
  const ry = rx * sp;
  const hgt = P.h != null ? Math.max(4, P.h + 1.2 * k) : Math.max(5, (n > 1 ? 10 : 7.5) * k);   // 站台顶面与高架轨面齐平
  const cx = P.x, cy = P.y;
  // 地面淡影
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.26, cy + 1.3 * k, rx * 1.04, ry * 1.04, 0, 0, PI2);
  ctx.fillStyle = 'rgba(8,12,20,0.20)';
  ctx.fill();
  // 站台侧面：浅灰柱体，受光在左、背光在右
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(cx - rx, cy - hgt);
  ctx.ellipse(cx, cy - hgt, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  const sg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
  sg.addColorStop(0, '#c3cfdf');
  sg.addColorStop(0.55, '#a7b5c8');
  sg.addColorStop(1, '#8a99ae');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(35,44,58,0.75)';
  ctx.lineWidth = 1.1 * k;
  ctx.stroke();
  // 白色顶面
  ctx.beginPath();
  ctx.ellipse(cx, cy - hgt, rx, ry, 0, 0, PI2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.7 * k;
  ctx.strokeStyle = '#2b3340';
  ctx.stroke();
  // 换乘站顶面多一圈；中心小点
  if (n > 1) {
    ctx.beginPath();
    ctx.ellipse(cx, cy - hgt, rx * 0.62, ry * 0.62, 0, 0, PI2);
    ctx.lineWidth = 1.2 * k;
    ctx.strokeStyle = '#2b3340';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy - hgt, rx * 0.26, ry * 0.26, 0, 0, PI2);
  ctx.fillStyle = '#2b3340';
  ctx.fill();
}

/* 施工中的车站：地面虚线工地 + 橙色进度环 + 小塔吊 */
function drawStationSite(P, k, s) {
  const sp = P25.on ? P25.sp : 1;
  const r = 10 * k;
  const p = 1 - Math.max(0, s.buildLeft) / Math.max(1, s.buildTotal);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(P.x, P.y, r, r * sp, 0, 0, PI2);
  ctx.fillStyle = 'rgba(243,156,18,0.18)';
  ctx.fill();
  ctx.setLineDash([4 * k, 3.2 * k]);
  ctx.strokeStyle = '#C77F08';
  ctx.lineWidth = 1.8 * k;
  ctx.stroke();
  ctx.setLineDash([]);
  // 进度弧
  ctx.beginPath();
  ctx.ellipse(P.x, P.y, r, r * sp, 0, -Math.PI / 2, -Math.PI / 2 + PI2 * Math.max(0.04, Math.min(1, p)));
  ctx.strokeStyle = '#F39C12';
  ctx.lineWidth = 3.2 * k;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 塔吊
  const hh = 13 * k;
  ctx.strokeStyle = '#7A5200';
  ctx.lineWidth = 1.7 * k;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(P.x, P.y); ctx.lineTo(P.x, P.y - hh);
  ctx.moveTo(P.x - 5 * k, P.y - hh); ctx.lineTo(P.x + 8 * k, P.y - hh);
  ctx.moveTo(P.x + 8 * k, P.y - hh); ctx.lineTo(P.x + 8 * k, P.y - hh + 4 * k);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(P.x, P.y, 2.6 * k, 2.6 * k * sp, 0, 0, PI2);
  ctx.fillStyle = '#F39C12';
  ctx.fill();
  ctx.restore();
}

/* 候车比例环的外半径（含白色底环描边）；该站当前不画环时返回 0。站名据此避让到环下方 */
function stationRingClear(st, k) {
  const total = st.queue ? st.queue.length : 0;
  if (!total || S.layer !== 'map') return 0;
  const g = Math.log2(1 + total);
  const R0 = 12 + g * 2.4;
  const lw0 = 3 + g * 0.35;
  return (R0 + lw0 / 2 + 1.5) * k;
}

/* 站名标签：白色描边保证压在线路 / 建筑上也清晰；2D 缩得太小时隐藏 */
function drawStationName(s, P, k) {
  if (!s.name) return;
  if (!P25.on && view.sc < 0.55) return;
  const fs = P25.on ? Math.max(10.2, Math.min(13, 11.2 * k)) : 10.5;
  const baseOff = P25.on ? 9.5 * k : 12.5 * k;
  // 站台上有候车比例环时，站名放到环的外缘下方，避免被环遮挡
  const ringR = stationRingClear(s, k);
  const ty = P.y + Math.max(baseOff, ringR + 3 * k);
  ctx.save();
  ctx.font = '600 ' + fs.toFixed(1) + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.lineWidth = P25.on ? Math.max(2.6, fs * 0.3) : 2.8;
  ctx.strokeStyle = 'rgba(255,255,255,0.94)';
  ctx.strokeText(s.name, P.x, ty);
  ctx.fillStyle = '#1c2735';
  ctx.fillText(s.name, P.x, ty);
  ctx.restore();
}

function drawStations() {
  for (const s of S.stations) {
    const P = proj25(s.x, s.y);
    if (P25.on) P.h = P.y - projR(s.x, s.y).y;
    const k = P.k;
    if (s.state === 'building') { drawStationSite(P, k, s); drawStationName(s, P, k); continue; }
    const n = stationLineCount.get(s.id) || 0;
    const lv = s.capLv || 0;
    if (P25.on) {
      const smod = animScale === 1 ? slotModel('station') : null;
      if (smod) drawStationModel25(P, k, n, smod);
      else drawStation25D(P, k, n);
    } else {
      if (lv >= 1) {
        // 扩建后的站台：更大的白色站台底
        ctx.beginPath();
        ctx.arc(P.x, P.y, (9.6 + (lv - 1) * 1.9) * k, 0, PI2);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fill();
        ctx.lineWidth = 1.7 * k;
        ctx.strokeStyle = '#2b3340';
        ctx.stroke();
      }
      if (n > 1) {
        ctx.beginPath();
        ctx.arc(P.x, P.y, (11 + lv * 1.4) * k, 0, PI2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2 * k;
        ctx.strokeStyle = '#2b3340';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(P.x, P.y, 6.5 * k, 0, PI2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5 * k;
      ctx.strokeStyle = '#2b3340';
      ctx.stroke();
    }
    // 站台扩建施工：橙色虚线环 + 进度弧
    if (s.expand) {
      const sp = P25.on ? P25.sp : 1;
      const r = 14 * k;
      const p = 1 - Math.max(0, s.expand.left) / Math.max(1, s.expand.total);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(P.x, P.y, r, r * sp, 0, 0, PI2);
      ctx.setLineDash([4 * k, 3.2 * k]);
      ctx.strokeStyle = 'rgba(243,156,18,0.95)';
      ctx.lineWidth = 1.8 * k;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.ellipse(P.x, P.y, r, r * sp, 0, -Math.PI / 2, -Math.PI / 2 + PI2 * Math.max(0.04, Math.min(1, p)));
      ctx.strokeStyle = '#F39C12';
      ctx.lineWidth = 3 * k;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
    drawStationName(s, P, k);
  }
  drawStationPreviewMarker();
}

function trainEdgeInfo(line, tr) {
  const n = line.stations.length, ai = tr.idx, loop = !!line.loop;
  const biRaw = loop ? (ai + tr.dir + n) % n : ai + tr.dir;
  if (biRaw < 0 || biRaw >= n) {
    // 停靠在端点站、尚未掉头：列车就停在当前站
    const st = stationById(line.stations[ai]);
    return { p: st ? { x: st.x, y: st.y, ang: tr.dir === 1 ? 0 : Math.PI, len: 0 } : null, ei: 0, bi: ai };
  }
  const bi = biRaw;
  let ei = loop ? (tr.dir === 1 ? ai : (ai - 1 + n) % n) : (tr.dir === 1 ? ai : ai - 1);
  ei = Math.max(0, Math.min(edgeCountOf(line) - 1, ei));
  const p = tr.dir === 1 ? edgePointAt(line, ei, tr.t) : edgePointAt(line, ei, 1 - tr.t);
  return { p: p, ei: ei, bi: bi };
}

function drawTrains() {
  if (S.layer === 'demand' || S.layer === 'satis') return;
  for (const line of S.lines) {
    if (!lineLive(line)) continue;
    const nSt = line.stations.length;
    if (nSt < 2) continue;
    for (const tr of line.trains) {
      const info = trainEdgeInfo(line, tr);
      if (!info.p) continue;
      // 与所在轨道的车道对齐（停靠在站内、长度为 0 时保持站台中心）
      const laneOff = info.p.len > 0 ? lineEdgeLaneAt(line, info.ei, info.p) : 0;
      const x = info.p.x + Math.sin(info.p.ang) * laneOff;
      const y = info.p.y - Math.cos(info.p.ang) * laneOff;
      const hWorld = info.p.ang + (tr.dir === 1 ? 0 : Math.PI);
      let px = x, py = y, ang = hWorld, tsc = 1;
      if (P25.on) {
        const pg = projR(x, y);
        px = pg.x; py = pg.y; tsc = pg.k;
        // 2.5D 屏幕上沿行驶方向的切线方向
        const p2 = projR(x + Math.cos(hWorld) * 4, y + Math.sin(hWorld) * 4);
        ang = Math.atan2(p2.y - py, p2.x - px);
      }
      // 2.5D 列车模型：按行驶方向选预先烘焙的朝向帧
      const tmod = P25.on && animScale === 1 ? slotModel('train') : null;
      if (tmod) {
        const hi = ((Math.round(hWorld / (PI2 / TRAIN_HEADINGS)) % TRAIN_HEADINGS) + TRAIN_HEADINGS) % TRAIN_HEADINGS;
        const tsp = spriteFor(tmod, 'train', hi);
        const sc = (24 * tsc) / tsp.ppu;
        ctx.drawImage(tsp.img, px - tsp.ax * sc, py - tsp.ay * sc, tsp.w * sc, tsp.h * sc);
        // 载客量：车身旁的线路色小条（长度 = 上座率）
        const load = Math.min(1, tr.passengers.length / Math.max(1, lineTrainCap(line)));
        if (load > 0.02) {
          ctx.save();
          rr(ctx, px - 8 * tsc, py + 5.5 * tsc, 16 * tsc * load, 3.2 * tsc, 1.6 * tsc);
          ctx.fillStyle = line.color;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.92)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }
      ctx.save();
      if (P25.on) {
        // 2.5D：车体随透视压扁，下方补一层车身侧面，像行驶在高架上的车厢
        ctx.save();
        ctx.translate(px, py + 3.4 * tsc);
        ctx.scale(tsc, tsc * P25.sp);
        ctx.rotate(hWorld);
        rr(ctx, -10.5, -5.5, 21, 11, 5.5);
        ctx.fillStyle = shade25(line.color, 0.55);
        ctx.fill();
        ctx.restore();
        ctx.translate(px, py);
        ctx.scale(tsc, tsc * P25.sp);
        ctx.rotate(hWorld);
      } else {
        ctx.translate(px, py);
        ctx.rotate(ang);
        if (tsc !== 1) ctx.scale(tsc, tsc);
      }
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 5;
      rr(ctx, -10.5, -5.5, 21, 11, 5.5);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = line.color;
      ctx.lineWidth = 3;
      ctx.stroke();
      // 载客量：车厢里的色条长度
      const load = Math.min(1, tr.passengers.length / Math.max(1, lineTrainCap(line)));
      if (load > 0.02) {
        rr(ctx, -8.1, -2.7, 16.2 * load, 5.4, 2.7);
        ctx.fillStyle = hexA(line.color, 0.9);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

function drawPassengers() {
  if (S.layer !== 'map') return;
  // ---- 步行中的人：抽样绘制，只保留「人流方向 + 密度」的观感 ----
  const arr = S.passengers;
  const n = arr.length;
  if (n && !P25.on) {             // 2.5D 不画步行人流小点，保持画面干净
    const stride = n > 180 ? Math.ceil(n / 180) : 1;
    for (let i = 0; i < n; i += stride) {
      const p = arr[i];
      let alpha = 0.9;
      if (p.state === 'orphan') alpha = Math.max(0, p.timer / 1.5) * 0.8;
      let px = p.x, py = p.y, pk = 1;
      if (P25.on) { const q = proj25(p.x, p.y); px = q.x; py = q.y; pk = q.k; }
      ctx.beginPath();
      ctx.arc(px, py, 2.8 * pk, 0, PI2);
      ctx.fillStyle = hexA(p.color, alpha);
      ctx.fill();
    }
  }

  // ---- 站台候车：比例环。半径 = 候车量（相对），每段弧长 = 目的地构成 ----
  for (const st of S.stations) {
    const q = st.queue;
    const total = q.length;
    if (!total) continue;

    for (let t = 0; t < TYPE_COUNT; t++) _qcnt[t] = 0;
    for (let i = 0; i < total; i++) _qcnt[q[i].ti]++;
    let groups = 0;
    for (let t = 0; t < TYPE_COUNT; t++) if (_qcnt[t]) groups++;

    const R0 = 12 + Math.log2(1 + total) * 2.4;
    const lw0 = 3 + Math.log2(1 + total) * 0.35;
    const PQ = projR(st.x, st.y);
    const R = R0 * PQ.k;
    const lw = lw0 * PQ.k;
    const rsp = P25.on ? P25.sp : 1;   // 2.5D：候车环贴在站台顶面，按透视压成椭圆

    // 白色底环
    ctx.beginPath();
    ctx.ellipse(PQ.x, PQ.y, R, R * rsp, 0, 0, PI2);
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = lw + 3;
    ctx.stroke();

    let a = -Math.PI / 2;
    const gap = groups > 1 ? 0.035 : 0;
    ctx.lineCap = 'butt';
    for (let t = 0; t < TYPE_COUNT; t++) {
      const c = _qcnt[t];
      if (!c) continue;
      const sweep = c / total * PI2;
      const s0 = a + gap / 2, s1 = a + sweep - gap / 2;
      if (s1 > s0) {
        ctx.beginPath();
        ctx.ellipse(PQ.x, PQ.y, R, R * rsp, 0, s0, s1);
        ctx.strokeStyle = TYPE_COLORS[t];
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      a += sweep;
    }
  }
}

let focusPulse = null;   // 从意见箱跳转后的目标定位脉冲 { x, y, t0 }

/* 悬停 / 图层提示用的覆盖状态文案 */
function cellCoverageTxt(cell) {
  const ci = cell.row * GRID.cols + cell.col;
  if (coverMap[ci]) return '覆盖内';
  const bank = bankOfCell[ci];
  // 圈内有同一岸的车站但还没接线路：优先提示未通车（河对岸的车站不算）
  const R = coverageRadius();
  const cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2;
  for (let si = 0; si < S.stations.length; si++) {
    const st = S.stations[si];
    if (stationBank(st) !== bank) continue;
    if (Math.hypot(st.x - cx, st.y - cy) <= R) return '站点未接线路';
  }
  if (influenceMap[ci]) return '影响区内（可到站，部分选地铁）';
  return '覆盖外';
}

function drawOverlay() {
  // ---- 施工中线路 / 改线工程的进度标签 ----
  const ghosts = constructionGhosts();
  for (const g of ghosts) {
    if (!g.paths.length) continue;
    let total = 0;
    for (const pts of g.paths) total += polyLen(pts);
    if (total <= 0) continue;
    const mid = pathPointAtLen(g.paths, total * 0.5);
    if (!mid) continue;
    const q = proj25(mid.x, mid.y);
    const pct = Math.round(Math.max(0, Math.min(1, g.progress)) * 100);
    const label = g.title + (g.left > 0 ? ' · ' + pct + '% · 剩 ' + fmtDur(g.left) : '');
    ctx.save();
    ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(label).width + 34;
    const lx = Math.max(6, Math.min(W - tw - 6, q.x - tw / 2));
    const ly = Math.max(6, Math.min(H - 30, q.y - 48));
    rr(ctx, lx, ly, tw, 24, 8);
    ctx.fillStyle = 'rgba(28,36,48,0.92)';
    ctx.fill();
    ctx.strokeStyle = hexA(g.color, 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx + 13, ly + 12, 4.5, 0, PI2);
    ctx.fillStyle = g.color;
    ctx.fill();
    ctx.fillStyle = '#f2f6fb';
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + 23, ly + 16);
    ctx.restore();
  }

  // 绘制中的线路（新建 / 延长 / 重新设计某一段；按 45° 走线预览）
  if (S.drawing) {
    const d = S.drawing;
    const pts = d.points.map(stationById).filter(Boolean);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 改线：标出正在被替换的旧区段（虚线）与目标站（绿圈）
    if (d.mode === 'redraw') {
      if (d.oldSegPts && d.oldSegPts.length >= 2) {
        ctx.save();
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        let oq = projR(d.oldSegPts[0].x, d.oldSegPts[0].y);
        ctx.moveTo(oq.x, oq.y);
        for (let k = 1; k < d.oldSegPts.length; k++) {
          const q = projR(d.oldSegPts[k].x, d.oldSegPts[k].y);
          ctx.lineTo(q.x, q.y);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      const tSt = stationById(d.targetId);
      if (tSt) {
        const q = proj25(tSt.x, tSt.y), k = q.k;
        ctx.beginPath();
        if (P25.on) ctx.ellipse(q.x, q.y, 19 * k, 19 * k * P25.sp, 0, 0, PI2);
        else ctx.arc(q.x, q.y, 19 * k, 0, PI2);
        ctx.strokeStyle = 'rgba(47,191,113,0.95)';
        ctx.lineWidth = 3 * k;
        ctx.setLineDash([6 * k, 4 * k]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    const paths = [];
    for (let i = 1; i < d.points.length; i++) {
      const a = stationById(d.points[i - 1]), b = stationById(d.points[i]);
      if (!a || !b) continue;
      const path = [{ x: a.x, y: a.y }];
      const bd = (d.edges && d.edges[i - 1]) || [];
      for (let k = 0; k < bd.length; k++) path.push(bd[k]);
      path.push({ x: b.x, y: b.y });
      paths.push(path);
    }
    // 当前这一段已确认的走线（最后一个车站 → 已固定的走向点）
    const lastSt = pts.length ? pts[pts.length - 1] : null;
    const segPts = segPointsOf(d);
    if (lastSt && segPts.length) {
      const path = [{ x: lastSt.x, y: lastSt.y }];
      for (const q of segPts) path.push({ x: q.x, y: q.y });
      paths.push(path);
    }
    let avgK = 1;
    if (P25.on && paths.length) {
      let sum = 0, cnt = 0;
      for (const path of paths) for (const q of path) { const pq = projR(q.x, q.y); sum += pq.k; cnt++; }
      if (cnt) avgK = sum / cnt;
    }
    ctx.beginPath();
    for (const path of paths) {
      const p0 = projR(path[0].x, path[0].y);
      ctx.moveTo(p0.x, p0.y);
      for (let k = 1; k < path.length; k++) {
        const pk = projR(path[k].x, path[k].y);
        ctx.lineTo(pk.x, pk.y);
      }
    }
    ctx.strokeStyle = hexA(d.color, 0.95);
    ctx.lineWidth = 7 * avgK;
    ctx.stroke();
    // 已定下的 45° 拐点
    for (const path of paths) {
      for (let k = 1; k < path.length - 1; k++) {
        const q = projR(path[k].x, path[k].y);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 3.4 * q.k, 0, PI2);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fill();
        ctx.lineWidth = 1.6 * q.k;
        ctx.strokeStyle = d.color;
        ctx.stroke();
      }
    }
    // 玩家在空白处点击确认的走向点：线路色实心圆点
    if (lastSt && d.segChunks && d.segChunks.length) {
      for (const ch of d.segChunks) {
        if (!ch || !ch.length) continue;
        const wp = ch[ch.length - 1];
        const q = projR(wp.x, wp.y);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 4.4 * q.k, 0, PI2);
        ctx.fillStyle = d.color;
        ctx.fill();
        ctx.lineWidth = 1.8 * q.k;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.stroke();
      }
    }

    if (pts.length) {
      const last = pts[pts.length - 1];
      let closing = false;
      let tgt = null, stTarget = null;
      if (S.hoverStation && S.hoverStation.id !== last.id) {
        stTarget = S.hoverStation;
        tgt = { x: stTarget.x, y: stTarget.y };
      } else if (!S.hoverStation && S.mouse) {
        // 预览落点吸附到格子中心；格子里有车站时直接视为瞄准该站
        const sp = snapCellCenter(S.mouse);
        if (sp) {
          if (sp.cell.stations && sp.cell.stations.length && sp.cell.stations[0].id !== last.id) stTarget = sp.cell.stations[0];
          tgt = stTarget ? { x: stTarget.x, y: stTarget.y } : { x: sp.x, y: sp.y };
        }
      }
      closing = !!(stTarget && d.mode !== 'redraw' && d.points.length >= 3 &&
                   stTarget.id === d.points[0] && d.points[d.points.length - 1] !== d.points[0]);
      if (tgt) {
        // PCB 式 45° 预览：从最后一个「笔尖」（已固定走向点或车站）出发，只走 0° / 45° / 90° 线段
        const anchor = drawAnchor(d) || last;
        const bends = octiBends(anchor, tgt);
        const pv = octiPath(anchor, tgt, bends);
        // 完整这一段（最后一个车站 → 已固定走向点 → 预览）用于计算本段造价
        const fullPv = [{ x: last.x, y: last.y }].concat(segPts, pv.slice(1));
        let invalid = false, invalidMsg = '';
        if (stTarget) {
          if (d.mode === 'redraw') {
            if (stTarget.id !== d.targetId) {
              if (d.forbid && d.forbid.has(stTarget.id)) { invalid = true; invalidMsg = '该站在线路其余区段上'; }
              else if (d.points.indexOf(stTarget.id) >= 0) { invalid = true; invalidMsg = '不能重复经过'; }
            }
          } else if (closing) {
            if (d.points.length < 3) { invalid = true; invalidMsg = '至少 3 站才能围成环线'; }
          } else if (d.points.indexOf(stTarget.id) >= 0) {
            invalid = true; invalidMsg = '线路已过该站';
          }
        }
        const isFinish = closing || (d.mode === 'redraw' && stTarget && stTarget.id === d.targetId);
        ctx.beginPath();
        let pq0 = projR(pv[0].x, pv[0].y);
        ctx.moveTo(pq0.x, pq0.y);
        for (let k = 1; k < pv.length; k++) {
          const q = projR(pv[k].x, pv[k].y);
          ctx.lineTo(q.x, q.y);
        }
        const qEnd = projR(pv[pv.length - 1].x, pv[pv.length - 1].y);
        const aK = (pq0.k + qEnd.k) * 0.5;
        ctx.setLineDash([9 * aK, 10 * aK]);
        ctx.strokeStyle = invalid ? 'rgba(228,87,46,0.9)' : (isFinish ? 'rgba(47,191,113,0.95)' : hexA(d.color, 0.58));
        ctx.lineWidth = 5 * aK;
        ctx.stroke();
        ctx.setLineDash([]);
        // 预览拐点
        for (let k = 1; k < pv.length - 1; k++) {
          const q = projR(pv[k].x, pv[k].y);
          ctx.beginPath();
          ctx.arc(q.x, q.y, 3.8 * q.k, 0, PI2);
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.fill();
          ctx.lineWidth = 1.8 * q.k;
          ctx.strokeStyle = invalid ? '#E4572E' : (isFinish ? '#2FBF71' : d.color);
          ctx.stroke();
        }

        if (!invalid) {
          const seg = polyCostDetail(fullPv);
          const cost = Math.round(seg.total);
          const verb = closing ? '闭合成环线' : (d.mode === 'redraw' && stTarget && stTarget.id === d.targetId ? '完成改线' : (stTarget ? '接入该站' : '点此固定当前走线'));
          const cc = verb + ' · ¥' + cost.toLocaleString() + (seg.extra > 1 ? ' 含桥隧/避让' : '');
          ctx.font = '600 13px -apple-system,"PingFang SC",sans-serif';
          const cw2 = ctx.measureText(cc).width + 18;
          const cx2 = Math.max(4, Math.min(W - cw2 - 4, qEnd.x - cw2 / 2));
          const cy2 = Math.max(4, Math.min(H - 30, qEnd.y - 36));
          rr(ctx, cx2, cy2, cw2, 24, 8);
          ctx.fillStyle = isFinish ? 'rgba(18,72,45,0.94)' : 'rgba(28,36,48,0.92)';
          ctx.fill();
          ctx.fillStyle = '#f2f6fb';
          ctx.textAlign = 'center';
          ctx.fillText(cc, cx2 + cw2 / 2, cy2 + 16);
          ctx.textAlign = 'left';
        } else if (invalidMsg) {
          ctx.font = '600 12px -apple-system,"PingFang SC",sans-serif';
          const tw3 = ctx.measureText(invalidMsg).width + 18;
          const cx3 = Math.max(4, Math.min(W - tw3 - 4, qEnd.x - tw3 / 2));
          const cy3 = Math.max(4, Math.min(H - 30, qEnd.y - 36));
          rr(ctx, cx3, cy3, tw3, 24, 8);
          ctx.fillStyle = 'rgba(110,32,24,0.94)';
          ctx.fill();
          ctx.fillStyle = '#ffd9d2';
          ctx.textAlign = 'center';
          ctx.fillText(invalidMsg, cx3 + tw3 / 2, cy3 + 16);
          ctx.textAlign = 'left';
        }
      }
    }
    ctx.restore();
  }

  // 改线时标出目标站（鼠标悬停在目标站上时改由站点标签显示，避免叠字）
  if (S.drawing && S.drawing.mode === 'redraw' && !(S.hoverStation && S.hoverStation.id === S.drawing.targetId)) {
    const tSt = stationById(S.drawing.targetId);
    if (tSt) {
      const q = proj25(tSt.x, tSt.y);
      const label = '改线目标站：点击这里完成改线';
      ctx.save();
      ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      const tw = ctx.measureText(label).width + 20;
      const lx = Math.max(6, Math.min(W - tw - 6, q.x - tw / 2));
      const ly = Math.max(6, q.y - 62);
      rr(ctx, lx, ly, tw, 24, 8);
      ctx.fillStyle = 'rgba(18,72,45,0.92)';
      ctx.fill();
      ctx.fillStyle = '#dff5ea';
      ctx.textAlign = 'center';
      ctx.fillText(label, lx + tw / 2, ly + 16);
      ctx.restore();
    }
  }

  // 客流图层：悬停线路显示今日人次
  if (S.layer === 'flow' && S.hoverLine && S.mouse && lineLive(S.hoverLine)) {
    const line = S.hoverLine;
    const li = S.lines.indexOf(line);
    if (li >= 0) {
      const label = (li + 1) + ' 号线 · 今日 ' + Math.round(line.riders || 0) + ' 人次 · 占 ' + Math.round(flowShare(line) * 100) + '% · ' + line.stations.length + ' 站 · 车 ' + line.trains.length + '/' + lineTrainLimit(line) + ' · 降噪 Lv.' + (line.noiseLv || 0) + ' · 股道 Lv.' + (line.trackLv || 0) + ' · 车厢 Lv.' + (line.carLv || 0);
      ctx.save();
      ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      const tw = ctx.measureText(label).width + 36;
      const mS = proj25(S.mouse.x, S.mouse.y);
      const lx = Math.max(6, Math.min(W - tw - 6, mS.x + 16));
      const ly = Math.max(6, Math.min(H - 30, mS.y - 34));
      rr(ctx, lx, ly, tw, 24, 8);
      ctx.fillStyle = 'rgba(28,36,48,0.92)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx + 13, ly + 12, 4.5, 0, PI2);
      ctx.fillStyle = line.color;
      ctx.fill();
      ctx.fillStyle = '#e6ecf5';
      ctx.textAlign = 'left';
      ctx.fillText(label, lx + 23, ly + 16);
      ctx.restore();
    }
  }

  // 悬停格子：高亮并显示类型与当前需求强度
  if (S.hoverCell && !S.hoverStation && !S.hoverSeg && !(S.tool === 'line' && S.drawing) &&
      (S.layer === 'map' || S.layer === 'demand' || S.layer === 'satis')) {
    const cell = S.hoverCell;
    const h = S.time / 60;
    const g = Math.round(Math.min(1, cellGen(cell, h) / FLOW_VIS) * 100);
    const a = Math.round(Math.min(1, cellAttr(cell, h) / FLOW_VIS) * 100);
    const t = TYPES[cell.type];
    ctx.save();
    if (P25.on) {
      quadPath25(ctx, cell.x + 1, cell.y + 1, cell.x + cell.w - 1, cell.y + cell.h - 1);
      ctx.strokeStyle = 'rgba(61,127,255,0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      rr(ctx, cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2, 4);
      ctx.strokeStyle = 'rgba(61,127,255,0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    let label;
    if (cell.area) {
      const ar = cell.area;
      const isRail = ar.kind === 'rail';
      const hubTxt = isRail ? '铁路枢纽：全天有城际客流、早晚更高' : '航空枢纽：全天有航班客流、清晨傍晚与午前更高';
      label = (isRail ? '火车站' : '机场') + '「' + ar.name + '」· 占地 ' + (isRail ? 2 : 4) + ' 格 · ' + hubTxt +
              ' · 出发 ' + g + ' · 到达 ' + a + ' · ' + cellCoverageTxt(cell);
      if (S.layer === 'satis') label += ' · 交通枢纽，不计入居民满意度';
      else if (S.layer === 'map') label += ' · 枢纽占地不能建站，请在相邻格建站（越近接驳客流越多）';
    } else if (cell.type === 'water') {
      label = '河流 · 不可建站，跨河加价 +¥' + CFG.riverCostPerPx + '/px';
    } else if (S.layer === 'satis') {
      const si = cell.row * GRID.cols + cell.col;
      const sc = satMap[si] == null ? 50 : Math.round(satMap[si]);
      const inf = satInfo[si];
      if (cell.terrain === 'mountain') {
        label = '山地 · 无人居住（不参与满意度）';
      } else if (!inf) {
        label = t.name;
      } else if (cell.dev === false) {
        label = '待开发地块（规划：' + TYPES[cell.planType].name + '）· 通地铁后周边会逐步开发';
      } else if (cell.type === 'suburb') {
        label = '郊区 · 无人居住（不参与满意度）';
      } else {
        label = t.name + ' · 满意度 ' + sc + '/100';
        label += inf.covered ? ' · 已通地铁(覆盖+' + inf.cov + ')' : (inf.inactive ? ' · 有站未通车' : (inf.influence ? ' · 影响区内（可到站，地铁非最优）' : ' · 覆盖外'));
        if (inf.crowd > 0) label += ' · 拥挤-' + inf.crowd;
        if (inf.noise > 0) label += ' · 干扰-' + inf.noise;
        if (inf.lines >= 2) label += ' · 换乘枢纽';
      }
    } else if (cell.terrain === 'mountain') {
      label = '山地 · 不可建站 · 穿山 +¥' + CFG.mountainCostPerPx + '/px · 无人居住';
    } else if (cell.type === 'suburb') {
      if (cell.dev === false) {
        label = '待开发地块（规划：' + TYPES[cell.planType].name + '）· 尚无人居住，通地铁后逐步开发';
        if (S.layer === 'map') label += ' · 建站 ¥' + stationCostAt(cell).toLocaleString() + '（工期 ' + fmtDur(CFG.stationBuildMin) + '）';
      } else {
        label = '郊区 · 无人居住（待地铁带动开发）';
      }
    } else {
      label = t.name + ' · 出发 ' + g + ' · 到达 ' + a + ' · ' + cellCoverageTxt(cell);
      if (cell.type === 'school') label += ' · 穿行补偿 +¥' + CFG.schoolCostPerPx + '/px · 轨道紧邻会受噪音影响';
      else if (cell.type === 'medical') label += ' · 穿行补偿 +¥' + CFG.medicalCostPerPx + '/px · 轨道从下方穿过会受噪音影响';
      if (S.layer === 'map') label += ' · 建站 ¥' + stationCostAt(cell).toLocaleString() + '（工期 ' + fmtDur(CFG.stationBuildMin) + '）';
    }
    // 地图层：可建站格若在已开放枢纽的接驳范围内，标出「建站后的接驳系数」（相邻 100%，越远越小）
    if (S.layer === 'map' && !cell.area && cell.type !== 'water' && cell.terrain !== 'mountain') {
      const hc = hubConnectInfo(cell);
      if (hc) label += ' · 接驳' + (hc.area.kind === 'rail' ? '火车站' : '机场') + '「' + hc.area.name + '」客流 ×' + Math.round(hc.factor * 100) + '%';
    }
    // 提示条固定按屏幕像素绘制（不随缩放变大变小），并夹在画布可见范围内
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(label).width + 36;
    const wcx = cell.x + cell.w / 2, wyT = cell.y, wyB = cell.y + cell.h;
    let sTop, sBot;
    if (P25.on) {
      const qT = proj25(wcx, wyT), qB = proj25(wcx, wyB);
      sTop = { x: view.ox + qT.x * view.sc, y: view.oy + qT.y * view.sc };
      sBot = { x: view.ox + qB.x * view.sc, y: view.oy + qB.y * view.sc };
    } else {
      sTop = { x: view.ox + wcx * view.sc, y: view.oy + wyT * view.sc };
      sBot = { x: view.ox + wcx * view.sc, y: view.oy + wyB * view.sc };
    }
    const lx = Math.max(6, Math.min(W - tw - 6, sTop.x - tw / 2));
    let ly = sTop.y - 34;
    if (ly < 6) ly = sBot.y + 8;
    ly = Math.max(6, Math.min(H - 30, ly));
    rr(ctx, lx, ly, tw, 24, 8);
    ctx.fillStyle = 'rgba(28,36,48,0.92)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx + 13, ly + 12, 4.5, 0, PI2);
    ctx.fillStyle = t.color;
    ctx.fill();
    ctx.fillStyle = '#e6ecf5';
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + 23, ly + 16);
    ctx.restore();
    ctx.restore();
  }

  // 画线工具下悬停区段 → 可重新设计；升级工具 → 选中升级；拆除工具 → 高亮将拆的这一段
  const segHover = (S.tool === 'line' || (S.tool === 'upgrade' && !upMenu) || S.tool === 'remove') && !S.drawing && S.hoverSeg && !S.hoverStation;
  if (segHover) {
    const hs = S.hoverSeg;
    const isRm = S.tool === 'remove';
    const rmMidBlocked = isRm && !hs.line.loop && !hs.line.build && !hs.line.pending &&
      hs.line.stations.length > 2 && hs.ei !== 0 && hs.ei !== edgeCountOf(hs.line) - 1;
    const epts = lineEdgeOffsetPts(hs.line, hs.ei);
    if (epts) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let q0 = proj25(epts[0].x, epts[0].y);
      ctx.moveTo(q0.x, q0.y);
      for (let k = 1; k < epts.length; k++) {
        const q = proj25(epts[k].x, epts[k].y);
        ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 10;
      ctx.stroke();
      if (isRm) {
        ctx.strokeStyle = rmMidBlocked ? 'rgba(130,138,150,0.92)' : 'rgba(230,80,70,0.95)';
        ctx.lineWidth = 5.4;
        ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = hs.line.color;
        ctx.lineWidth = 5.4;
        ctx.stroke();
      }
      const li = S.lines.indexOf(hs.line);
      let label = '点击重新设计 ' + (li + 1) + ' 号线这一段（旧线继续运营）';
      if (S.tool === 'upgrade') {
        const hsN = hs.line.stations.length;
        const sa = stationById(hs.line.stations[hs.ei]), sb = stationById(hs.line.stations[(hs.ei + 1) % hsN]);
        label = lineLive(hs.line)
          ? ('点击选择区段 · ' + (li + 1) + ' 号线 ' + (sa ? sa.name : '?') + '—' + (sb ? sb.name : '?') + '（升级股道 / 列车 / 降噪）')
          : ((li + 1) + ' 号线尚未通车，暂不能升级');
      } else if (isRm) {
        const hsN = hs.line.stations.length;
        const sa = stationById(hs.line.stations[hs.ei]), sb = stationById(hs.line.stations[(hs.ei + 1) % hsN]);
        const nm = (sa ? sa.name : '?') + '—' + (sb ? sb.name : '?');
        if (hs.line.build) label = '在建 ' + (li + 1) + ' 号线 · 点击取消整条在建线路（全额退款）';
        else if (hs.line.pending) label = (li + 1) + ' 号线改线工程在建，完工后再拆除轨道段';
        else {
          const hc = edgeCountOf(hs.line);
          if (hs.line.loop) label = '点击拆除 ' + (li + 1) + ' 号线 ' + nm + ' 段（环线断开为普通线）· 只退这一段造价';
          else if (hsN === 2) label = '点击拆除 ' + (li + 1) + ' 号线 ' + nm + ' 段（两站线只剩这一段：整条拆除）· 返还该段造价';
          else if (hs.ei === 0 || hs.ei === hc - 1) label = '点击拆除 ' + (li + 1) + ' 号线 ' + nm + ' 段（端点段：线路缩短）· 只退这一段造价 · Shift 点 = 整条拆除';
          else label = '非环线不能拆中间段 · ' + (li + 1) + ' 号线 ' + nm + ' 段：只能从两端逐段拆除（Shift 点整条拆除）';
        }
      } else if (hs.line.build) label = (li + 1) + ' 号线施工中，建成后才能改线';
      else if (hs.line.pending) label = (li + 1) + ' 号线改线工程在建，等完工后再调整';
      else if (!lineLive(hs.line)) label = (li + 1) + ' 号线尚未通车，建成后再调整';
      const mS = S.mouse ? proj25(S.mouse.x, S.mouse.y) : q0;
      ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      const tw = ctx.measureText(label).width + 22;
      const lx = Math.max(6, Math.min(W - tw - 6, mS.x + 14));
      const ly = Math.max(6, Math.min(H - 30, mS.y + 16));
      rr(ctx, lx, ly, tw, 24, 8);
      ctx.fillStyle = 'rgba(28,36,48,0.92)';
      ctx.fill();
      ctx.strokeStyle = isRm ? (rmMidBlocked ? 'rgba(150,158,170,0.85)' : 'rgba(230,80,70,0.85)') : hexA(hs.line.color, 0.8);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f2f6fb';
      ctx.textAlign = 'left';
      ctx.fillText(label, lx + 11, ly + 16);
      ctx.restore();
    }
  }

  // 悬停车站高亮
  if (S.hoverStation) {
    const s = S.hoverStation;
    const d = S.drawing;
    const building = s.state === 'building';
    const redrawTarget = !!(d && d.mode === 'redraw' && d.targetId === s.id);
    const closing = !!(d && d.mode !== 'redraw' && d.points.length >= 3 && d.points[0] === s.id && d.points[d.points.length - 1] !== s.id);
    const sS = P25.on ? proj25(s.x, s.y) : s;
    const sK = sS.k;
    ctx.beginPath();
    if (P25.on) ctx.ellipse(sS.x, sS.y, 15 * sK, 15 * sK * P25.sp, 0, 0, PI2);
    else ctx.arc(sS.x, sS.y, 15 * sK, 0, PI2);
    ctx.strokeStyle = S.tool === 'remove' ? 'rgba(230,80,70,0.85)'
      : S.tool === 'upgrade' ? 'rgba(47,191,113,0.95)'
      : (building ? 'rgba(243,156,18,0.9)'
        : (closing || redrawTarget ? 'rgba(47,191,113,0.95)' : 'rgba(60,120,255,0.85)'));
    ctx.lineWidth = (closing || redrawTarget ? 3 : 2.5) * sK;
    ctx.stroke();

    const trWait = stationTransferWait(s);
    let label = '候车 ' + s.queue.length + (trWait ? '（中转 ' + trWait + '）' : '') + ' / 容量 ' + stationCap(s) + ' 人（上限 ' + stationQueueLimit(s) + '）' + ((s.capLv || 0) ? '（站台 Lv.' + s.capLv + '）' : '');
    if (s.queue.length >= stationQueueLimit(s)) label += trWait ? ' · 已满员：新乘客无法进站，中转可继续' : ' · 已满员，新乘客无法进站';
    if (!building && s.expand) {
      label = '候车 ' + s.queue.length + (trWait ? '（中转 ' + trWait + '）' : '') + ' / 容量 ' + stationCap(s) + ' 人（上限 ' + stationQueueLimit(s) + '） · 站台扩建中 ' + pctOf(s.expand) + '%（剩 ' + fmtDur(s.expand.left) + '）';
    }
    if (building) {
      const pct = Math.round((1 - Math.max(0, s.buildLeft) / Math.max(1, s.buildTotal)) * 100);
      label = '车站施工中 ' + pct + '% · 剩 ' + fmtDur(s.buildLeft) + '（建成后通地铁）';
    } else if (closing) label = '点击闭合成环线';
    else if (redrawTarget) label = '改线目标站：点击完成改线';
    else if (S.tool === 'line' && !d) {
      const ends = lineEndsAt(s);
      if (ends.length === 1) label = '点击选择：延长 ' + (ends[0].index + 1) + ' 号线 / 新建';
      else if (ends.length > 1) label = '点击选择要延长的线路 / 新建';
      else if (circleLineAt(s)) label = '环线车站（无端点）';
      else if (busyLineAt(s)) label = (S.lines.indexOf(busyLineAt(s)) + 1) + ' 号线施工中，完工后才能延长';
    }
    if (endMenu && endMenu.stationId === s.id) return;   // 菜单已展开时不再叠站点标签
    if (S.tool === 'upgrade' && !building) label = '点击选择车站升级 · ' + label;
    if (s.name) label = s.name + ' · ' + label;
    ctx.save();
    ctx.font = '600 12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(label).width + 20;
    const lx = Math.max(6, Math.min(W - tw - 6, sS.x - tw / 2));
    const ly = Math.max(6, sS.y - 48 - 24 * (sK - 1));
    rr(ctx, lx, ly, tw, 24, 8);
    ctx.fillStyle = 'rgba(28,36,48,0.92)';
    ctx.fill();
    ctx.fillStyle = '#e6ecf5';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx + tw / 2, ly + 16);
    ctx.restore();
  }

  // 点击意见跳转后的定位脉冲环：从目标处向外扩散两圈，提示“看这里”
  if (focusPulse) {
    const age = (performance.now() - focusPulse.t0) / 1000;
    if (age > 1.5) focusPulse = null;
    else {
      const pq = proj25(focusPulse.x, focusPulse.y);
      const pk = pq.k;
      const sp = P25.on ? P25.sp : 1;
      for (let i = 0; i < 2; i++) {
        const t = (age * 1.15 + i * 0.5) % 1;
        const r = (16 + 42 * t) * pk;
        const a = (1 - t) * 0.85;
        ctx.save();
        ctx.beginPath();
        if (P25.on) ctx.ellipse(pq.x, pq.y, r, r * sp, 0, 0, PI2);
        else ctx.arc(pq.x, pq.y, r, 0, PI2);
        ctx.strokeStyle = 'rgba(47,191,113,' + a.toFixed(3) + ')';
        ctx.lineWidth = (3.2 - 1.2 * t) * pk;
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

function render() {
  const cw = canvas.width / dpr, ch = canvas.height / dpr;
  if (cw < 2 || ch < 2) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, cw, ch);

  // 2.5D：悬浮城市之外只留深色空间背景，不补画任何内容
  if (S.view === '25d') drawBackdrop25(ctx);

  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.sc, view.sc);

  if (S.view !== '25d') {
    // 2D 地图底板：只铺正方形地图范围，范围外留深色背景（缩小后可看到整块地图边界）
    const mb = mapRect();
    ctx.fillStyle = '#F2EDE4';
    ctx.fillRect(mb.x0, mb.y0, mb.x1 - mb.x0, mb.y1 - mb.y0);
  }

  drawCells();
  drawCoverage();
  drawStationPreviewCoverage();
  drawLines();
  drawBuildings25DLayer();
  drawLineGuides25D();
  drawStations();
  drawTrains();
  drawFlowLabels();
  drawPassengers();
  drawDayNight();
  drawNightLights();
  drawOverlay();

  ctx.restore();

  // 视角切换收尾：把切换前定格的画面淡出，平滑衔接到新视图
  if (viewFade) {
    const t = Math.min(1, (performance.now() - viewFade.t0) / viewFade.dur);
    const k = 1 - t * t * (3 - 2 * t);
    if (k > 0.002) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = k;
      ctx.drawImage(viewFade.img, 0, 0, W, H);
      ctx.restore();
    }
  }
}

/* ============================================================
   交互
============================================================ */
function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  let x = (e.clientX - r.left - view.ox) / view.sc;
  let y = (e.clientY - r.top - view.oy) / view.sc;
  if (P25.on) { const p = unproj25(x, y); x = p.x; y = p.y; }
  return { x: x, y: y };
}

function hitStation(p, radius) {
  let best = null, bd = radius || 22;
  for (const s of S.stations) {
    const d = dist(p, s);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function hitLine(p) {
  p = railPick(p);
  let best = null, bd = 13;
  for (const line of S.lines) {
    const ec = edgeCountOf(line);
    for (let i = 0; i < ec; i++) {
      const pts = lineEdgeOffsetPts(line, i);
      if (!pts) continue;
      for (let k = 1; k < pts.length; k++) {
        const d = pointSegDist(p, pts[k - 1], pts[k]);
        if (d < bd) { bd = d; best = line; }
      }
    }
  }
  return best;
}
/* 命中线路的某一段（两站之间的一段轨道）：返回线路、段序号与垂足 */
function hitLineEdge(p, radius) {
  p = railPick(p);
  let best = null, bd = radius || 12;
  for (const line of S.lines) {
    const ec = edgeCountOf(line);
    for (let i = 0; i < ec; i++) {
      const pts = lineEdgeOffsetPts(line, i);
      if (!pts) continue;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k];
        const dx = b.x - a.x, dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
        t = Math.max(0, Math.min(1, t));
        const qx = a.x + dx * t, qy = a.y + dy * t;
        const d = Math.hypot(p.x - qx, p.y - qy);
        if (d < bd) { bd = d; best = { line: line, ei: i, x: qx, y: qy }; }
      }
    }
  }
  return best;
}

/* ---------- 视图拖动与缩放：整个窗口可拖，滚轮以鼠标为中心缩放 ---------- */
function clampViewPan() {
  if (S.view !== '25d') {
    // 2D：地图边缘不能拖进屏幕内部；地图比屏幕小时自动居中
    const mb = mapRect();
    const sx0 = mb.x0 * view.sc, sx1 = mb.x1 * view.sc;
    const sy0 = mb.y0 * view.sc, sy1 = mb.y1 * view.sc;
    const minX = W - sx1, maxX = -sx0;
    view.ox = (minX > maxX) ? (minX + maxX) / 2 : Math.max(minX, Math.min(maxX, view.ox));
    const minY = H - sy1, maxY = -sy0;
    view.oy = (minY > maxY) ? (minY + maxY) / 2 : Math.max(minY, Math.min(maxY, view.oy));
    return;
  }
  const lx = W * 0.45 * Math.max(1, view.sc), ly = H * 0.45 * Math.max(1, view.sc);
  if (view.ox < -lx) view.ox = -lx; else if (view.ox > lx) view.ox = lx;
  if (view.oy < -ly) view.oy = -ly; else if (view.oy > ly) view.oy = ly;
}

let dragPan = null, suppressClick = false;

canvas.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  dragPan = { sx: e.clientX, sy: e.clientY, ox: view.ox, oy: view.oy, moved: false };
});

window.addEventListener('mousemove', e => {
  if (!dragPan) return;
  const dx = e.clientX - dragPan.sx, dy = e.clientY - dragPan.sy;
  if (!dragPan.moved) {
    if (Math.hypot(dx, dy) < 6) return;    // 小于阈值仍算点击，不打断建站 / 画线
    dragPan.moved = true;
    closeEndMenu();
    canvas.style.cursor = 'grabbing';
  }
  view.ox = dragPan.ox + dx;
  view.oy = dragPan.oy + dy;
  clampViewPan();
  S.mouse = null; S.hoverStation = null; S.hoverCell = null; S.hoverLine = null; S.hoverSeg = null;
});

window.addEventListener('mouseup', () => {
  if (!dragPan) return;
  const moved = dragPan.moved;
  dragPan = null;
  canvas.style.cursor = '';
  if (moved) {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
  }
});

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const old = view.sc;
  let ns = old * (e.deltaY < 0 ? 1.12 : 1 / 1.12);
  const fit2d = Math.min(W, H) / (GRID.cols * GRID.cw);
  const minSc = S.view === '25d' ? 0.7 : Math.max(0.35, Math.min(0.55, fit2d * 0.92));
  ns = Math.max(minSc, Math.min(2.6, ns));
  if (Math.abs(ns - old) < 1e-3) return;
  // 保持鼠标所指的位置不动
  view.ox = mx - (mx - view.ox) * ns / old;
  view.oy = my - (my - view.oy) * ns / old;
  view.sc = ns;
  clampViewPan();
  closeEndMenu();
  S.hoverStation = null; S.hoverCell = null; S.hoverLine = null; S.hoverSeg = null;
}, { passive: false });

canvas.addEventListener('mousemove', e => {
  if (dragPan && dragPan.moved) return;
  const p = toWorld(e);
  S.mouse = p;
  S.hoverStation = hitStation(p, Math.max(11, Math.min(GRID.cw, GRID.ch) * 0.55));
  S.hoverCell = cellAt(p);
  S.hoverLine = (S.layer === 'flow' && !S.hoverStation) ? hitLine(p) : null;
  // 画线工具空闲时：悬停在线路区段上 → 可点击重新设计这一段
  // 升级工具：悬停在线路区段上 → 可点击选中区段升级股道 / 列车 / 降噪
  if (!S.hoverStation && S.tool === 'upgrade') {
    S.hoverSeg = hitLineEdge(p, Math.max(12, Math.min(GRID.cw, GRID.ch) * 0.55));
  } else if (!S.hoverStation && S.tool === 'remove') {
    S.hoverSeg = hitLineEdge(p, Math.max(12, Math.min(GRID.cw, GRID.ch) * 0.55));
  } else {
    S.hoverSeg = (S.tool === 'line' && !S.drawing && !S.hoverStation) ? hitLineEdge(p, 12) : null;
  }
  if (!dragPan) canvas.style.cursor = (S.hoverSeg || (S.tool === 'upgrade' && S.hoverStation) || (S.tool === 'remove' && S.hoverStation)) ? 'pointer' : ((S.tool === 'line' && S.drawing && !S.hoverStation) ? 'crosshair' : '');
});

canvas.addEventListener('mouseleave', () => {
  S.mouse = null;
  S.hoverStation = null;
  S.hoverCell = null;
  S.hoverLine = null;
  S.hoverSeg = null;
  if (!dragPan) canvas.style.cursor = '';
});

canvas.addEventListener('click', e => {
  if (suppressClick) { suppressClick = false; return; }
  const p = toWorld(e);
  const st = hitStation(p, Math.max(11, Math.min(GRID.cw, GRID.ch) * 0.55));
  if (S.tool !== 'line') closeEndMenu();
  if (S.tool !== 'upgrade') closeUpMenu();

  if (S.tool === 'station') {
    if (st) { toast('这里已经有车站了'); return; }
    const cell = cellAt(p);
    if (!cell) { toast('超出地图范围'); return; }
    if (cell.type === 'water') { toast('河道上不能建站'); return; }
    if (cell.terrain === 'mountain') { toast('山地上不能建站'); return; }
    if (cell.stations.length) { toast('这个格子已经有车站了'); return; }
    const ns = addStation(cell.x + cell.w / 2, cell.y + cell.h / 2);   // 车站吸附到格子中心
    if (ns) toast('已开工建站「' + ns.name + '」 ¥' + ns.spent.toLocaleString() + ' · 工期约 ' + fmtDur(CFG.stationBuildMin) + '，建成后才通地铁');
  } else if (S.tool === 'line') {
    // 菜单已打开时再点同一个端点 = 收起菜单（切换）
    if (endMenu && st && endMenu.stationId === st.id) { closeEndMenu(); return; }
    closeEndMenu();
    if (!st) {
      if (S.drawing) { confirmWaypoint(p); return; }
      // 点在线路两站之间的区段上：删掉这一段、回到画线状态重新走线（旧线继续运营到新线建成）
      const le = (S.hoverSeg && S.hoverSeg.line && !S.hoverSeg.line.build) ? S.hoverSeg : hitLineEdge(p, 12);
      if (le) startRedrawSegment(le.line, le.ei);
      return;
    }
    if (!S.drawing && !e.shiftKey) {
      const ends = lineEndsAt(st);
      if (ends.length) { openEndMenu(st, ends, e.clientX, e.clientY); return; }
      const busy = busyLineAt(st);
      if (busy) { toast((S.lines.indexOf(busy) + 1) + ' 号线正在施工，完工后才能继续延长'); return; }
      if (circleLineAt(st)) toast('环线没有端点，无法延长；已开始新建一条线路');
      beginOrExtendLine(st, true);
      return;
    }
    beginOrExtendLine(st, e.shiftKey);   // 正在画线时继续接轨；Shift 点端点 = 跳过菜单直接新建
  } else if (S.tool === 'remove') {
    if (st) { deleteStation(st); return; }
    // 拆除工具：点轨道段只拆这一段（非环线只能拆两端端点段；环线任意一段断开成普通线）；Shift 点 = 整条线路拆除
    const le = hitLineEdge(p, Math.max(12, Math.min(GRID.cw, GRID.ch) * 0.55));
    if (le) {
      if (e.shiftKey) deleteLine(le.line);
      else removeLineSegment(le.line, le.ei);
    }
  } else if (S.tool === 'upgrade') {
    if (st) { openUpMenu({ kind: 'station', stId: st.id }, e.clientX, e.clientY, false); return; }
    const le = hitLineEdge(p, Math.max(12, Math.min(GRID.cw, GRID.ch) * 0.55));
    if (le) { openUpMenu({ kind: 'seg', lineId: le.line.id, ei: le.ei }, e.clientX, e.clientY, false); return; }
    closeUpMenu();
  }
});

canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  closeEndMenu();
  closeUpMenu();
  if (S.drawing) cancelDrawing();       // 右键取消正在画的线 / 改线（退还本次已付工程款）
});

document.getElementById('finishBtn').addEventListener('click', finishLine);

/* 工具栏 */
document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (S.drawing && btn.dataset.tool !== 'line') {
      finishLine();
      if (S.drawing) cancelDrawing();   // 还有没接到车站的走线时，切换工具视为放弃本次草稿并退款
    }
    setTool(btn.dataset.tool);
  });
});

/* ---------- 图层 ---------- */
const LAYER_ORDER = ['map', 'demand', 'satis', 'flow'];
const TYPE_LEGEND = TYPE_KEYS.map(k =>
  '<span class="lg"><i class="sw" style="background:' + TYPES[k].color + '"></i>' + TYPES[k].name + '</span>'
).join('');
const TERRAIN_LEGEND =
  '<span class="lg"><i class="sw" style="background:#8CC7E6"></i>河流</span>' +
  '<span class="lg"><i class="sw" style="background:#94805F"></i>山地</span>' +
  '<span class="lg"><i class="sw" style="background:rgba(61,127,255,0.16);border:1px dashed #3d7fff;box-sizing:border-box"></i>站点覆盖范围</span>';
const LEGENDS = {
  map: TYPE_LEGEND + TERRAIN_LEGEND +
       '<span class="lg-note">画线按 45° 自动走线，点空白处固定走向 · 车站 / 线路需施工，建成后通车 · 点轨道段可改线，旧线继续运营到新线建成 · 拆除工具逐段拆（非环线只能拆两端，环线可断任意一段；Shift 点整条拆）· 跨河 +¥' + CFG.riverCostPerPx + '/px · 穿山 +¥' + CFG.mountainCostPerPx + '/px · 穿学校 / 医疗加价 · 河流阻断步行：覆盖 / 影响范围都不跨河 · 圈外不可见「影响范围」（约 ' + CFG.influenceCells + ' 格）：可到站但地铁非最优，约 ' + Math.round(CFG.influenceShare * 100) + '% 居民仍选地铁 · 城区从现有边缘邻近外扩（地铁附近优先）· 共线轨道自动并排显示 · 郊区与山地无人居住、不产生客流 · 火车站占相邻 2 格（每图最多 3 座）；机场占外围 4 格，市区格数达规划城区的 ' + Math.round(CFG.airportOpenCityShare * 100) + '% 后开放；两者全天客流起伏（机场更大），占地内不可建站，相邻格建站接驳 100%、每远 1 格递减</span>',
  map25: TYPE_LEGEND + TERRAIN_LEGEND +
       '<span class="lg-note">2.5D 斜俯视：从正南向下看 · 拖动平移 · 滚轮缩放 · 「模型库」可导入自己的 GLB / OBJ / STL 模型</span>',
  demand: '<span class="lg"><i class="sw" style="background:#E4572E"></i>到达多于出发</span>' +
          '<span class="lg"><i class="sw" style="background:#2E86DE"></i>出发多于到达</span>' +
          '<span class="lg"><i class="sw" style="background:#C8D2DE"></i>基本平衡</span>' +
          '<span class="lg-note">颜色越深 = 不平衡越大</span>',
  satis: '<span class="lg"><i class="sw" style="background:#E4572E"></i>不满意</span>' +
         '<span class="lg"><i class="sw" style="background:#F0B027"></i>一般</span>' +
         '<span class="lg"><i class="sw" style="background:#4FB36B"></i>满意</span>' +
         '<span class="lg-note">已开发街区按满意度着色（郊野中性色）· 离站越近越高 · 候车拥挤（超过站台容量后骤降，可扩建车站；候车最多容量+5 人，满员后新到站乘客无法进站流失，中转换乘不受限）/ 车厢满载（可加开列车、扩建股道）/ 噪音仅来自紧邻学校或从医院下方穿过的轨道（可改线绕开，也可低噪声改造）/ 票价过高会降低满意度</span>',
  flow: '<span class="lg-note">线越粗 = 该线客流占今日总客流的比例越高</span>' +
        '<span class="lw"><i style="width:10px;height:3px"></i><i style="width:18px;height:7px"></i><i style="width:30px;height:13px"></i></span>' +
        '<span class="lg-note">跨天清零</span>'
};

function updateLegend() {
  const key = (S.view === '25d' && S.layer === 'map') ? 'map25' : S.layer;
  let html = LEGENDS[key] || '';
  // 地图层额外显示机场开放进度（按已开发市区格数），让长期目标可追踪
  if (S.layer === 'map') {
    const info = airportUnlockInfo();
    if (info) {
      html += '<span class="lg-note" style="flex-basis:100%;color:' + (info.open ? '#67d68b' : '#8b99ad') + '">🛫 机场：' +
        (info.open ? '已开放' : info.devCount + ' / ' + info.needCity + ' 格（' + info.pct + '%）达标开放') + '</span>';
    }
  }
  document.getElementById('layerLegend').innerHTML = html;
}

function setLayer(layer) {
  if (LAYER_ORDER.indexOf(layer) < 0) return;
  S.layer = layer;
  S.hoverLine = null;
  document.querySelectorAll('.layer-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.layer === layer);
  });
  updateLegend();
}

/* ---------- 视角切换：过渡动画 ----------
   2D → 2.5D：镜头从正上方俯视（俯角 90°）慢慢降到 58°，
              同时把切换前的 2D 画面淡出；
   2.5D → 2D：反向把镜头抬回正上方，再淡出到 2D 平面图。 */
function snapshotView() {
  const snap = document.createElement('canvas');
  snap.width = canvas.width; snap.height = canvas.height;
  snap.getContext('2d').drawImage(canvas, 0, 0);
  return snap;
}
function easeView(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function syncViewUI(v) {
  document.querySelectorAll('.view-toggle button').forEach(b => {
    b.classList.toggle('active', b.dataset.view === v);
  });
  updateLegend();
}
/* 把进行中的动画立刻收尾（动画中途再次切换时调用） */
function finishViewAnim() {
  if (!viewAnim) return;
  const dir = viewAnim.dir;
  viewAnim = null;
  if (dir === 'to2d') { finishTo2D(); return; }
  P25.pitch = PITCH25; animScale = 1;
  computeP25(); cityDirty = true; viewFade = null;
}
/* 抬镜头动画结束：定格当前正上方俯视图，切回 2D 并让它淡出 */
function finishTo2D() {
  const snap = snapshotView();
  viewAnim = null;
  S.view = '2d'; animScale = 1;
  P25.pitch = PITCH25;
  layoutGrid();
  viewFade = { img: snap, t0: performance.now(), dur: 240 };
  syncViewUI('2d');
}
function updateViewAnim(now) {
  if (viewAnim) {
    const a = viewAnim;
    const p = Math.min(1, (now - a.t0) / a.dur);
    const e = easeView(p);
    if (a.dir === 'to25') {
      P25.pitch = PITCH_TOP + (PITCH25 - PITCH_TOP) * e;   // 90° → 58°
      computeP25();
      cityDirty = true;
      if (p >= 1) finishViewAnim();
    } else {
      P25.pitch = PITCH25 + (PITCH_TOP - PITCH25) * e;     // 58° → 90°
      computeP25();
      cityDirty = true;
      if (p >= 1) finishTo2D();
    }
  }
  if (viewFade && now - viewFade.t0 >= viewFade.dur) viewFade = null;
}

/* 切换 2D / 2.5D 视图：世界坐标不变，只重建透视缓存与拾取映射
   instant=true 时跳过过渡动画（测试或初始化用） */
function setView(v, instant) {
  if (v !== '2d' && v !== '25d') return;
  if (S.view === v && !viewAnim && !viewFade) return;
  if (viewAnim) finishViewAnim();
  closeEndMenu();
  if (S.drawing) cancelDrawing();
  view.sc = 1; view.ox = 0; view.oy = 0;
  viewFade = null;
  if (v === '25d') {
    const snap = (instant || S.view === '25d') ? null : snapshotView();
    S.view = '25d';
    if (instant) {
      P25.pitch = PITCH25; animScale = 1;
      relayout();
    } else {
      // 从正上方俯视开始，镜头慢慢拉到侧面
      P25.pitch = PITCH_TOP; animScale = animQuality();
      relayout();
      viewAnim = { dir: 'to25', t0: performance.now(), dur: 1150 };
      if (snap) viewFade = { img: snap, t0: performance.now(), dur: 380 };
    }
  } else {
    if (instant || S.view !== '25d') {
      animScale = 1;
      S.view = '2d'; P25.pitch = PITCH25;
      layoutGrid();
    } else {
      // 镜头先抬回正上方，结束时淡出到 2D
      animScale = animQuality(); cityDirty = true;
      viewAnim = { dir: 'to2d', t0: performance.now(), dur: 880 };
    }
  }
  syncViewUI(v);
  toast(v === '25d' ? '2.5D 俯瞰视角：按住拖动可平移 · 滚轮缩放' : '2D 平面视图：按住拖动可平移地图 · 滚轮缩放（V 切换）');
}

document.querySelectorAll('.view-toggle button').forEach(btn => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

function cycleLayer() {
  const i = LAYER_ORDER.indexOf(S.layer);
  setLayer(LAYER_ORDER[(i + 1) % LAYER_ORDER.length]);
}

document.querySelectorAll('.layer-btn').forEach(btn => {
  btn.addEventListener('click', () => setLayer(btn.dataset.layer));
});

document.getElementById('regenBtn').addEventListener('click', () => {
  if (S.stations.length || S.lines.length) {
    if (!window.confirm('换一张地图会清空当前的车站、线路和经营数据，确定吗？')) return;
  }
  initWorld((Math.random() * 1e9) >>> 0);
  toast('已生成一张新地图');
});
document.getElementById('goRestart').addEventListener('click', () => {
  initWorld((Math.random() * 1e9) >>> 0);
  S.speed = 1;
  document.querySelectorAll('.speed button').forEach(b => b.classList.toggle('active', b.dataset.speed === '1'));
  toast('新的城市，新的开始');
});
document.getElementById('fareBtn').addEventListener('click', cycleFare);
document.getElementById('inboxBtn').addEventListener('click', () => {
  const card = document.getElementById('inboxCard');
  card.hidden = !card.hidden;
  if (!card.hidden) refreshInbox(true);
});
document.getElementById('statsBtn').addEventListener('click', openStats);
document.getElementById('statsClose').addEventListener('click', closeStats);
document.getElementById('cfToggle').addEventListener('click', toggleCitizenFeed);
document.getElementById('statsModal').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeStats();
});
document.getElementById('inboxClose').addEventListener('click', () => {
  document.getElementById('inboxCard').hidden = true;
});
document.getElementById('inboxList').addEventListener('click', e => {
  const it = e.target.closest('.inbox-item[data-fb]');
  if (it) gotoFeedback(it.dataset.fb);
});
document.getElementById('inboxList').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const it = e.target.closest('.inbox-item[data-fb]');
  if (!it) return;
  e.preventDefault();
  gotoFeedback(it.dataset.fb);
});

function setTool(tool) {
  closeEndMenu();
  closeUpMenu();
  S.tool = tool;
  S.hoverSeg = null;
  document.querySelectorAll('.tool-btn[data-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
}

/* 速度 */
document.querySelectorAll('.speed button').forEach(btn => {
  btn.addEventListener('click', () => {
    if (S.gameOver) return;
    S.speed = parseInt(btn.dataset.speed, 10);
    document.querySelectorAll('.speed button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

/* 键盘 */
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const sm = document.getElementById('statsModal');
    if (sm && !sm.hidden) { closeStats(); return; }
    const mm = document.getElementById('modelModal');
    if (mm && !mm.hidden) { mm.hidden = true; return; }
  }
  if (e.key === '1') setTool('station');
  else if (e.key === '2') setTool('line');
  else if (e.key === '3') setTool('remove');
  else if (e.key === '4') setTool('upgrade');
  else if (e.key === 'Enter') finishLine();
  else if (e.key === 'Backspace') { e.preventDefault(); undoLastPoint(); }
  else if (e.key === 'Escape') { if (upMenu) closeUpMenu(); else if (endMenu) closeEndMenu(); else cancelDrawing(); }
  else if (e.key === 'Tab') { e.preventDefault(); cycleLayer(); }
  else if (e.key === 'v' || e.key === 'V') setView(S.view === '2d' ? '25d' : '2d');
  else if (e.code === 'Space') {
    e.preventDefault();
    if (S.gameOver) return;
    const cur = S.speed === 0 ? 1 : 0;
    S.speed = cur;
    document.querySelectorAll('.speed button').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.speed, 10) === cur);
    });
  }
});

/* ============================================================
   UI 更新
============================================================ */
function pad2(n) { return n < 10 ? '0' + n : '' + n; }

function periodName(mins) {
  const h = mins / 60;
  if (h < 5) return '深夜';
  if (h < 7) return '清晨';
  if (h < 9.5) return '早高峰';
  if (h < 17) return '白天';
  if (h < 19.5) return '晚高峰';
  if (h < 23) return '夜间';
  return '深夜';
}

let uiTick = 0;

/* ============================================================
   经营进阶：票价调节 / 分阶段目标 / 居民投诉事件
============================================================ */
function renderFareBtn() {
  const el = document.getElementById('fareBtn');
  if (!el) return;
  const f = fareInfo();
  el.textContent = '🎫 票价：' + f.name + ' ×' + f.mul;
  el.title = '当前票价「' + f.name + '」：单程收入 ×' + f.mul + '，客流意愿 ×' + f.demand +
             '，居民满意度 ' + (f.sat > 0 ? '+' : '') + f.sat + '。点击切换档位（优惠 / 标准 / 上浮 / 高价）';
}
function cycleFare() {
  S.fareLevel = (S.fareLevel + 1) % FARE_LEVELS.length;
  renderFareBtn();
  const f = fareInfo();
  let tip;
  if (f.sat > 0) tip = '客流意愿 ×' + f.demand + '，满意度 +' + f.sat + '（更愿意坐地铁）';
  else if (f.sat < 0) tip = '客流意愿 ×' + f.demand + '，满意度 ' + f.sat + '（乘客有怨言）';
  else tip = '客流意愿 ×' + f.demand + '，满意度不变';
  toast('票价调整为「' + f.name + '」×' + f.mul + '：单程收入 ×' + f.mul + '，' + tip);
  updateSatisfaction();
  updateUI();
  refreshInbox();
}

function updateGoals() {
  let gained = 0, names = [];
  while (S.goalIndex < GOALS.length) {
    const g = GOALS[S.goalIndex];
    if (g.cur() >= g.need) {
      S.money += g.reward;
      gained += g.reward;
      names.push(g.title);
      S.goalIndex++;
    } else break;
  }
  if (gained > 0) toast('🎯 达成目标：' + names.join('、') + ' · 奖励 ¥' + gained.toLocaleString());
  let html;
  if (S.goalIndex >= GOALS.length) {
    html = '<b>🎯 经营目标</b> 全部达成 · 自由经营中';
  } else {
    const g = GOALS[S.goalIndex];
    const cur = Math.min(g.need, Math.round(g.cur()));
    html = '<b>🎯 目标 ' + (S.goalIndex + 1) + '/' + GOALS.length + '</b> ' + g.title + ' · ' + g.fmt(cur) +
           ' · 奖励 ¥' + g.reward.toLocaleString();
  }
  if (html !== S._goalCache) {
    S._goalCache = html;
    const el = document.getElementById('goalCard');
    if (el) el.innerHTML = html;
  }
}

/* ============================================================
   市民意见箱：由真实运营状况推导的持续反馈（不再靠弹窗收钱）
   ------------------------------------------------------------
   候车拥挤 / 车厢拥挤 / 噪音扰民 / 票价偏高 / 未服务 / 满意度偏低
   每条反馈都可直接对应升级措施：扩建车站、加开列车、扩建股道、低噪声改造
============================================================ */
function pctOf(obj) {
  return Math.round((1 - Math.max(0, obj.left) / Math.max(1, obj.total)) * 100);
}
/* 统计一条线路影响到的学校 / 医院数量（噪音反馈用，判定规则与居民满意度一致）
   - 学校：轨道经过学校本体或其周围 8 格中的任意一格
   - 医院：轨道从医疗街区所在格下方穿过 */
function lineNoiseReport(line) {
  const out = { school: 0, medical: 0, residential: 0, total: 0 };
  if (!line || line.stations.length < 2) return out;
  const aff = noiseAffectedCells(line);
  out.school = aff.schools.size;
  out.medical = aff.medicals.size;
  out.total = out.school + out.medical;
  return out;
}
function stationShipName(st) {
  return (st && st.name) ? st.name : ('第 ' + (S.stations.indexOf(st) + 1) + ' 号站');
}
/* 线路已没有可继续升级的运力手段：股道 Lv.2、车厢 Lv.2 且列车已买到本线上限 */
function lineAtMaxUpgrade(line) {
  return !!line && (line.trackLv || 0) >= 2 && (line.carLv || 0) >= 2
    && lineDesiredTrains(line) >= lineTrainLimit(line) && !line.upTrack && !line.upCar;
}
/* 线路下一步可做的运力升级：加开列车 → 扩建股道 → 升级车厢；全满返回 null */
function lineNextUpgradeFocus(line) {
  if (!line) return null;
  if (lineDesiredTrains(line) < lineTrainLimit(line)) return 'train';
  if ((line.trackLv || 0) < 2) return 'track';
  if ((line.carLv || 0) < 2) return 'car';
  return null;
}
const UPGRADE_FOCUS_TXT = { train: '加开列车', track: '扩建股道', car: '升级车厢' };
/* 站台已满级且经过本站的所有线路都已满运力：候车拥挤已无对应升级可点 */
function stationCrowdHopeless(st) {
  if (!st || (st.capLv || 0) < 2) return false;
  const ls = S.lines.filter(function (l) { return lineLive(l) && l.stations.indexOf(st.id) >= 0; });
  return ls.length > 0 && ls.every(lineAtMaxUpgrade);
}
function collectFeedback() {
  const items = [];
  const liveLines = S.lines.filter(lineLive);
  for (const l of liveLines) l._li = S.lines.indexOf(l) + 1;

  // 1) 站台候车拥挤
  for (const st of S.stations) {
    if (st.state !== 'open' || !lineStations.has(st.id)) continue;
    const cap = stationCap(st);
    const eff = Math.max(st.queue.length, st.peakDay || 0, st.peakYest || 0);
    const ratio = eff / Math.max(1, cap);
    if (ratio < 0.6) continue;
    // 站台与经过线路均已达上限：没有任何可升级项，不再生成意见（否则会长期占住意见箱）
    if (stationCrowdHopeless(st)) continue;
    const over = eff > cap;
    const trWait = stationTransferWait(st);
    const myLines = [];
    for (const l of liveLines) if (l.stations.indexOf(st.id) >= 0) myLines.push(l);
    const li = myLines.length ? (S.lines.indexOf(myLines[0]) + 1) : 0;
    items.push({
      key: 'crowd:' + st.id, order: over ? 1 : 5, sev: over ? 3 : 2, icon: '🚉',
      title: stationShipName(st) + (over ? ' · 站台超载' : ' · 候车拥挤'),
      body: (li ? li + ' 号线' : '地铁') + ' 高峰候车 ' + eff + ' 人' + (trWait ? '（其中中转 ' + trWait + ' 人）' : '') + '，站台容量 ' + cap + ' 人（最多候车 ' + stationQueueLimit(st) + ' 人）' +
            (over ? '（超出 ' + (eff - cap) + ' 人，已经挤不上站台；队列满员后新到站乘客无法进站、直接流失，中转换乘不受限）' : '（已达 ' + Math.round(ratio * 100) + '%）') +
            '。市民希望扩建站台或加密班次，点击此意见可直接跳转到对应的升级项目。'
    });
  }

  // 2) 车厢拥挤 / 线路运力不足
  for (const line of liveLines) {
    const li = line._li;
    const load = Math.max(line.loadNow || 0, line.peakDay || 0, line.peakYest || 0);
    if (load < 0.7) continue;
    // 股道、车厢与列车都已满级：已没有任何运力升级可点，不再生成无法解决的拥挤意见占住意见箱
    if (lineAtMaxUpgrade(line)) continue;
    const cap = lineTrainCap(line), trains = line.trains.length, limit = lineTrainLimit(line);
    items.push({
      key: 'load:' + line.id, order: 3, sev: load >= 0.9 ? 3 : 2, icon: '🚆',
      title: li + ' 号线 · 车厢拥挤',
      body: '高峰列车平均满载率约 ' + Math.round(load * 100) + '%（单列容量 ' + cap + ' 人 · 运营 ' + trains + '/' + limit + ' 列 · 车厢 Lv.' + (line.carLv || 0) + '）。' +
            '乘客反映挤不上车。点击此意见可直接跳到加开列车 / 扩建股道 / 升级车厢（仅本线提升单列编组容量，按本线车厢数计价）。'
    });
  }

  // 3) 噪音扰民：只在轨道紧邻学校、或从医院下方穿过时产生
  for (const line of liveLines) {
    const li = line._li;
    const lv = line.noiseLv || 0;
    if (lv >= 2) continue;
    const rep = lineNoiseReport(line);
    const sensitive = rep.school + rep.medical;
    if (!sensitive) continue;
    const parts = [];
    if (rep.school) parts.push(rep.school + ' 所学校紧邻轨道');
    if (rep.medical) parts.push(rep.medical + ' 个医疗街区下方有轨道穿过');
    const pen = Math.round((rep.school * SAT_NOISE.school + rep.medical * SAT_NOISE.medical) * lineNoiseMul(line));
    let body = '沿线有 ' + parts.join('、') + '，列车噪音干扰课堂和病患休息，当前噪音干扰 -' + pen + '。';
    if (lv === 0) body += '可以改线绕开学校与医院，或点击此意见直接跳到该线路的低噪声线路改造。';
    else body += '已做减振降噪（Lv.' + lv + '），学校 / 医院仍受影响；可以改线绕开敏感设施，或点击此意见加装全封闭声屏障。';
    items.push({
      key: 'noise:' + line.id, order: 4, sev: 2, icon: '🔇',
      title: li + ' 号线 · 噪音扰民',
      body: body
    });
  }

  // 4) 票价偏高
  if (S.fareLevel >= 2) {
    const f = fareInfo();
    items.push({
      key: 'fare', order: 6, sev: 1, icon: '🎫',
      title: '票价偏高',
      body: '不少市民反映「' + f.name + '」票价（单程收入 ×' + f.mul + '）偏贵，有人宁可骑车或拼车也不坐地铁。可在左上角「🎫 票价」调回标准档。'
    });
  }

  // 5) 想坐地铁却没成行
  const un = Math.max(S.yestUnserved || 0, S.dayUnserved || 0);
  if (un >= 12) {
    items.push({
      key: 'unserved', order: 7, sev: 2, icon: '🚶',
      title: '有人坐不上地铁',
      body: '近一天有 ' + un + ' 位市民想坐地铁却没能成行（附近没有线路、换乘太绕，或站台满员无法进站）。建议延长、改线、新增线路覆盖更多街区，或扩建站台 / 加开列车疏散候车人流。'
    });
  }

  // 6) 整体满意度偏低
  if (S.satisfaction < 45 && S.lines.some(lineLive)) {
    items.push({
      key: 'protest', order: 0, sev: 3, icon: '📣',
      title: '居民集体表达不满',
      body: '全市居民满意度只有 ' + S.satisfaction + '%。可按 Tab 切到「居民满意度」图层查看红黄街区：覆盖不足、候车拥挤、噪音或票价中哪一项拉低了满意度，再选中车站 / 线路 / 轨道区段对应扩建 / 加车 / 降噪。'
    });
  }

  // ---- 意见节奏：持续观察一段时间才形成意见；按间隔逐条汇总；问题解决后冷却 ----
  const nowMin = (S.day - 1) * 1440 + S.time;
  if (!S.fbTrack) { S.fbTrack = {}; S.fbActive = {}; S.fbMute = {}; S.fbLastNewAt = -1e9; }
  const rawMap = {};
  for (const it of items) rawMap[it.key] = it;
  // 已汇总但问题已解决：移出意见箱，并进入冷却期，避免反复刷出
  for (const key of Object.keys(S.fbActive)) {
    if (!rawMap[key]) {
      delete S.fbActive[key];
      delete S.fbTrack[key];
      S.fbMute[key] = nowMin + CFG.feedbackCooldown;
    }
  }
  for (const key of Object.keys(S.fbTrack)) if (!rawMap[key]) delete S.fbTrack[key];
  // 观察期：问题连续存在达到对应严重度的反馈延迟，才进入“可提出”队列
  const ready = [];
  for (const it of items) {
    if (S.fbActive[it.key]) continue;
    if (S.fbMute[it.key] && S.fbMute[it.key] > nowMin) continue;
    if (S.fbMute[it.key]) delete S.fbMute[it.key];
    if (!S.fbTrack[it.key]) S.fbTrack[it.key] = { since: nowMin };
    const need = CFG.feedbackDelay[it.sev] != null ? CFG.feedbackDelay[it.sev] : 60;
    if (nowMin - S.fbTrack[it.key].since >= need) ready.push(it);
  }
  // 全局间隔 + 同时保留上限：每隔 feedbackInterval 才新增一条，最多 feedbackMax 条
  let activeN = Object.keys(S.fbActive).length;
  const lastAt = S.fbLastNewAt == null ? -1e9 : S.fbLastNewAt;
  if (ready.length && activeN < CFG.feedbackMax && nowMin - lastAt >= CFG.feedbackInterval) {
    ready.sort((a, b) => (b.sev - a.sev) || (a.order - b.order) || a.key.localeCompare(b.key));
    for (const it of ready) {
      if (activeN >= CFG.feedbackMax) break;
      // 正常节奏下第二次循环会因间隔不足立刻停止；间隔设为 0（测试）时可一次补多条
      if (nowMin - S.fbLastNewAt < CFG.feedbackInterval) break;
      S.fbActive[it.key] = true;
      S.fbLastNewAt = nowMin;
      activeN++;
    }
  }
  const out = items.filter(it => S.fbActive[it.key]);
  out.sort((a, b) => (b.sev - a.sev) || (a.order - b.order) || a.key.localeCompare(b.key));
  return out;
}

/* ---------- 意见箱跳转：点击某条意见 → 定位并打开对应车站 / 线路的升级菜单 ---------- */
function feedbackGoInfo(key) {
  const parts = String(key || '').split(':');
  const kind = parts[0], oid = parts[1];
  if (kind === 'crowd') {
    const st = stationById(oid);
    if (!st) return '';
    if (st.state === 'building') return '前往 · 查看车站';
    const crowdLine = crowdLiveLine(st);
    if (crowdLine) return '前往处理 · ' + (UPGRADE_FOCUS_TXT[lineNextUpgradeFocus(crowdLine)] || '加开列车');
    if ((st.capLv || 0) >= 2) return '前往 · 查看车站升级';
    if (st.expand) return '前往 · 查看扩建进度';
    return '前往处理 · 扩建站台';
  }
  if (kind === 'load') {
    const line = lineById(oid);
    if (!line) return '';
    if (lineAtMaxUpgrade(line)) return '前往查看 · 线路已达上限';
    const focus = lineNextUpgradeFocus(line);
    return focus ? '前往处理 · ' + UPGRADE_FOCUS_TXT[focus] : '前往查看 · 线路已达上限';
  }
  if (kind === 'noise') {
    const line = lineById(oid);
    if (!line) return '';
    return (line.noiseLv || 0) ? '前往处理 · 加装全封闭声屏障' : '前往处理 · 低噪声线路改造';
  }
  if (kind === 'fare') return '前往调整 · 调回标准票价';
  if (kind === 'unserved') return '前往查看 · 目的地需求图层';
  if (kind === 'protest') return '前往查看 · 居民满意度图层';
  return '';
}

function closeInbox() {
  const c = document.getElementById('inboxCard');
  if (c) c.hidden = true;
  inboxCache = '';
}

/* 站台已满级时，「候车拥挤」意见对应的升级转为给经过该站的线路加开列车 */
function crowdLiveLine(st) {
  if (!st || (st.capLv || 0) < 2) return null;
  const ls = S.lines.filter(function (l) { return lineLive(l) && l.stations.indexOf(st.id) >= 0; });
  return ls.find(function (l) { return !lineAtMaxUpgrade(l); }) || null;
}

/* 把世界坐标点放到可视安全区（避开顶栏、左上按钮、右侧图层面板、底部工具栏，并给升级菜单留出右侧空间）
   已在安全区内则不平移；返回平移后的屏幕坐标 */
function focusWorldPoint(wx, wy) {
  const p = P25.on ? proj25(wx, wy) : { x: wx, y: wy };
  let sx = view.ox + p.x * view.sc, sy = view.oy + p.y * view.sc;
  // y0 抬高到 360：菜单在目标右侧纵向居中，目标靠上时菜单会压到右上角图层面板
  const y0 = Math.min(360, Math.max(150, H - 260));
  const safe = { x0: 80, x1: Math.max(200, W - 392), y0, y1: Math.max(y0 + 60, H - 130) };
  if (sx < safe.x0 || sx > safe.x1 || sy < safe.y0 || sy > safe.y1) {
    const cx = Math.max(safe.x0 + 30, Math.min(safe.x1 - 30, W * 0.40));
    const cy = Math.max(safe.y0 + 30, Math.min(safe.y1 - 30, H * 0.47));
    view.ox = cx - p.x * view.sc;
    view.oy = cy - p.y * view.sc;
    clampViewPan();
    sx = view.ox + p.x * view.sc;
    sy = view.oy + p.y * view.sc;
  }
  return { x: sx, y: sy };
}

function focusAndOpenStation(st) {
  closeInbox();
  setTool('upgrade');
  const pt = focusWorldPoint(st.x, st.y);
  focusPulse = { x: st.x, y: st.y, t0: performance.now() };
  openUpMenu({ kind: 'station', stId: st.id }, pt.x, pt.y, false);
}

function focusAndOpenLine(line, focus, wx, wy) {
  if (wx == null || wy == null) {
    let sxx = 0, syy = 0, n = 0;
    for (const id of line.stations) { const q = stationById(id); if (q) { sxx += q.x; syy += q.y; n++; } }
    wx = n ? sxx / n : GRID.cols * GRID.cw / 2;
    wy = n ? syy / n : GRID.rows * GRID.ch / 2;
  }
  closeInbox();
  setTool('upgrade');
  const pt = focusWorldPoint(wx, wy);
  focusPulse = { x: wx, y: wy, t0: performance.now() };
  openUpMenu({ kind: 'line', lineId: line.id, focus: focus || null }, pt.x, pt.y, false);
}

function gotoFeedback(key) {
  const parts = String(key || '').split(':');
  const kind = parts[0], oid = parts[1] || '';
  if (kind === 'crowd') {
    const st = stationById(oid);
    if (!st) return null;
    // 站台已满级：意见对应“加密班次”，改为打开经过本站的线路升级菜单
    const line = crowdLiveLine(st);
    if (line) {
      const f = lineNextUpgradeFocus(line) || 'train';
      focusAndOpenLine(line, f, st.x, st.y);
      toast('「' + stationShipName(st) + '」站台已达最大规模，已打开 ' + (S.lines.indexOf(line) + 1) + ' 号线升级：' + UPGRADE_FOCUS_TXT[f]);
      return { kind: 'line', id: line.id, focus: f };
    }
    focusAndOpenStation(st);
    toast((st.capLv || 0) >= 2
      ? '「' + stationShipName(st) + '」站台与经过线路均已达运力上限，建议新建并行线路分流'
      : '已定位到「' + stationShipName(st) + '」车站升级：可扩建站台');
    return { kind: 'station', id: st.id, focus: 'expand' };
  }
  if (kind === 'load' || kind === 'noise') {
    const line = lineById(oid);
    if (!line) return null;
    const focus = kind === 'load' ? (lineNextUpgradeFocus(line) || 'train') : 'noise';
    focusAndOpenLine(line, focus);
    toast('已选中 ' + (S.lines.indexOf(line) + 1) + ' 号线升级：' + (kind === 'load' ? UPGRADE_FOCUS_TXT[focus] : '低噪声线路改造'));
    return { kind: 'line', id: line.id, focus: focus };
  }
  if (kind === 'fare') {
    closeInbox();
    const b = document.getElementById('fareBtn');
    if (b) {
      b.classList.add('attention');
      setTimeout(function () { b.classList.remove('attention'); }, 2400);
    }
    toast('票价偏高：点左上角「🎫 票价」调到「标准」档');
    return { kind: 'fare' };
  }
  if (kind === 'unserved') {
    closeInbox();
    setLayer('demand');
    toast('已切到「目的地需求」图层：看哪些街区有人想坐地铁却覆盖不到');
    return { kind: 'layer', layer: 'demand' };
  }
  if (kind === 'protest') {
    closeInbox();
    setLayer('satis');
    toast('已切到「居民满意度」图层：看红黄街区，点选车站 / 线路 / 区段对应升级');
    return { kind: 'layer', layer: 'satis' };
  }
  return null;
}

let inboxCache = '';
function refreshInbox(force) {
  const items = collectFeedback();
  S.feedbackCount = items.length;
  const urgent = items.some(it => it.sev >= 3);
  const badge = document.getElementById('inboxBadge');
  if (badge) {
    badge.hidden = !items.length;
    badge.textContent = items.length;
    badge.className = 'badge' + (urgent ? ' urgent' : '');
  }
  const card = document.getElementById('inboxCard');
  if (!card || card.hidden) { inboxCache = ''; return; }
  const list = document.getElementById('inboxList');
  if (!list) return;
  let html = '';
  if (!items.length) {
    html = '<div class="inbox-empty">暂无集中意见，市民对当前地铁运营比较满意 ✓</div>';
  } else {
    for (const it of items) {
      const go = feedbackGoInfo(it.key);
      html += '<div class="inbox-item sev' + it.sev + '" role="button" tabindex="0" data-fb="' + escHtml(it.key) + '" title="点击跳转到对应升级项目">' +
        '<div class="inbox-it-title"><span class="inbox-icon">' + it.icon + '</span><b>' + escHtml(it.title) + '</b></div>' +
        '<div class="inbox-it-body">' + escHtml(it.body) + '</div>' +
        (go ? '<div class="inbox-it-go"><span>' + escHtml(go) + '</span><i>›</i></div>' : '') + '</div>';
    }
  }
  if (force || html !== inboxCache) { inboxCache = html; list.innerHTML = html; }
}

function updateUI() {
  updateGoals();
  const h = Math.floor(S.time / 60) % 24;
  const m = Math.floor(S.time % 60);
  document.getElementById('clock').textContent = pad2(h) + ':' + pad2(m);
  document.getElementById('day').textContent = '第 ' + S.day + ' 天';
  const dInfo = daylightInfo(S.time);
  const pIcon = dInfo.warm > 0.25 ? (dInfo.dawn >= dInfo.dusk ? '🌅' : '🌇') : (dInfo.night > 0.55 ? '🌙' : '☀️');
  document.getElementById('period').textContent = pIcon + ' ' + periodName(S.time);
  document.getElementById('dayBar').style.width = (S.time / 1440 * 100) + '%';

  const moneyEl = document.getElementById('money');
  moneyEl.textContent = (S.money < 0 ? '-¥' : '¥') + Math.abs(Math.round(S.money)).toLocaleString();
  moneyEl.className = 'value' + (S.money < 1000 ? ' warn' : '');
  const moneyLb = document.getElementById('moneyLabel');
  if (moneyLb) moneyLb.textContent = S.money < 0 ? '负债 ' + (S.debtDays || 0) + '/' + DEBT.maxDays + ' 天' : '资金';
  const moneyBox = moneyEl.parentNode;
  if (moneyBox) moneyBox.title = '可借款额度 ¥' + creditLimit().toLocaleString() + '，负债每日计息 ' + Math.round(DEBT.rate * 100) + '%，连续负债 ' + DEBT.maxDays + ' 天即破产';
  const trEl = document.getElementById('trust');
  if (trEl) {
    const t = Math.round(S.trust), r = trustRate();
    trEl.textContent = t + (r > 0.3 ? ' ↑' : (r < -0.3 ? ' ↓' : ''));
    trEl.className = 'value' + (t < 30 ? ' warn' : (t >= 70 ? ' good' : ''));
    if (trEl.parentNode) trEl.parentNode.title = '市民信任度：每天 ' + (r >= 0 ? '+' : '') + r.toFixed(1) + '。满意度低于 ' + TRUST.low + '% 会下降，高于 ' + TRUST.high + '% 会回升，归零即被撤换';
  }
  const satEl = document.getElementById('satisfaction');
  if (satEl) {
    satEl.textContent = S.satisfaction + '%';
    satEl.className = 'value' + (S.satisfaction >= 70 ? ' good' : (S.satisfaction < 45 ? ' warn' : ''));
  }
  document.getElementById('riders').textContent = S.dayRiders.toLocaleString();
  document.getElementById('income').textContent = '¥' + Math.round(S.dayRevenue).toLocaleString();
  document.getElementById('unserved').textContent = S.dayUnserved.toLocaleString();
  const _cft = document.getElementById('cfTime');
  if (_cft) _cft.textContent = cfDayTimeTxt();
}

/* ============================================================
   统计界面：过去 24 小时站点 / 线路客流与换乘趋势
============================================================ */
function statsTrendSVG(sIn, sXf) {
  const W0 = 720, H0 = 148, L = 34, R = 10, T = 10, B = 22;
  const iw = W0 - L - R, ih = H0 - T - B, n = STAT_HOURS;
  const rawMax = Math.max.apply(null, sIn.concat(sXf));
  let peak = 4;
  if (rawMax > 4) {
    const p = Math.pow(10, Math.floor(Math.log10(rawMax)));
    const m = rawMax / p;
    peak = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }
  const yOf = v => T + ih - (v / peak) * ih;
  const xc = i => L + (i + 0.5) * iw / n;
  const bw = Math.max(6, Math.min(16, iw / n * 0.56));
  const h0 = statHourNow();
  let s = '<svg class="sx-chart" viewBox="0 0 ' + W0 + ' ' + H0 + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="过去 24 小时进站与换乘趋势">';
  s += '<defs><linearGradient id="sxBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa1ff"/><stop offset="1" stop-color="#2f62c8"/></linearGradient></defs>';
  for (let k = 0; k < 3; k++) {
    const frac = k / 2, y = T + ih - frac * ih;
    s += '<line x1="' + L + '" y1="' + y.toFixed(1) + '" x2="' + (W0 - R) + '" y2="' + y.toFixed(1) + '" stroke="rgba(255,255,255,' + (frac ? 0.07 : 0.16) + ')" stroke-width="1"/>';
    s += '<text x="' + (L - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="#7f91a8">' + Math.round(peak * frac) + '</text>';
  }
  for (let i = 0; i < n; i++) {
    const hd = (((h0 - (n - 1 - i)) % 24) + 24) % 24;
    const lbl = pad2(hd) + ':00';
    if (sIn[i] > 0) {
      const x = xc(i) - bw / 2, y = yOf(sIn[i]), hpx = T + ih - y;
      s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, hpx).toFixed(1) + '" rx="2" fill="url(#sxBar)"><title>' + lbl + ' 进站 ' + Math.round(sIn[i]) + ' 人次</title></rect>';
    }
    if (i % 4 === 0 || i === n - 1) {
      const anchor = i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle');
      const tx = i === 0 ? L : (i === n - 1 ? W0 - R : xc(i));
      s += '<text x="' + tx.toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="' + anchor + '" font-size="9.5" fill="#7f91a8">' + pad2(hd) + '时</text>';
    }
  }
  if (sXf.some(v => v > 0)) {
    s += '<path d="' + sXf.map((v, i) => (i ? 'L' : 'M') + xc(i).toFixed(1) + ' ' + yOf(v).toFixed(1)).join(' ') + '" fill="none" stroke="#ffb347" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>';
    for (let i = 0; i < n; i++) {
      if (sXf[i] <= 0) continue;
      const hd = (((h0 - (n - 1 - i)) % 24) + 24) % 24;
      s += '<circle cx="' + xc(i).toFixed(1) + '" cy="' + yOf(sXf[i]).toFixed(1) + '" r="2.4" fill="#ffb347" stroke="#141a24" stroke-width="1"><title>' + pad2(hd) + ':00 换乘 ' + Math.round(sXf[i]) + ' 次</title></circle>';
    }
  }
  s += '</svg>';
  return s;
}

function refreshStatsUI() {
  const body = document.getElementById('statsBody');
  if (!body) return;
  const rng = document.getElementById('statsRange');
  if (rng) rng.textContent = statRangeText();
  // 刷新时保留滚动位置与悬停不易，仅保留滚动位置
  const keep = {};
  body.querySelectorAll('.sx-scroll[data-k]').forEach(el => { keep[el.dataset.k] = el.scrollTop; });
  const bTop = body.scrollTop;

  const g = statRoll(GLOBAL_STAT);
  const sIn = statSeries(GLOBAL_STAT, 'in'), sXf = statSeries(GLOBAL_STAT, 'xfer');

  // ---- 站点 ----
  const stRows = [];
  let queueNow = 0, openStN = 0;
  for (const st of S.stations) {
    const open = st.state === 'open';
    if (open) { openStN++; queueNow += st.queue ? st.queue.length : 0; }
    const r = statRoll(st._st);
    const tot = r.in + r.out + r.xfer;
    if (!open && tot === 0) continue;              // 在建且还没数据的站先不占行
    let dots = '';
    for (const l of S.lines) if (l.index && l.index[st.id] !== undefined) dots += '<i class="sx-dot" style="background:' + l.color + '"></i>';
    if (!dots) dots = '<i class="sx-dot" style="background:#4a5a70"></i>';
    stRows.push({ name: st.name || '未命名站', dots: dots, q: open ? (st.queue ? st.queue.length : 0) : 0, open: open, in: r.in, out: r.out, xfer: r.xfer, tot: tot });
  }
  stRows.sort((a, b) => b.tot - a.tot || b.in - a.in);
  let xferTop = null;
  for (const r of stRows) if (r.xfer > 0 && (!xferTop || r.xfer > xferTop.xfer)) xferTop = r;

  // ---- 线路 ----
  const lnRows = [];
  for (let li = 0; li < S.lines.length; li++) {
    const l = S.lines[li];
    const r = statRoll(l._st);
    lnRows.push({ li: li, name: (li + 1) + ' 号线', color: l.color, ride: r.ride, xfer: r.xfer, nst: l.stations.length, ntr: l.trains.length, live: lineLive(l), build: !!(l.build || l.pending) });
  }
  lnRows.sort((a, b) => b.ride - a.ride || a.li - b.li);
  let rideMax = 1;
  for (const r of lnRows) if (r.ride > rideMax) rideMax = r.ride;

  // ---- KPI ----
  const kpi = (label, val, sub, hot, tip) => '<div class="sx-kpi' + (hot ? ' hot' : '') + '"><span>' + label + '</span><b>' + val + '</b><small' + (tip ? ' title="' + tip + '"' : '') + '>' + sub + '</small></div>';
  const avg = g.out > 0 ? (g.xfer / g.out).toFixed(2) : '0.00';
  const xferSub = xferTop ? ('最多：' + escHtml(xferTop.name) + ' ' + Math.round(xferTop.xfer) + ' 次') : '过去 24h 暂无换乘';
  let html = '<div class="sx-kpis">' +
    kpi('进站人次', Math.round(g.in).toLocaleString(), '起始乘客进站候车') +
    kpi('完成行程', Math.round(g.out).toLocaleString(), '到达目的地下车') +
    kpi('乘车人次', Math.round(g.ride).toLocaleString(), '分段计，换乘重复计入') +
    kpi('换乘次数', Math.round(g.xfer).toLocaleString(), xferSub, g.xfer > 0, xferSub) +
    kpi('平均换乘', avg, '次 / 每次完成行程') +
    kpi('实时候车', Math.round(queueNow).toLocaleString(), '当前 ' + openStN + ' 个开放站') +
    '</div>';

  // ---- 趋势 ----
  html += '<div class="sx-card"><div class="sx-card-h"><b>小时客流趋势</b><span>按游戏内整点汇总，最右为当前小时</span>' +
    '<div class="sx-legend"><span><i style="background:#4f83e8"></i>进站人次</span><span><i style="background:#ffb347;border-radius:50%"></i>换乘次数</span></div></div>' +
    statsTrendSVG(sIn, sXf) + '</div>';

  // ---- 站点表 ----
  let stHtml;
  if (!stRows.length) {
    stHtml = '<div class="sx-empty">还没有站点数据：建站、通车后，进站 / 出站 / 换乘会按游戏内小时自动累计。</div>';
  } else {
    stHtml = '<div class="sx-scroll" data-k="st"><table class="sx-table"><thead><tr>' +
      '<th>站点</th><th title="起始乘客进站候车人次">进站</th><th title="到达目的地下车人次（完成行程）">出站</th>' +
      '<th title="在中转站下车再候车的人次">换乘</th><th title="进站 + 出站 + 换乘">合计</th></tr></thead><tbody>';
    stRows.forEach((r, i) => {
      const extra = r.open ? '' : ' ·在建';
      stHtml += '<tr' + (r.open ? '' : ' style="opacity:.55"') + '>' +
        '<td class="nm" title="' + escHtml(r.name) + extra + '"><span class="sx-rank">' + (i + 1) + '</span>' + r.dots + escHtml(r.name) + extra + '</td>' +
        '<td>' + Math.round(r.in).toLocaleString() + '</td><td>' + Math.round(r.out).toLocaleString() + '</td>' +
        '<td>' + Math.round(r.xfer).toLocaleString() + '</td><td class="tot">' + Math.round(r.tot).toLocaleString() + '</td></tr>';
    });
    stHtml += '</tbody></table></div>';
  }

  // ---- 线路表 ----
  let lnHtml;
  if (!lnRows.length) {
    lnHtml = '<div class="sx-empty">还没有线路：画线并建成通车后，这里会显示每条线路 24 小时的乘车与换乘衔接。</div>';
  } else {
    lnHtml = '<div class="sx-scroll" data-k="ln"><table class="sx-table"><thead><tr>' +
      '<th>线路</th><th title="每乘一段计 1 人次">乘车人次</th><th title="在本线下车换出、或换入本线，各计 1">换乘衔接</th><th>站 / 车</th></tr></thead><tbody>';
    for (const r of lnRows) {
      const pw = Math.max(0, Math.round(r.ride / rideMax * 100));
      const stTxt = r.build ? ' ·施工中' : (r.live ? '' : ' ·待通车');
      lnHtml += '<tr' + (r.live ? '' : ' style="opacity:.55"') + '>' +
        '<td class="nm" title="' + r.name + stTxt + '"><i class="sx-dot" style="background:' + r.color + ';width:8px;height:8px;margin-right:5px"></i>' + r.name + stTxt + '</td>' +
        '<td>' + Math.round(r.ride).toLocaleString() + '<div class="sx-bar"><i style="width:' + pw + '%;background:' + r.color + '"></i></div></td>' +
        '<td>' + Math.round(r.xfer).toLocaleString() + '</td><td>' + r.nst + ' / ' + r.ntr + '</td></tr>';
    }
    lnHtml += '</tbody></table></div>';
  }

  html += '<div class="sx-grid">' +
    '<div class="sx-card"><div class="sx-card-h"><b>站点人流 · 过去 24h</b><span>按合计吞吐降序</span></div>' + stHtml + '</div>' +
    '<div class="sx-card"><div class="sx-card-h"><b>线路人流 · 过去 24h</b><span>按乘车人次降序</span></div>' + lnHtml + '</div>' +
    '</div>' +
    '<div class="sx-note">口径：<b>进站</b> = 起始乘客进站候车；<b>出站</b> = 到达目的地下车（完成 1 次行程）；<b>换乘</b> = 中转站下车再候车（1 次换乘事件）；站点「合计」= 进站 + 出站 + 换乘。线路「乘车人次」每乘一段计 1；「换乘衔接」= 在本线下车换出或换入本线各计 1（一次换乘在上下两条线上各记 1 次）。「平均换乘」= 换乘次数 ÷ 完成行程数。仅统计已上车的客流，步行直达与未服务不计。数据随游戏时间滚动，暂停时保持。</div>';

  body.innerHTML = html;
  body.scrollTop = bTop;
  body.querySelectorAll('.sx-scroll[data-k]').forEach(el => { if (keep[el.dataset.k] != null) el.scrollTop = keep[el.dataset.k]; });
}

function openStats() {
  const m = document.getElementById('statsModal');
  if (!m) return;
  m.hidden = false;
  refreshStatsUI();
}
function closeStats() {
  const m = document.getElementById('statsModal');
  if (m) m.hidden = true;
}

function renderLineList() {
  const el = document.getElementById('lineList');
  if (!S.lines.length && !S.drawing) {
    el.innerHTML = '<div class="line-chip empty">还没有线路</div>';
    return;
  }
  let html = '';
  for (let li = 0; li < S.lines.length; li++) {
    const line = S.lines[li];
    let status = '';
    if (line.build) {
      status = ' · 施工中 ' + pctOf(line.build) + '%（剩 ' + fmtDur(line.build.left) + '）';
    } else if (line.pending) {
      status = ' · 改线施工 ' + pctOf(line.pending) + '%（剩 ' + fmtDur(line.pending.left) + '）';
    } else if (!lineLive(line)) {
      status = ' · 待车站建成';
    }
    let ext = '';
    if (lineLive(line)) {
      ext = ' · 车' + line.trains.length + '/' + lineTrainLimit(line);
      if (line.trackLv) ext += ' · 股道Lv.' + line.trackLv;
      if (line.carLv) ext += ' · 车厢Lv.' + line.carLv;
      if (line.noiseLv) ext += ' · 降噪Lv.' + line.noiseLv;
      if (line.upTrack) ext += ' · 股道施工 ' + pctOf(line.upTrack) + '%';
      if (line.upCar) ext += ' · 车厢施工 ' + pctOf(line.upCar) + '%';
      if (line.upNoise) ext += ' · 降噪施工 ' + pctOf(line.upNoise) + '%';
    }
    const spentAll = line.spent + (line.pending ? (line.pending.cost || 0) : 0) + (line.upSpent || 0);
    html += '<div class="line-chip clickable" data-line="' + line.id + '" title="点击选择线路：加开列车 / 扩建股道 / 降噪改造"><i style="background:' + line.color + '"></i>' +
            (li + 1) + ' 号线 · ' + line.stations.length + ' 站' + (line.loop ? ' · 环线' : '') + status + ext +
            ' · ¥' + Math.round(spentAll).toLocaleString() + '</div>';
  }
  if (S.drawing) {
    const d = S.drawing;
    let tip;
    if (d.mode === 'redraw') {
      const li = S.lines.findIndex(l => l.id === d.editLineId);
      tip = '改线 ' + (li + 1) + ' 号线 · 重画这一段（' + Math.max(0, d.points.length - 1) + ' 段）';
    } else if (d.mode === 'extend') {
      const li = S.lines.findIndex(l => l.id === d.editLineId);
      tip = '延长 ' + (li + 1) + ' 号线 · 已接 ' + Math.max(0, d.points.length - d.baseLen) + ' 站';
    } else {
      tip = '绘制中 ' + d.points.length + ' 站';
    }
    const wpN = (d.segChunks && d.segChunks.length) ? d.segChunks.length : 0;
    if (wpN) tip += ' · 已固定 ' + wpN + ' 个走向点';
    html += '<div class="line-chip" style="border-color:' + d.color + '"><i style="background:' +
            d.color + '"></i>' + tip + '</div>';
  }
  el.innerHTML = html;
  syncUpMenuChip();
}

/* ============================================================
   右下角「市民留言」：按当前运营状况滚动生成的市民留言流
   · 周期刷新：候车拥挤 / 线路满载 / 票价 / 换乘 / 噪音 / 枢纽接驳 / 施工 / 满意度 / 网络规模 / 时段
   · 事件即时留言：线路通车、车站启用、机场开放、票价调整
============================================================ */
const CF_FEED_BASE = 9.0;     // 1× 速度下自动刷新间隔（现实秒）
const CF_FEED_SHOW = 3;       // 窗口内展示的最新条数
const CF_FEED_KEEP = 30;      // 内部保留的历史条数
const CF_FEED = {
  items: [], clock: 0, eventClock: 0, seq: 0, lastKind: '', snap: null, collapsed: false
};
const CF_PERSONAS = {
  good: [['👩‍💼', '通勤族'], ['👨', '上班族'], ['🧓', '退休居民'], ['👩', '新市民'], ['🧳', '外地游客'], ['🎒', '学生党']],
  bad: [['😤', '上班族'], ['🙅', '附近居民'], ['🧑‍💼', '通勤族'], ['🎒', '学生党'], ['👩‍👧', '带娃家长'], ['🧓', '退休居民']],
  info: [['🧑', '市民'], ['🚶', '路人'], ['👨‍🔧', '上班族'], ['👩', '乘客']],
  neutral: [['🧑', '市民'], ['👩', '乘客'], ['🚶', '路人']]
};
function cfLineNo(line) { const i = S.lines.indexOf(line); return i >= 0 ? i + 1 : 0; }
function cfLineOfStation(st) {
  if (!st) return null;
  for (let i = 0; i < S.lines.length; i++) {
    const l = S.lines[i];
    if (lineLive(l) && l.stations.indexOf(st.id) >= 0) return { line: l, no: i + 1 };
  }
  return null;
}
function cfLive() {
  const out = [];
  for (let i = 0; i < S.lines.length; i++) { const l = S.lines[i]; if (lineLive(l)) out.push({ line: l, no: i + 1 }); }
  return out;
}
function cfOpenStations() {
  const out = [];
  for (const st of S.stations) if (st.state === 'open') out.push(st);
  return out;
}
function cfMaxLoad(line) { return Math.max(line.loadNow || 0, line.peakDay || 0, line.peakYest || 0); }
function cfStationEff(st) { return Math.max(st.queue ? st.queue.length : 0, st.peakDay || 0, st.peakYest || 0); }
function cfHour() { return ((S.time / 60) % 24 + 24) % 24; }
function cfPeriodWord() {
  const h = cfHour();
  if (h >= 7 && h < 9.5) return '早高峰';
  if (h >= 17 && h < 19.5) return '晚高峰';
  if (h >= 11 && h < 14) return '中午';
  if (h >= 22 || h < 5) return '夜里';
  return '今天';
}
function cfDayTimeTxt() {
  const h = Math.floor((((S.time % 1440) + 1440) % 1440) / 60);
  const m = Math.floor((((S.time % 60) + 60) % 60));
  return '第 ' + S.day + ' 天 ' + pad2(h) + ':' + pad2(m);
}
function cfPersona(tone) {
  const pool = CF_PERSONAS[tone] || CF_PERSONAS.neutral;
  const p = pool[Math.floor(Math.random() * pool.length)];
  return { icon: p[0], user: p[1] };
}
function cfMk(tone, text, extra) {
  const p = cfPersona(tone);
  const m = { tone: tone || 'neutral', icon: p.icon, user: p.user, text: text, lineNo: 0, color: '' };
  if (extra) for (const k in extra) m[k] = extra[k];
  return m;
}
function cfPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function cfPickW(arr, wf) {
  if (!arr.length) return null;
  let sum = 0;
  for (const it of arr) { const w = Math.max(0, wf(it)); sum += w; }
  if (sum <= 0) return arr[Math.floor(Math.random() * arr.length)];
  let r = Math.random() * sum;
  for (const it of arr) {
    const w = Math.max(0, wf(it));
    if (r < w) return it;
    r -= w;
  }
  return arr[arr.length - 1];
}
function cfLineHint(line) {
  if (lineNextUpgradeFocus(line) === null) return '车都加到最满了还是挤，真该修条平行线路分流。';
  const f = lineNextUpgradeFocus(line);
  if (f === 'train') return '能不能再加开几列车？';
  if (f === 'track') return '听说股道还能扩建，快点动工吧。';
  if (f === 'car') return '要是能升级车厢、多装点人就好了。';
  return '希望早点改善运力。';
}
/* 汇总当前运营快照，供各条留言模板判断与取数 */
function cfCtx() {
  const live = cfLive();
  const openSt = cfOpenStations();
  const served = {};
  for (const o of live) for (const sid of o.line.stations) served[sid] = true;
  const stInfo = [];
  let topSt = null;
  for (const st of openSt) {
    if (!served[st.id]) continue;
    const eff = cfStationEff(st);
    const cap = Math.max(1, stationCap(st));
    const ratio = eff / cap;
    const info = { st: st, eff: eff, cap: cap, ratio: ratio };
    stInfo.push(info);
    if (!topSt || ratio > topSt.ratio) topSt = info;
  }
  const linesWithLoad = [];
  let topLine = null;
  for (const o of live) {
    const load = cfMaxLoad(o.line);
    const info = { line: o.line, no: o.no, load: load };
    linesWithLoad.push(info);
    if (!topLine || load > topLine.load) topLine = info;
  }
  const noisy = [];
  for (const o of live) {
    const line = o.line;
    if ((line.noiseLv || 0) >= 2) continue;
    const rep = lineNoiseReport(line);
    if (rep.school + rep.medical > 0) noisy.push({ line: line, no: o.no, rep: rep, lv: line.noiseLv || 0 });
  }
  const xfers = [];
  for (const st of openSt) {
    const ls = [];
    for (const o of live) if (o.line.stations.indexOf(st.id) >= 0) ls.push(o);
    if (ls.length >= 2) xfers.push({ st: st, lines: ls, ratio: cfStationEff(st) / Math.max(1, stationCap(st)) });
  }
  const hubs = [];
  for (const ar of (S.specialAreas || [])) {
    if (!ar || !ar.open) continue;
    let best = null, bd = 99;
    for (const st of openSt) {
      const cell = cellAt(st);
      if (!cell) continue;
      const d = hubDistance(ar, cell);
      if (d < bd) { bd = d; best = st; }
    }
    hubs.push({ area: ar, st: best, d: bd });
  }
  /* 规划吐槽：站距过近 / 线路绕大圈 / 隔街两站不能换乘 */
  const closeSegs = [], detours = [], nearPairs = [];
  const cellSz = (GRID.cw + GRID.ch) / 2 || 1;
  for (const o of live) {
    const line = o.line, ids = line.stations, n = ids.length;
    if (!n || line.build || line.pending) continue;
    const sts = ids.map(function (id) { return stationById(id); });
    const segN = line.loop ? n : n - 1;
    let chain = 0;
    for (let i = 0; i < segN; i++) {
      const a = sts[i], b = sts[(i + 1) % n];
      if (!a || !b) continue;
      const dm = dist(a, b);
      chain += dm;
      const dc = dm / cellSz;
      if (dc <= 2.3 && a.state === 'open' && b.state === 'open') closeSegs.push({ line: line, no: o.no, a: a, b: b, d: dc });
    }
    const actual = lineLength(line);
    if (actual <= 0) continue;
    let best = null;
    if (chain > 0) {
      const rr = actual / chain;
      if (rr >= 2.0 && actual / cellSz >= 4.5) best = { type: 'bend', ratio: rr, extra: (actual - chain) / cellSz };
    }
    if (!line.loop && n >= 2) {
      const a = sts[0], b = sts[n - 1];
      const straight = a && b ? dist(a, b) : 0;
      if (straight >= 0.8 * cellSz) {
        const r = actual / straight;
        if (r >= 2.2 && actual / cellSz >= 5 && (!best || r > best.ratio)) {
          best = { type: 'ring', ratio: r, straight: straight / cellSz, actual: actual / cellSz };
        }
      }
    }
    if (best) detours.push({ line: line, no: o.no, type: best.type, ratio: best.ratio, extra: best.extra || 0, straight: best.straight || 0, actual: best.actual || 0 });
  }
  for (let i = 0; i < openSt.length; i++) {
    for (let j = i + 1; j < openSt.length; j++) {
      const a = openSt[i], b = openSt[j];
      const dc = dist(a, b) / cellSz;
      if (dc > 1.7) continue;
      let shared = false;
      for (const o of live) {
        const sid = o.line.stations;
        if (sid.indexOf(a.id) >= 0 && sid.indexOf(b.id) >= 0) { shared = true; break; }
      }
      if (!shared) nearPairs.push({ a: a, b: b, d: dc });
    }
  }
  return {
    live: live, openSt: openSt, stInfo: stInfo, topSt: topSt,
    linesWithLoad: linesWithLoad, topLine: topLine, noisy: noisy, xfers: xfers, hubs: hubs,
    closeSegs: closeSegs, detours: detours, nearPairs: nearPairs,
    unserved: Math.max(S.yestUnserved || 0, S.dayUnserved || 0)
  };
}

const CF_KINDS = {
  /* 站台候车拥挤 */
  crowd: {
    weight: function (c) {
      const r = c.topSt ? c.topSt.ratio : 0;
      return r >= 1 ? 3.2 : r >= 0.75 ? 2.2 : r >= 0.55 ? 1.2 : 0;
    },
    build: function (c) {
      const si = cfPickW(c.stInfo.filter(function (x) { return x.ratio >= 0.55; }), function (x) { return x.ratio; });
      if (!si) return null;
      const st = si.st, nm = '「' + stationShipName(st) + '」站', eff = si.eff, cap = si.cap;
      const period = cfPeriodWord();
      const fixed = (st.capLv || 0) >= 2;
      const tail = fixed
        ? cfPick(['站台已经扩到最大了，希望多开几班车。', '站台已到最大规模，人还是这么多，只能盼着加车了。'])
        : cfPick(['希望站台能扩建一下，至少有个落脚的地方。', '听说站台可以扩建，盼着早点动工。']);
      let head;
      if (si.ratio >= 1) {
        head = cfPick([
          nm + '今天超员了，候车的有 ' + eff + ' 人，站台容量才 ' + cap + ' 人，好多人挤不进去。',
          period + '的' + nm + '全是人，候车的 ' + eff + ' 个、站台只装得下 ' + cap + ' 个，队伍都排到出入口了。'
        ]);
      } else {
        head = cfPick([
          period + '在' + nm + '等车，站台上乌泱泱全是人，候车的有 ' + eff + ' 个。',
          nm + '的候车人数到了 ' + eff + ' 人，站台容量 ' + cap + ' 人，站得满满当当。'
        ]);
      }
      return cfMk('bad', head + tail);
    }
  },
  /* 车厢拥挤 */
  lineBusy: {
    weight: function (c) {
      const l = c.topLine ? c.topLine.load : 0;
      return l >= 0.92 ? 3.2 : l >= 0.75 ? 2.4 : l >= 0.58 ? 1.2 : 0;
    },
    build: function (c) {
      const li = cfPickW(c.linesWithLoad.filter(function (x) { return x.load >= 0.58; }), function (x) { return x.load; });
      if (!li) return null;
      const no = li.no, pct = Math.round(li.load * 100), period = cfPeriodWord();
      const head = cfPick([
        no + ' 号线' + period + '太挤了，满载率都到 ' + pct + '% 了，车门差点关不上。',
        '坐 ' + no + ' 号线像打仗，车上满载率 ' + pct + '%，站台的人经常挤不上去。',
        no + ' 号线的车一来就满，满载率 ' + pct + '%，挤得连扶手都够不着。'
      ]);
      return cfMk('bad', head + cfLineHint(li.line), { lineNo: no, color: li.line.color });
    }
  },
  /* 等车太久（列车太少） */
  lineWait: {
    weight: function (c) {
      for (const o of c.live) if (o.line.trains.length <= 1) return 1.5;
      return 0;
    },
    build: function (c) {
      const cand = c.live.filter(function (o) { return o.line.trains.length <= 1; });
      if (!cand.length) return null;
      const o = cfPick(cand);
      const hint = lineNextUpgradeFocus(o.line) === 'train' ? '希望能加开列车，别让人干等。' : cfLineHint(o.line);
      const head = cfPick([
        o.no + ' 号线车次太少了，在站台等了好半天才来一班。',
        '等 ' + o.no + ' 号线等得腿都酸了，半天看不到一辆车进站。'
      ]);
      return cfMk('bad', head + hint, { lineNo: o.no, color: o.line.color });
    }
  },
  /* 噪音扰民 */
  noise: {
    weight: function (c) {
      if (!c.noisy.length) return 0;
      let m = 0;
      for (const n of c.noisy) m = Math.max(m, n.rep.school + n.rep.medical);
      return m >= 2 ? 2.2 : 1.6;
    },
    build: function (c) {
      if (!c.noisy.length) return null;
      const n = cfPick(c.noisy);
      let text;
      if (n.rep.school > 0) {
        text = cfPick([
          n.no + ' 号线从学校旁边经过，列车一过轰隆隆的，孩子上课都听不清老师讲话。',
          n.no + ' 号线贴着一所学校走，教室里全是列车声，家长们都很有意见。'
        ]);
        text += n.lv === 0 ? '希望能做减振降噪。' : '已经做了降噪还是有点吵，希望再加装声屏障。';
      } else {
        text = cfPick([
          n.no + ' 号线从医院下面穿过，列车声吵得住院病人休息不好。',
          n.no + ' 号线经过医院正下方，夜里过车的声音让病患很难入睡。'
        ]);
        text += n.lv === 0 ? '希望尽快做降噪处理。' : '做了降噪还是能听到，希望再加装全封闭声屏障。';
      }
      return cfMk('bad', text, { lineNo: n.no, color: n.line.color });
    }
  },
  /* 票价 */
  fare: {
    weight: function () { return S.fareLevel >= 2 ? 2.2 : S.fareLevel === 0 ? 1.0 : 0.35; },
    build: function () {
      const f = fareInfo();
      if (S.fareLevel >= 2) {
        return cfMk('bad', cfPick([
          '现在票价是「' + f.name + '」档，一天来回通勤比以前贵了不少，身边有人改骑车了。',
          '「' + f.name + '」票价有点吃不消，一个月交通费涨了一截，希望能调回来。'
        ]));
      }
      if (S.fareLevel === 0) {
        return cfMk('good', cfPick([
          '最近有「' + f.name + '」票价，坐地铁比开车划算多了，周末车厢里人都多了。',
          '「' + f.name + '」档真贴心，通勤成本降了，身边不少同事都改坐地铁。'
        ]));
      }
      return cfMk('info', cfPick([
        '「' + f.name + '」票价还能接受，希望能一直保持下去。',
        '票价不算贵，要是班次再密一点就更好了。'
      ]));
    }
  },
  /* 有人想坐地铁却没成行 */
  unserved: {
    weight: function (c) {
      return c.unserved >= 12 ? 2.2 : c.unserved >= 5 ? 1.2 : 0;
    },
    build: function (c) {
      const n = Math.round(c.unserved);
      if (n <= 0) return null;
      return cfMk('bad', cfPick([
        '今天又有 ' + n + ' 个人想坐地铁没坐上，有附近没线路的，也有站台满了进不去的。',
        '听说近一天有 ' + n + ' 位市民想坐地铁却没成行，希望能多覆盖些街区、多加点运力。',
        '我们这片还没通地铁，每天要走二十多分钟去别的站，盼着线路延伸过来。'
      ]));
    }
  },
  /* 满意度 */
  satGood: {
    weight: function (c) { return S.satisfaction >= 72 && c.openSt.length > 0 ? 1.7 : 0; },
    build: function (c) {
      if (S.satisfaction < 72 || !c.openSt.length) return null;
      return cfMk('good', cfPick([
        '最近坐地铁越来越方便了，满意度都到 ' + S.satisfaction + '% 了，给规划部门点个赞。',
        '小区附近就有地铁站，去哪儿都快，身边人都说这地铁修得好（' + S.satisfaction + '%）。',
        '现在地铁干净又准点，满意度 ' + S.satisfaction + '% 不是白来的，希望继续保持。'
      ]));
    }
  },
  satBad: {
    weight: function (c) { return S.satisfaction < 45 && c.live.length > 0 ? 2.3 : 0; },
    build: function (c) {
      if (S.satisfaction >= 45 || !c.live.length) return null;
      return cfMk('bad', cfPick([
        '最近大家都在抱怨地铁，满意度只有 ' + S.satisfaction + '% 了，票价、拥挤、噪音总得解决一样吧。',
        '问了一圈邻居，对现在的地铁都不太满意（' + S.satisfaction + '%），希望多听听市民意见。',
        '满意度跌到 ' + S.satisfaction + '% 了，再不想办法改善，坐地铁的人只会越来越少。'
      ]));
    }
  },
  satMid: {
    weight: function (c) { return S.satisfaction >= 45 && S.satisfaction < 72 && c.live.length > 0 ? 0.7 : 0; },
    build: function (c) {
      if (S.satisfaction < 45 || S.satisfaction >= 72 || !c.live.length) return null;
      return cfMk('neutral', cfPick([
        '现在满意度 ' + S.satisfaction + '%，不算差，但高峰还是挤，希望再提升一点。',
        '有地铁总比没有强（满意度 ' + S.satisfaction + '%），就是细节还能再改进。'
      ]));
    }
  },
  /* 换乘站 */
  transfer: {
    weight: function (c) {
      if (!c.xfers.length) return 0;
      let w = 0.9;
      for (const x of c.xfers) if (x.ratio >= 0.75) w = Math.max(w, 1.7);
      return w;
    },
    build: function (c) {
      if (!c.xfers.length) return null;
      const crowded = c.xfers.filter(function (x) { return x.ratio >= 0.75; });
      const x = cfPick(crowded.length ? crowded : c.xfers);
      const l1 = x.lines[0].no, l2 = x.lines[1].no;
      const nm = '「' + stationShipName(x.st) + '」';
      if (x.ratio >= 0.75) {
        return cfMk('bad', '在' + nm + '从 ' + l1 + ' 号线换 ' + l2 + ' 号线的人太多了，挤成一团，希望能加密车次。', { lineNo: l1, color: x.lines[0].line.color });
      }
      return cfMk('good', cfPick([
        '在' + nm + '从 ' + l1 + ' 号线换 ' + l2 + ' 号线很方便，站内指示清楚，走几步就到。',
        nm + '能直接换乘 ' + l1 + ' 号线和 ' + l2 + ' 号线，不用出站再买票，这点设计得真不错。'
      ]), { lineNo: l1, color: x.lines[0].line.color });
    }
  },
  /* 火车站 / 机场接驳 */
  hub: {
    weight: function (c) {
      let w = 0;
      for (const h of c.hubs) w = Math.max(w, h.d <= 1 ? 1.2 : 1.8);
      return w;
    },
    build: function (c) {
      if (!c.hubs.length) return null;
      let hi = null, score = -1;
      for (const h of c.hubs) {
        const s = h.d <= 1 ? 1 + Math.random() * 0.4 : 2 + Math.random();
        if (s > score) { score = s; hi = h; }
      }
      if (!hi) return null;
      const ar = hi.area;
      const label = (ar.kind === 'rail' ? '火车站「' : '机场「') + ar.name + '」';
      if (hi.d <= 1) {
        return cfMk('good', cfPick([
          label + '出来走几步就是地铁口，换乘真方便，拖着行李也不费劲。',
          '从' + label + '出站就能换地铁，外地朋友来了都夸咱们交通方便。'
        ]));
      }
      if (hi.d >= 2 && hi.d < 90) {
        const pct = Math.round(Math.max(CFG.hubFlowFloor, 1 / (1 + CFG.hubFlowDecay * (hi.d - 1))) * 100);
        return cfMk('bad', '从' + label + '出来最近的地铁站还要走 ' + hi.d + ' 格，接驳客流只剩 ' + pct + '%，拖行李真是太折腾了。');
      }
      return cfMk('bad', cfPick([
        label + '附近还没有地铁接驳，下了火车只能打车进城，太费钱了。',
        '去' + label + '只能打车，什么时候能有地铁站接过去啊？'
      ]));
    }
  },
  /* 吐槽：同一条线上两站离得太近 */
  closeStations: {
    weight: function (c) {
      let w = 0;
      for (const s of c.closeSegs) w = Math.max(w, s.d <= 1.5 ? 2.0 : s.d <= 2.05 ? 1.3 : 0.9);
      return w;
    },
    build: function (c) {
      if (!c.closeSegs.length) return null;
      let seg = null, bestD = 99;
      for (const s of c.closeSegs) {
        const sc = (s.d <= 1.5 ? 0 : 2) + Math.random() * 1.4;
        if (sc > bestD) continue;
        bestD = sc; seg = s;
      }
      if (!seg) return null;
      const na = '「' + stationShipName(seg.a) + '」', nb = '「' + stationShipName(seg.b) + '」';
      let text;
      if (seg.d <= 1.5) {
        text = cfPick([
          seg.no + ' 号线' + na + '和' + nb + '就隔一条马路，车刚起步就报站，广播还没念完就到下一站了，真有必要修这么密吗？',
          na + '到' + nb + '才几百米，刚上车就得准备下车，' + seg.no + ' 号线这两站是拿来凑数的吧？',
          '坐 ' + seg.no + ' 号线从' + na + '到' + nb + '，屁股还没坐热就到站了，这站距也太近了，走两步都比坐车快。'
        ]);
      } else {
        text = cfPick([
          seg.no + ' 号线' + na + '和' + nb + '离得也太近了，车刚加速又得减速，一路晃晃悠悠的，不如把两站合并算了。',
          na + '和' + nb + '两站相距没多远，' + seg.no + ' 号线在中间停一下又起步，坐得人直犯困，规划的时候不能拉开点距离吗？'
        ]);
      }
      return cfMk('bad', text, { lineNo: seg.no, color: seg.line.color });
    }
  },
  /* 槽点：线路绕一大圈 / 两站之间拐大弯 */
  detour: {
    weight: function (c) {
      let w = 0;
      for (const d of c.detours) w = Math.max(w, d.ratio >= 2.8 ? 2.1 : 1.6);
      return w;
    },
    build: function (c) {
      if (!c.detours.length) return null;
      let d = null, score = -1;
      for (const x of c.detours) {
        const sc = x.ratio + Math.random();
        if (sc > score) { score = sc; d = x; }
      }
      if (!d) return null;
      const l = d.line, no = d.no;
      const ids = l.stations, n = ids.length;
      const a = n ? stationById(ids[0]) : null, b = n ? stationById(ids[n - 1]) : null;
      const na = a ? '「' + stationShipName(a) + '」' : '起点站', nb = b ? '「' + stationShipName(b) + '」' : '终点站';
      let text;
      if (d.type === 'ring' && a && b) {
        const stC = Math.max(1, Math.round(d.straight)), acC = Math.max(stC + 1, Math.round(d.actual)), exC = Math.max(1, Math.round(d.actual - d.straight));
        text = cfPick([
          no + ' 号线从' + na + '到' + nb + '直线才 ' + stC + ' 格，线路硬是绕了 ' + acC + ' 格，多拐了 ' + exC + ' 格路，司机是不是不认识近道？',
          '坐 ' + no + ' 号线从' + na + '到' + nb + '，明明直线过去没多远，非要绕一大圈多走 ' + exC + ' 格，赶时间的人真是要急死。',
          no + ' 号线这走向实在看不懂，' + na + '到' + nb + '绕了这么大一个圈，每天上下班白白多坐好几分钟，修直一点不行吗？'
        ]);
      } else {
        const exC = Math.max(1, Math.round(d.extra));
        text = cfPick([
          no + ' 号线拐弯也太多了，两站之间非要绕来绕去，坐一趟比直线多绕 ' + exC + ' 格，绕得人都晕车了。',
          '坐 ' + no + ' 号线总觉得车在画龙，明明能走直线的地方偏要拐个大弯，多绕 ' + exC + ' 格，这线路是照着迷宫修的吗？',
          no + ' 号线这弯绕得真让人无语，两站之间拐来拐去多走 ' + exC + ' 格，车开得慢不说，坐着还晃得慌。'
        ]);
      }
      return cfMk('bad', text, { lineNo: no, color: l.color });
    }
  },
  /* 吐槽：两站隔街相望却不是同一个换乘站 */
  nearStations: {
    weight: function (c) { return c.nearPairs.length ? 1.6 : 0; },
    build: function (c) {
      if (!c.nearPairs.length) return null;
      const p = cfPick(c.nearPairs);
      const na = '「' + stationShipName(p.a) + '」', nb = '「' + stationShipName(p.b) + '」';
      const la = cfLineOfStation(p.a);
      const extra = la ? { lineNo: la.no, color: la.line.color } : null;
      return cfMk('bad', cfPick([
        na + '站和' + nb + '站就隔一条街，却是两个独立的站，出站再进站还得重新买票，换乘走断腿。',
        na + '和' + nb + '挨得这么近，怎么不干脆并成一个换乘站？隔着一条马路还要出站绕一大圈，下雨天太遭罪了。',
        '从' + na + '换到' + nb + '，两站明明门对门，却要出站再进站，拖着行李走那段路真是服了，希望能合并成换乘站。'
      ]), extra);
    }
  },
  /* 施工中的工程 */
  construction: {
    weight: function () {
      for (const l of S.lines) if (l.build || l.pending || l.upTrack || l.upCar || l.upNoise) return 1.5;
      for (const st of S.stations) if (st.state === 'building' || st.expand) return 1.4;
      return 0;
    },
    build: function () {
      const acts = [];
      for (const st of S.stations) {
        if (st.state === 'building' && st.buildTotal) acts.push({ k: 'stBuild', st: st, pct: Math.max(0, Math.round((1 - (st.buildLeft || 0) / st.buildTotal) * 100)) });
        if (st.expand) acts.push({ k: 'stExp', st: st, pct: pctOf(st.expand) });
      }
      for (let i = 0; i < S.lines.length; i++) {
        const l = S.lines[i], no = i + 1;
        if (l.build) acts.push({ k: 'lineBuild', no: no, pct: pctOf(l.build) });
        if (l.pending) acts.push({ k: 'linePending', no: no, pct: pctOf(l.pending) });
        if (l.upTrack) acts.push({ k: 'upTrack', no: no, pct: pctOf(l.upTrack) });
        if (l.upCar) acts.push({ k: 'upCar', no: no, pct: pctOf(l.upCar) });
        if (l.upNoise) acts.push({ k: 'upNoise', no: no, pct: pctOf(l.upNoise) });
      }
      if (!acts.length) return null;
      const a = cfPick(acts);
      if (a.k === 'stBuild') return cfMk('info', '看到「' + stationShipName(a.st) + '」站已经在围挡施工了（' + a.pct + '%），期待早点开通！');
      if (a.k === 'stExp') return cfMk('info', '「' + stationShipName(a.st) + '」站正在扩建站台（' + a.pct + '%），希望建好后别那么挤了。');
      const no = a.no;
      if (a.k === 'lineBuild') return cfMk('info', no + ' 号线正在铺轨施工（' + a.pct + '%），沿线的我们天天盼着通车。', { lineNo: no });
      if (a.k === 'linePending') return cfMk('info', no + ' 号线在改线施工（' + a.pct + '%），希望新线型能绕开学校和医院。', { lineNo: no });
      if (a.k === 'upTrack') return cfMk('info', no + ' 号线股道扩建到 ' + a.pct + '% 了，完工后能多停列车，早高峰有救了吧。', { lineNo: no });
      if (a.k === 'upCar') return cfMk('info', no + ' 号线在升级车厢（' + a.pct + '%），听说单列能多装不少人，期待。', { lineNo: no });
      return cfMk('info', no + ' 号线在加装声屏障（' + a.pct + '%），沿线的孩子终于能安静上课了。', { lineNo: no });
    }
  },
  /* 网络规模与成网感受 */
  network: {
    weight: function (c) {
      if (!S.stations.length) return 3.2;
      if (!c.live.length) return 2.7;
      if (c.live.length === 1) return 1.0;
      return 0.75;
    },
    build: function (c) {
      if (!S.stations.length) {
        return cfMk(cfPick(['neutral', 'info']), cfPick([
          '咱们市什么时候能通地铁啊？每天挤公交太费劲了。',
          '听说地铁规划图已经出来了，希望第一条线经过老城区。',
          '隔壁城市都有地铁了，咱们也快点建吧！',
          '盼着地铁从火车站通到市中心，以后出门就方便了。'
        ]));
      }
      if (!c.live.length) {
        const st = cfPick(S.stations);
        return cfMk(cfPick(['info', 'good']), cfPick([
          '看到「' + stationShipName(st) + '」站在施工了，盼着第一条地铁早点通车！',
          '家门口要通地铁了，虽然还在建，心里已经开始期待了。',
          '地图上的线路规划看得人眼馋，什么时候能真正坐上啊。'
        ]));
      }
      if (c.live.length === 1) {
        const no = c.live[0].no;
        return cfMk('info', cfPick([
          '现在只有 ' + no + ' 号线一条线，去哪儿都得先转公交，希望多开几条。',
          no + ' 号线沿线确实方便，就是线路太少，希望城市地铁尽快成网。',
          '要是能再多一条线换乘就好了，现在出门还是得绕。'
        ]), { lineNo: no, color: c.live[0].line.color });
      }
      return cfMk('good', cfPick([
        '这两年地铁线路多了不少，去哪儿都能坐地铁，城市一下子变小了。',
        '新线路把老城和新区连起来了，上下班省了不少时间。',
        '几条线连成网之后方便多了，周末出门也愿意坐地铁。'
      ]));
    }
  },
  /* 时段氛围 */
  daypart: {
    weight: function (c) { return c.live.length ? 0.6 : 0; },
    build: function (c) {
      if (!c.live.length) return null;
      const h = cfHour();
      if (h >= 5 && h < 7) return cfMk('good', '清晨第一班地铁已经开跑了，司机和站务师傅辛苦了。');
      if (h >= 7 && h < 9.5) return cfMk('neutral', '早高峰又开始了，希望大家都顺利挤上车，别迟到。');
      if (h >= 9.5 && h < 16) {
        const avgLoad = c.topLine ? c.topLine.load : 0;
        if (avgLoad < 0.5) return cfMk('good', '这个点地铁里空多了，有座还能眯一会儿，错峰出门真舒服。');
        return cfMk('neutral', '平峰时段车上人也不少，看来大家出门都错峰了。');
      }
      if (h >= 16 && h < 17) return cfMk('neutral', '快到下班时间了，一会儿地铁又要热闹起来。');
      if (h >= 17 && h < 19.5) return cfMk('neutral', '晚高峰到了，站台上全是赶着回家的人。');
      if (h >= 19.5 && h < 23) return cfMk('good', '晚上地铁里灯光暖暖的，下班路上刷刷手机挺放松。');
      return cfMk('info', '这么晚还有地铁坐，对加班的人来说真是救命，希望末班车别太早。');
    }
  },
  /* 日常轻声闲聊 */
  chat: {
    weight: function (c) { return c.live.length ? 0.45 : 0.35; },
    build: function () {
      const arr = [
        ['neutral', '希望高峰时段大家先下后上，上下车能快不少。'],
        ['good', '地铁里干净整洁，工作人员也很热心，看着就舒心。'],
        ['neutral', '站台要是能多放几把椅子就好了，老人等车有点累。'],
        ['info', '第一次来这座城市，地铁站指示牌挺清楚的，没走冤枉路。'],
        ['neutral', '希望末班车再晚一点，晚自习下课不用一路小跑。'],
        ['info', '刷码进站很顺畅，就是希望换乘通道再宽一点。'],
        ['good', '现在出门基本都坐地铁，不用再担心堵车了。']
      ];
      const p = cfPick(arr);
      return cfMk(p[0], p[1]);
    }
  }
};

function cfBuild(kind, ctx) {
  const def = CF_KINDS[kind];
  if (!def) return null;
  if (!ctx) ctx = cfCtx();
  const m = def.build(ctx);
  if (!m) return null;
  if (!m.tone) m.tone = 'neutral';
  m.kind = kind;
  return m;
}
function cfTextRepeated(text) {
  const n = Math.min(10, CF_FEED.items.length);
  for (let i = 0; i < n; i++) if (CF_FEED.items[i].text === text) return true;
  return false;
}
function cfChooseKind(ctx) {
  let arr = [];
  for (const k in CF_KINDS) {
    if (k === CF_FEED.lastKind) continue;
    const w = CF_KINDS[k].weight(ctx);
    if (w > 0) arr.push({ k: k, w: w });
  }
  if (!arr.length) {
    for (const k in CF_KINDS) {
      const w = CF_KINDS[k].weight(ctx);
      if (w > 0) arr.push({ k: k, w: w });
    }
  }
  const pick = cfPickW(arr, function (x) { return x.w; });
  return pick ? pick.k : 'chat';
}
function cfPush(msg) {
  if (!msg || !msg.text) return null;
  const item = {
    id: ++CF_FEED.seq, kind: msg.kind || 'chat', tone: msg.tone || 'neutral',
    icon: msg.icon || '🧑', user: msg.user || '市民', text: msg.text,
    lineNo: msg.lineNo || 0, color: msg.color || '',
    day: S.day, time: Math.floor((((S.time % 1440) + 1440) % 1440))
  };
  CF_FEED.items.unshift(item);
  if (CF_FEED.items.length > CF_FEED_KEEP) CF_FEED.items.length = CF_FEED_KEEP;
  CF_FEED.lastKind = item.kind;
  CF_FEED.clock = 0;
  renderCitizenFeed();
  return item;
}
function renderCitizenFeed() {
  const list = document.getElementById('cfList');
  const box = document.getElementById('citizenFeed');
  if (box) box.classList.toggle('collapsed', !!CF_FEED.collapsed);
  const timeEl = document.getElementById('cfTime');
  if (timeEl) timeEl.textContent = cfDayTimeTxt();
  const tg = document.getElementById('cfToggle');
  if (tg) {
    tg.textContent = CF_FEED.collapsed ? '展开' : '收起';
    tg.title = CF_FEED.collapsed ? '展开留言窗口' : '收起留言窗口';
  }
  if (!list) return;
  let html = '';
  const n = Math.min(CF_FEED_SHOW, CF_FEED.items.length);
  for (let i = 0; i < n; i++) {
    const it = CF_FEED.items[i];
    const hh = Math.floor(it.time / 60), mm = it.time % 60;
    const tone = it.tone === 'good' || it.tone === 'bad' || it.tone === 'info' ? it.tone : 'neutral';
    let tag = '';
    if (it.lineNo) {
      const col = it.color || '#7d8ea6';
      tag = '<span class="cf-line-tag" style="border-color:' + hexA(col, 0.55) + '"><i style="background:' + col + '"></i>' + it.lineNo + ' 号线</span>';
    }
    html += '<div class="cf-item ' + tone + (i === 0 ? ' cf-new' : '') + '">' +
      '<div class="cf-meta"><span>' + it.icon + '</span><span class="cf-user">' + escHtml(it.user) + '</span>' +
      tag + '<span class="cf-item-time">' + pad2(hh) + ':' + pad2(mm) + '</span></div>' +
      '<div class="cf-text">' + escHtml(it.text) + '</div></div>';
  }
  if (!html) html = '<div class="cf-empty">暂时还没有留言</div>';
  list.innerHTML = html;
}
function pushAutoCitizenMessage(forceKind) {
  let ctx = cfCtx();
  let kind = forceKind || cfChooseKind(ctx);
  let m = cfBuild(kind, ctx);
  let tries = 0;
  while ((!m || cfTextRepeated(m.text)) && tries < 5) {
    tries++;
    ctx = cfCtx();
    kind = forceKind || cfChooseKind(ctx);
    m = cfBuild(kind, ctx);
  }
  if (!m) m = { kind: 'chat', tone: 'neutral', icon: '🧑', user: '市民', text: '希望地铁越修越方便，大家出行都顺顺利利。' };
  return cfPush(m);
}
function toggleCitizenFeed() {
  CF_FEED.collapsed = !CF_FEED.collapsed;
  renderCitizenFeed();
}

/* 事件快照：线路通车 / 车站启用 / 机场开放 / 票价调整时即时留言 */
function cfSnapNow() {
  const liveIds = {}, openIds = {};
  let liveN = 0, openN = 0;
  for (const l of S.lines) if (lineLive(l)) { liveIds[l.id] = true; liveN++; }
  for (const st of S.stations) if (st.state === 'open') { openIds[st.id] = true; openN++; }
  return { liveIds: liveIds, openIds: openIds, liveN: liveN, openN: openN, fare: S.fareLevel, airport: !!S.airportOpen };
}
function cfCheckEvents() {
  const now = cfSnapNow();
  const prev = CF_FEED.snap;
  CF_FEED.snap = now;
  if (!prev) return;
  if (!prev.airport && now.airport) {
    const ar = airportAreaRef();
    cfPush({ kind: 'event', tone: 'good', icon: '✈️', user: '出差旅客',
      text: '好消息！' + (ar ? ar.name : '机场') + '今天开放了，地铁要是能接过去就太方便了！' });
  }
  for (let i = 0; i < S.lines.length; i++) {
    const l = S.lines[i];
    if (now.liveIds[l.id] && !prev.liveIds[l.id]) {
      cfPush({ kind: 'event', tone: 'good', icon: '🎉', user: '附近居民',
        text: (i + 1) + ' 号线今天正式通车了！沿线居民终于能坐上地铁，出门方便多了。',
        lineNo: i + 1, color: l.color });
    }
  }
  if (now.openN > prev.openN && now.liveN === prev.liveN) {
    for (const st of S.stations) {
      if (now.openIds[st.id] && !prev.openIds[st.id]) {
        cfPush({ kind: 'event', tone: 'good', icon: '🎊', user: '附近居民',
          text: '「' + stationShipName(st) + '」地铁站今天启用啦，周边居民出门就能坐车了。' });
        break;
      }
    }
  }
  if (now.fare !== prev.fare) {
    const f = fareInfo();
    if (now.fare > prev.fare) {
      cfPush({ kind: 'event', tone: 'bad', icon: '😣', user: '上班族',
        text: '听说票价调到「' + f.name + '」档了，每天通勤成本又高了一截，希望服务能跟上。' });
    } else {
      cfPush({ kind: 'event', tone: 'good', icon: '😊', user: '通勤族',
        text: '票价调成「' + f.name + '」了，坐地铁更划算了，身边坐地铁的人明显多了。' });
    }
  }
}
let cfStatCache = -1;
function citizenFeedTick(dt) {
  dt = dt || 0;
  if (!CF_FEED.snap) CF_FEED.snap = cfSnapNow();
  CF_FEED.eventClock += dt;
  if (CF_FEED.eventClock >= 0.6) { CF_FEED.eventClock = 0; cfCheckEvents(); }
  if (S.speed > 0) {
    const mul = S.speed >= 4 ? 1.5 : (S.speed >= 2 ? 1.2 : 1);
    CF_FEED.clock += dt * mul;
    if (CF_FEED.clock >= CF_FEED_BASE) { CF_FEED.clock = 0; pushAutoCitizenMessage(); }
  }
}
function initCitizenFeed() {
  CF_FEED.items = [];
  CF_FEED.clock = 0;
  CF_FEED.eventClock = 0;
  CF_FEED.lastKind = '';
  CF_FEED.snap = cfSnapNow();
  for (let i = 0; i < 3; i++) pushAutoCitizenMessage();
  renderCitizenFeed();
}

/* ============================================================
   主循环
============================================================ */
let last = performance.now();
let listTick = 0;
function loop(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (S.speed > 0) {
    for (let i = 0; i < S.speed && !S.gameOver; i++) update(raw);
  }
  citizenFeedTick(raw);

  updateViewAnim(now);
  render();

  uiTick += raw;
  if (uiTick > 0.08) { uiTick = 0; updateUI(); }
  // 有工程在建时每秒刷新一次线路列表（进度 % 与剩余时间）
  listTick += raw;
  if (listTick > 1) {
    listTick = 0;
    if (hasConstruction() && S.drawing === null) renderLineList();
    refreshInbox();
    refreshUpMenu();
    const _sxm = document.getElementById('statsModal');
    if (_sxm && !_sxm.hidden) refreshStatsUI();
  }

  requestAnimationFrame(loop);
}

/* ============================================================
   启动
============================================================ */
pickGrid();
resize(true);
initModelUI();
initWorld((Math.random() * 1e9) >>> 0);
setLayer('map');
requestAnimationFrame(loop);

setTimeout(() => {
  document.getElementById('hint').classList.add('dim');
}, 14000);

/* 暴露给调试 */
window.__metro = { S: S, CFG: CFG, TYPES: TYPES, GRID: GRID, planRoute: planRoute, daylightInfo: daylightInfo, drawDayNight: drawDayNight, setView: setView, relayout: relayout, cellModel: cellModel, coverMap: function () { return coverMap; }, influenceMap: function () { return influenceMap; }, bankOfCell: function () { return bankOfCell; }, stationBank: stationBank, coverageRadius: coverageRadius, influenceRadius: influenceRadius, rebuildCoverage: rebuildCoverage, spawnFactorAt: spawnFactorAt, updateSpawning: updateSpawning, cellGen: cellGen, cellAttr: cellAttr, flowShare: flowShare, flowTotal: flowTotal, FLOW_VIS: FLOW_VIS, clusters: function () { return S.clusters; }, totalAgents: totalAgents, bumpNetwork: bumpNetwork, setLayer: setLayer, flowWidth: flowWidth, initWorld: initWorld, segCostDetail: segCostDetail, cityCostIndex: cityCostIndex, cellLandValue: cellLandValue, stationCostAt: stationCostAt, operatingCostPerDay: operatingCostPerDay, updateSatisfaction: updateSatisfaction, growCityTick: growCityTick, cityGrowthBudget: cityGrowthBudget, spawnPassenger: spawnPassenger, initCityDev: initCityDev, rebuildDynamicClusters: rebuildDynamicClusters, satMap: function () { return satMap; }, satInfo: function () { return satInfo; }, lineEdgePts: lineEdgePts, lineEdgeOffsetPts: lineEdgeOffsetPts, lineEdgeLane: lineEdgeLane, lineEdgeLaneAt: lineEdgeLaneAt, offsetPolyline: offsetPolyline, lineLanes: lineLanes, edgePointAt: edgePointAt, edgeLen: edgeLen, edgeCostDetail: edgeCostDetail, lineLength: lineLength, lineEdgeInfo: trainEdgeInfo, proj25: proj25, unproj25: unproj25, P25: P25, view: view, viewAnim: function () { return viewAnim; }, viewFade: function () { return viewFade; },
  octiBends: octiBends, octiPath: octiPath, polyBuildMinutes: polyBuildMinutes, fmtDur: fmtDur, lineLive: lineLive, updateConstruction: updateConstruction, startRedrawSegment: startRedrawSegment, finishRedraw: finishRedraw, applyLinePending: applyLinePending, removeLineSegment: removeLineSegment, deleteLine: deleteLine, nextLineColor: nextLineColor, setLineTrainCount: setLineTrainCount, replanWaitingAfterNetworkChange: replanWaitingAfterNetworkChange, beginOrExtendLine: beginOrExtendLine, finishLine: finishLine, addStation: addStation, pickStationName: pickStationName, nearestDistrictType: nearestDistrictType, stationShipName: stationShipName, stationRingClear: stationRingClear, stationPreviewInfo: stationPreviewInfo, setTool: setTool, STATION_NAMES: STATION_NAMES, STATION_NAME_PRI: STATION_NAME_PRI, hitLineEdge: hitLineEdge, confirmWaypoint: confirmWaypoint, snapCellCenter: snapCellCenter, drawAnchor: drawAnchor, segPointsOf: segPointsOf, undoLastPoint: undoLastPoint, cancelDrawing: cancelDrawing,
  FARE_LEVELS: FARE_LEVELS, GOALS: GOALS, fareInfo: fareInfo, cycleFare: cycleFare, updateGoals: updateGoals, updateUI: updateUI, arriveAtStation: arriveAtStation, onArrive: onArrive, acquirePassenger: acquirePassenger,
  stationCap: stationCap, stationQueueLimit: stationQueueLimit, stationTransferWait: stationTransferWait, stationExpandCost: stationExpandCost, expandStation: expandStation, buyTrain: buyTrain, upgradeTrack: upgradeTrack, upgradeNoise: upgradeNoise,
  lineBaseTrains: lineBaseTrains, lineTrainLimit: lineTrainLimit, lineTrainCap: lineTrainCap, lineDesiredTrains: lineDesiredTrains, lineNoiseMul: lineNoiseMul,
  lineNoiseCost: lineNoiseCost, lineNoiseMin: lineNoiseMin, lineTrackCost: lineTrackCost, lineTrackMin: lineTrackMin, lineCarCount: lineCarCount, lineCarCost: lineCarCost, lineCarMin: lineCarMin, upgradeCar: upgradeCar, lineNextUpgradeFocus: lineNextUpgradeFocus, trainBuyCost: trainBuyCost, syncTrains: syncTrains,
  collectFeedback: collectFeedback, refreshInbox: refreshInbox, lineAtMaxUpgrade: lineAtMaxUpgrade, stationCrowdHopeless: stationCrowdHopeless, gotoFeedback: gotoFeedback, feedbackGoInfo: feedbackGoInfo, focusWorldPoint: focusWorldPoint, getFocusPulse: function () { return focusPulse; }, openUpMenu: openUpMenu, closeUpMenu: closeUpMenu, refreshUpMenu: refreshUpMenu, lineNoiseReport: lineNoiseReport, noiseAffectedCells: noiseAffectedCells, trackCellsOfLine: trackCellsOfLine, hasConstruction: hasConstruction,
  MODEL_LIB: MODEL_LIB, MODEL_ASSIGN: function () { return MODEL_ASSIGN; }, MODEL_SPRITES: MODEL_SPRITES, slotModel: slotModel, importFiles: importFiles, deleteModel: deleteModel, refreshModelUI: refreshModelUI, sampleOBJText: sampleOBJText,
  generateCells: generateCells, airportAreaRef: airportAreaRef, airportUnlockInfo: airportUnlockInfo, airportCityNeed: airportCityNeed, unlockAirport: unlockAirport, checkAirportOpen: checkAirportOpen, hubDistance: hubDistance, hubFlowFactor: hubFlowFactor, hubConnectInfo: hubConnectInfo, areaBBox2D: areaBBox2D, cellCoverageTxt: cellCoverageTxt,
  STAT_HOURS: STAT_HOURS, GLOBAL_STAT: GLOBAL_STAT, statHourNow: statHourNow, statReset: statReset, statBump: statBump, statAddObj: statAddObj, statAddGlobal: statAddGlobal, statRoll: statRoll, statSeries: statSeries, statRangeText: statRangeText, refreshStatsUI: refreshStatsUI, openStats: openStats, closeStats: closeStats, newStatBuckets: newStatBuckets,
  CF_KINDS: CF_KINDS, citizenFeed: function () { return { items: CF_FEED.items.slice(), collapsed: CF_FEED.collapsed, clock: CF_FEED.clock, snap: CF_FEED.snap }; }, citizenFeedTick: citizenFeedTick, citizenMessage: function (kind) { return cfBuild(kind, cfCtx()); }, citizenKinds: function () { return Object.keys(CF_KINDS); }, citizenFeedReset: initCitizenFeed, citizenFeedPushAuto: pushAutoCitizenMessage, citizenFeedToggle: toggleCitizenFeed, citizenFeedRender: renderCitizenFeed,
  TRUST: TRUST, DEBT: DEBT, trustRate: trustRate, creditLimit: creditLimit, canAfford: canAfford, gameOver: gameOver };

})();
