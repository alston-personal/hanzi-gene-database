/**
 * 漢字基因庫 · 前端互動邏輯
 * main.js - Vis-network 圖形、API 交互、側邊欄控制
 */

// ── API Base URL（自動判斷是否在子路徑下） ───────────────────
const BASE_PATH = (() => {
  const p = window.location.pathname;
  // 如果是在 /hanzi 子路徑下，API 掛在 /hanzi/api
  if (p.startsWith('/hanzi')) return '/hanzi/api';
  return '/api';
})();

// ── 關係類型顏色映射 ─────────────────────────────────────────
const EDGE_COLORS = {
  '血緣': { color: '#e8765a', highlight: '#ff9a7a', hover: '#ff9a7a' },
  '文字': { color: '#7ec8e3', highlight: '#a0daf0', hover: '#a0daf0' },
  '社交': { color: '#9b8bdb', highlight: '#b5a8e8', hover: '#b5a8e8' },
  '群組': { color: '#d4a843', highlight: '#f1d48a', hover: '#f1d48a' },
};

// ── Vis-Network 全域實例 ─────────────────────────────────────
let network = null;
let nodesDataset = null;
let edgesDataset = null;
let currentGraph = { nodes: [], edges: [] };

// ── DOM 元素 ─────────────────────────────────────────────────
const graphCanvas     = document.getElementById('graph-canvas');
const emptyState      = document.getElementById('graph-empty-state');
const loadingOverlay  = document.getElementById('loading-overlay');
const loadingGlyph    = document.getElementById('loading-glyph-text');
const hanziInput      = document.getElementById('hanzi-input');
const analyzeBtn      = document.getElementById('analyze-btn');
const btnText         = document.getElementById('btn-text');
const btnSpinner      = document.getElementById('btn-spinner');
const inputError      = document.getElementById('input-error');
const nodeCountEl     = document.getElementById('node-count');
const nodeSearch      = document.getElementById('node-search');
const nodeSearchBtn   = document.getElementById('node-search-btn');
const graphModeBtn    = document.getElementById('graph-mode-btn');
const timelineToggle  = document.getElementById('timeline-toggle');
const resetViewBtn    = document.getElementById('reset-view-btn');
const modeHint        = document.getElementById('mode-hint');
const detailPanel     = document.getElementById('detail-panel');
const detailLoading   = document.getElementById('detail-loading');
const detailContent   = document.getElementById('detail-content');
const detailPlaceholder = document.getElementById('detail-placeholder');
const detailSurnamePanel = document.getElementById('detail-surname-panel');
const detailSurnameContent = document.getElementById('detail-surname-content');
const detailGroupPanel = document.getElementById('detail-group-panel');
const detailGroupContent = document.getElementById('detail-group-content');
const sidebar         = document.getElementById('sidebar');
const sidebarResizeHandle = document.getElementById('sidebar-resize-handle');
const graphWrapper    = document.querySelector('.graph-wrapper');

const SIDEBAR_WIDTH_KEY = 'hanzi-gene-sidebar-width';
const SIDEBAR_MIN_WIDTH = 300;
const SIDEBAR_MAX_WIDTH = 560;
let timelineMode = false;
let orbitRotation = { yaw: 0.75, pitch: -0.25 };
let orbitVelocity = { yaw: 0.001, pitch: 0 };
let orbitZoom = 1;
let orbitBasePositions = new Map();
let orbitRenderFrame = null;
let orbitDrag = null;
let orbitSpinFrame = null;
let orbitLastSpinTick = 0;
let lastGraphData = { nodes: [], edges: [] };
let graphFocus = { nodeId: null };
let nodeClickTimer = null;
let pendingNodeClickId = null;
let currentDetailNode = null;

const COMMON_SURNAMES = new Map([
  ['王', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第8位',
    origin_summary: '主流多與周王族、姬姓分支或封國後裔相關，後世衍生支系極多。',
    gentry: '太原、琅琊',
    representative_people: ['王羲之', '王安石', '王陽明'],
    note: '王姓為中國最常見的大姓之一，在《百家姓》中列第8位。',
  }],
  ['李', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第4位',
    origin_summary: '常見說法與嬴姓、理官、李樹圖騰及唐皇室賜姓等脈絡相關。',
    gentry: '隴西、趙郡',
    representative_people: ['李白', '李世民', '李清照'],
    note: '李姓為大姓，在《百家姓》中列第4位，源流與分支極為豐富。',
  }],
  ['張', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第24位',
    origin_summary: '傳統多與黃帝後裔張揮、弓箭官職張弓，或以族稱、地望轉氏等說法有關。',
    gentry: '清河、馮翊',
    representative_people: ['張良', '張衡', '張騫'],
    note: '張姓在傳統《百家姓》中列第24位，是非常常見的大姓之一。',
  }],
  ['劉', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第252位',
    origin_summary: '常見說法與劉累後裔、帝室封邑與漢室宗族等相關。',
    gentry: '彭城、沛郡',
    representative_people: ['劉邦', '劉備', '劉禹錫'],
    note: '劉姓在《百家姓》中列第252位，後世分支繁多。',
  }],
  ['陳', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第10位',
    origin_summary: '主流源自舜帝後裔胡公滿受封陳國，以國為氏。',
    gentry: '潁川、汝南',
    representative_people: ['陳勝', '陳壽', '陳寅恪'],
    note: '陳姓為常見大姓，在《百家姓》中列第10位。',
  }],
  ['楊', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第16位',
    origin_summary: '主流與晉國楊氏、楊國封邑以及姬姓支系相關。',
    gentry: '弘農、天水',
    representative_people: ['楊堅', '楊貴妃', '楊萬里'],
    note: '楊姓在《百家姓》中列第16位，屬常見大姓。',
  }],
  ['趙', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第1位',
    origin_summary: '趙氏常與嬴姓趙國、趙武靈王後裔及宋代皇姓等脈絡相關。',
    gentry: '天水、涿郡',
    representative_people: ['趙匡胤', '趙雲', '趙孟頫'],
    note: '趙姓在《百家姓》中居首位，是極具代表性的姓氏之一。',
  }],
  ['吳', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第6位',
    origin_summary: '多與吳國王族、姬姓後裔及地名國號有關。',
    gentry: '延陵、濮陽',
    representative_people: ['吳承恩', '吳道子', '吳敬梓'],
    note: '吳姓在傳統《百家姓》中列第6位，是歷史很早、分布也很廣的姓氏。',
  }],
  ['周', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第5位',
    origin_summary: '主流源自周王室後裔、姬姓分支及封國轉氏。',
    gentry: '汝南、陳留',
    representative_people: ['周公旦', '周敦頤', '周瑜'],
    note: '周姓在《百家姓》中列第5位，源流和郡望系統非常完整。',
  }],
  ['文', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第355位',
    origin_summary: '常見源流與諡號文王後裔、以字為氏或受封號影響有關。',
    gentry: '雲陽、平陸',
    representative_people: ['文彥博', '文天祥', '文徵明'],
    note: '文姓可再延伸補充支系、郡望與歷代族譜資料，適合持續擴充。',
  }],
  ['許', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第20位',
    origin_summary: '多認為源自姜姓許國，以國為氏；亦有傳說源流與上古封邑相關。',
    gentry: '汝南、高陽',
    representative_people: ['許由', '許慎', '許世友'],
    note: '許姓在《百家姓》中列第20位，屬常見大姓之一。',
  }],
  ['車', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第229位',
    origin_summary: '常見說法與古車氏、車職或以官為氏相關，後世形成多支車姓。',
    gentry: '京兆、魯國',
    representative_people: ['車胤', '車千秋'],
    note: '車姓在《百家姓》中列第229位，屬少見但確有傳承的單姓。',
  }],
  ['嚴', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '常見單姓',
    origin_summary: '一支多認為源於春秋嚴國，以國為氏；另一支與漢代莊姓避漢明帝諱改嚴有關。',
    gentry: '天水、吳郡',
    representative_people: ['嚴光', '嚴武', '嚴復'],
    note: '嚴姓除古國來源外，也常見於避諱改姓系統，屬可再細分支系的姓氏。',
  }],
  ['顏', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第143位',
    origin_summary: '主流源自魯國顏回後裔，以祖先之字為氏；亦有其他支系來源。',
    gentry: '琅琊、東魯',
    representative_people: ['顏回', '顏真卿', '顏之推'],
    note: '顏姓列《百家姓》第143位，是儒家文化系譜中很重要的姓氏之一。',
  }],
  ['黃', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第96位',
    origin_summary: '主流源自嬴姓黃國，以國為氏；另有少數支系為改姓、避諱或族稱轉化。',
    gentry: '江夏、江陵',
    representative_people: ['黃歇', '黃忠', '黃庭堅'],
    note: '黃姓為大姓之一，在《百家姓》中居第96位，歷代郡望與分支眾多。',
  }],
  ['夏', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '常見單姓',
    origin_summary: '可從夏朝王族後裔、封國、氏族名等多條線索延伸補充。',
    gentry: '會稽、譙郡',
    representative_people: ['夏侯惇', '夏竦', '夏言'],
    note: '夏姓為常見單姓之一，後續可持續補入更細的支系與郡望資料。',
  }],
  ['林', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第147位',
    origin_summary: '多與比干後裔、封地轉氏及閩南林氏譜系相關。',
    gentry: '西河、濟南',
    representative_people: ['林則徐', '林逋', '林語堂'],
    note: '林姓在東南沿海與海外華人社群都很常見，支系豐富。',
  }],
  ['鄭', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第7位',
    origin_summary: '主流源自周代鄭國，以國為氏，亦有少數地方支系。',
    gentry: '滎陽、河南',
    representative_people: ['鄭成功', '鄭玄', '鄭板橋'],
    note: '鄭姓在《百家姓》中列第7位，是很典型的古國姓氏。',
  }],
  ['朱', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第17位',
    origin_summary: '多與曹姓朱國、諸侯封邑及後世賜姓脈絡有關。',
    gentry: '沛國、吳興',
    representative_people: ['朱熹', '朱元璋', '朱自清'],
    note: '朱姓在《百家姓》中列第17位，文史系譜很完整。',
  }],
  ['何', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第21位',
    origin_summary: '常見說法與韓姓避諱、封地轉氏及多支族源並行相關。',
    gentry: '廬江、東海',
    representative_people: ['何晏', '何如寵', '何香凝'],
    note: '何姓屬於常見大姓之一，來源分支與地方族譜都很多。',
  }],
  ['梁', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第128位',
    origin_summary: '多與梁國、姬姓支系及封地轉氏相關。',
    gentry: '安定、天水',
    representative_people: ['梁啟超', '梁山伯', '梁思成'],
    note: '梁姓歷代人物分布廣，學術、文學與建築領域都常見。',
  }],
  ['宋', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第125位',
    origin_summary: '主流源自宋國公族後裔，以國為氏。',
    gentry: '京兆、扶風',
    representative_people: ['宋應星', '宋慈', '宋美齡'],
    note: '宋姓可連到宋國與多支地方族譜，文化層次相當豐富。',
  }],
  ['謝', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第159位',
    origin_summary: '常見源流與謝國、謝邑及春秋以國為氏脈絡有關。',
    gentry: '陳留、會稽',
    representative_people: ['謝安', '謝靈運', '謝霆鋒'],
    note: '謝姓在文學、政治與藝術領域都有很多代表人物。',
  }],
  ['唐', {
    bai_jia_xing: '《百家姓》收錄',
    bai_jia_xing_order: '第64位',
    origin_summary: '主流與唐堯後裔、唐國封地及後世以國為氏相關。',
    gentry: '晉陽、北海',
    representative_people: ['唐寅', '唐玄宗', '唐伯虎'],
    note: '唐姓與古國、帝系與文人典故都很有關聯。',
  }],
]);

const GROUP_LIBRARY = [
  {
    id: '姓氏',
    aliases: ['姓', '百家姓'],
    group_type: '姓氏群組',
    summary: '收錄目前已知可作姓氏或已標記為姓氏的漢字，方便快速瀏覽百家姓相關節點。',
    members: Array.from(COMMON_SURNAMES.keys()),
    note: '未來若新增更多姓氏，可直接擴充這個群組，不必改動整體互動邏輯。',
  },
  {
    id: '十二地支',
    aliases: ['地支'],
    group_type: '傳統曆法群組',
    summary: '中國傳統紀時、紀月、紀年、紀方位的十二組系統。',
    members: ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'],
    note: '你可以點開這個群組後，直接看到底下 12 個地支成員。',
  },
  {
    id: '複姓',
    aliases: ['復姓'],
    group_type: '複姓群組',
    summary: '由兩字構成的常見複姓集合，方便查詢如司馬、諸葛、歐陽等字詞。',
    members: ['司馬', '司徒', '司空', '諸葛', '上官', '歐陽', '夏侯', '皇甫', '長孫', '慕容', '宇文', '令狐', '尉遲', '公孫'],
    note: '這是一個可擴充的複姓群組，未來可以持續補入更多複姓字詞。',
  },
  {
    id: '十二長生',
    aliases: ['長生'],
    group_type: '命理 / 系統群組',
    summary: '傳統命理與曆法中常用的十二階段系統，從長生到養，用來描述氣數循環。',
    members: ['長生', '沐浴', '冠帶', '臨官', '帝旺', '衰', '病', '死', '墓', '絕', '胎', '養'],
    note: '這個群組多為概念詞，未來若逐步補入對應節點，也會自動接到圖上。',
  },
];

function getGroupCandidates() {
  return GROUP_LIBRARY.slice();
}

function getActiveFocusNode() {
  if (!graphFocus.nodeId) return null;
  return currentGraph.nodes.find(n => n.id === graphFocus.nodeId) || null;
}

function getFocusGroupIds() {
  const focusNode = getActiveFocusNode();
  if (!focusNode) return [];
  if (focusNode.kind === 'group') return [focusNode.id];
  return getNodeGroups(focusNode).map(group => group.id);
}

function setGraphFocus(nodeId) {
  graphFocus.nodeId = nodeId || null;
}

function clearGraphFocus() {
  graphFocus.nodeId = null;
}

function toggleGroupFocus(groupId) {
  if (!groupId) return;
  if (graphFocus.nodeId === groupId) {
    clearGraphFocus();
    hideNodeDetail();
  } else {
    setGraphFocus(groupId);
    centerOrbitOnNode(groupId);
    showNodeDetail({
      id: groupId,
      label: groupId,
      kind: 'group',
      groupInfo: findGroupById(groupId) || {},
      details: { is_group: true, group_info: findGroupById(groupId) || {} },
    });
  }
  renderGraph(lastGraphData);
}

function centerOrbitOnNode(nodeId) {
  const base = orbitBasePositions.get(nodeId);
  if (!base) return;
  const yaw = Math.atan2(base.x, base.z);
  const horizontal = Math.sqrt((base.x * base.x) + (base.z * base.z));
  const pitch = Math.atan2(base.y, Math.max(1, horizontal));
  orbitRotation = { yaw, pitch: Math.max(-1.15, Math.min(1.15, pitch)) };
  orbitVelocity = { yaw: 0, pitch: 0 };
  orbitZoom = 1.02;
}

function resetOrbitView() {
  orbitRotation = { yaw: 0.75, pitch: -0.25 };
  orbitVelocity = { yaw: 0.001, pitch: 0 };
  orbitZoom = 1;
  clearGraphFocus();
  if (lastGraphData.nodes) {
    renderGraph(lastGraphData);
  }
}

function findGroupById(id) {
  const target = String(id || '').trim();
  if (!target) return null;
  return getGroupCandidates().find(group =>
    group.id === target || group.aliases?.includes(target)
  ) || null;
}

function getNodeGroups(node) {
  const id = String(node?.id || '').trim();
  if (!id) return [];

  const groups = [];
  const detailsGroups = normalizeGroupInfo(node?.details?.group_info);
  groups.push(...detailsGroups);

  for (const group of getGroupCandidates()) {
    if (group.members.includes(id) && !groups.some(item => item.id === group.id)) {
      groups.push(group);
    }
    if ((group.id === id || group.aliases?.includes(id)) && !groups.some(item => item.id === group.id)) {
      groups.unshift(group);
    }
  }

  return groups;
}

function normalizeGroupInfo(raw) {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map(item => {
      if (!item) return null;
      const members = Array.isArray(item.members)
        ? item.members.map(s => String(s || '').trim()).filter(Boolean)
        : splitRelationValues(item.members || item.member_list || '');
      return {
        id: String(item.group_name || item.name || item.id || '').trim(),
        aliases: Array.isArray(item.aliases) ? item.aliases : [],
        group_type: String(item.group_type || item.type || '群組').trim(),
        summary: String(item.summary || item.desc || item.description || '').trim(),
        members,
        note: String(item.note || '').trim(),
      };
    })
    .filter(item => item && item.id);
}

function setSidebarWidth(width) {
  if (window.innerWidth <= 768) {
    document.documentElement.style.setProperty('--sidebar-w', '100%');
    return window.innerWidth;
  }

  const clampedWidth = Math.max(
    SIDEBAR_MIN_WIDTH,
    Math.min(width, Math.min(SIDEBAR_MAX_WIDTH, window.innerWidth - 360))
  );
  document.documentElement.style.setProperty('--sidebar-w', `${clampedWidth}px`);
  return clampedWidth;
}

function initSidebarWidth() {
  if (window.innerWidth <= 768) {
    setSidebarWidth(window.innerWidth);
    return;
  }

  const savedWidth = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
  const fallbackWidth = 380;
  const initialWidth = Number.isFinite(savedWidth) && savedWidth > 0 ? savedWidth : fallbackWidth;
  setSidebarWidth(initialWidth);
}

function initSidebarResize() {
  if (!sidebarResizeHandle) return;

  let isDragging = false;
  let activePointerId = null;

  const onPointerMove = (event) => {
    if (!isDragging) return;
    const nextWidth = setSidebarWidth(event.clientX);
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(nextWidth));
  };

  const stopDragging = (event) => {
    if (!isDragging) return;
    if (event && activePointerId !== null && event.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    document.body.classList.remove('sidebar-resizing');
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', stopDragging);
    window.removeEventListener('pointercancel', stopDragging);
  };

  sidebarResizeHandle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    isDragging = true;
    activePointerId = event.pointerId;
    document.body.classList.add('sidebar-resizing');
    sidebarResizeHandle.setPointerCapture?.(event.pointerId);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
  });

  window.addEventListener('resize', () => {
    const currentWidth = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'));
    if (Number.isFinite(currentWidth) && currentWidth > 0) {
      setSidebarWidth(currentWidth);
    }
  });
}

// ── Vis-Network 初始化 ───────────────────────────────────────
function initNetwork() {
  nodesDataset = new vis.DataSet([]);
  edgesDataset = new vis.DataSet([]);

  const options = getNetworkOptions();

  network = new vis.Network(
    graphCanvas,
    { nodes: nodesDataset, edges: edgesDataset },
    options
  );

  // 節點點擊事件
  network.on('click', (params) => {
    if (params.nodes.length > 0) {
      const nodeId = params.nodes[0];
      const node = currentGraph.nodes.find(n => n.id === nodeId);
      if (node) {
        pendingNodeClickId = node.id;
        clearTimeout(nodeClickTimer);
        nodeClickTimer = setTimeout(() => {
          if (pendingNodeClickId !== node.id) return;
          graphFocus.nodeId = node.id;
          renderGraph(lastGraphData);
          showNodeDetail(node);
        }, 300);
      }
    } else {
      clearTimeout(nodeClickTimer);
      pendingNodeClickId = null;
      graphFocus.nodeId = null;
      renderGraph(lastGraphData);
      hideNodeDetail();
    }
  });

  // 雙擊：優先解析單字，群組/多字節點走搜尋與聚焦
  network.on('doubleClick', (params) => {
    clearTimeout(nodeClickTimer);
    pendingNodeClickId = null;

    if (params.nodes.length > 0) {
      const nodeId = params.nodes[0];
      const node = currentGraph.nodes.find(n => n.id === nodeId);
      if (!node) return;

      const query = String(node.label || node.id || '').trim();
      if (!query) return;

      if (query.length === 1 && /^[\u4E00-\u9FFF]$/.test(query)) {
        analyzeWord(query, { source: 'doubleClick' });
        return;
      }

      if (!node.details && /^[\u4E00-\u9FFF]$/.test(query)) {
        analyzeWord(query, { source: 'doubleClick' });
        return;
      }

      searchAndFocusNode(query);
    }
  });
}

function getNetworkOptions() {
  return {
    physics: {
      enabled: false,
    },
    nodes: {
      shape: 'dot',
      size: 32,
      font: {
        size: 20,
        face: '"Noto Serif TC", serif',
        color: '#e8e6df',
        strokeWidth: 4,
        strokeColor: 'rgba(7, 11, 18, 0.92)',
        bold: { size: 22, face: '"Noto Serif TC", serif' },
      },
      borderWidth: 2,
      borderWidthSelected: 3,
      color: {
        background: '#1c3a55',
        border: '#5bbfb5',
        highlight: { background: '#0d2a45', border: '#d4a843' },
        hover:      { background: '#162e48', border: '#7ec8e3' },
      },
      shadow: { enabled: true, color: 'rgba(91,191,181,0.35)', size: 12, x: 0, y: 0 },
    },
    edges: {
      width: 1.5,
      selectionWidth: 2.5,
      smooth: { type: 'curvedCW', roundness: 0.18 },
      shadow: false,
      font: {
        size: 10,
        color: '#4a5568',
        face: '"Inter", sans-serif',
        strokeWidth: 0,
        align: 'middle',
      },
      arrows: { to: { enabled: true, scaleFactor: 0.5, type: 'arrow' } },
    },
    interaction: {
      hover: true,
      tooltipDelay: 200,
      keyboard: { enabled: true },
      dragView: false,
      dragNodes: false,
      zoomView: false,
    },
    layout: { improvedLayout: true },
  };
}

function buildOrbitLayout(nodes) {
  const list = Array.isArray(nodes) ? nodes.slice() : [];
  const ordered = list.sort((a, b) => String(a.id).localeCompare(String(b.id), 'zh-Hant'));
  const total = Math.max(ordered.length, 1);
  const base = new Map();
  const radius = Math.max(155, Math.min(225, 98 + total * 0.72));

  ordered.forEach((node, index) => {
    const seedPhi = (hashString(`${node.id}|phi`) % 1000003) / 1000003;
    const seedTheta = (hashString(`${node.id}|theta`) % 1000003) / 1000003;
    const shellJitter = ((hashString(`${node.id}|shell`) % 1000) / 1000 - 0.5) * 0.12;
    const phi = Math.acos(1 - 2 * seedPhi);
    const theta = (Math.PI * 2 * seedTheta) + (index * 0.17);
    const x = Math.cos(theta) * Math.sin(phi);
    const y = Math.sin(theta) * Math.sin(phi);
    const z = Math.cos(phi);
    const radialBias = node.kind === 'group' ? 0.94 : (node.details ? 1 : 1.03);
    const shellRadius = radius * (radialBias + shellJitter);
    base.set(node.id, { x: x * shellRadius, y: y * shellRadius, z: z * shellRadius });
  });

  return base;
}

function compressGroupCluster(positions, nodes, focusGroupIds) {
  if (!positions || !nodes || !focusGroupIds?.size) return positions;

  const next = new Map(positions);
  const groupMap = new Map(getGroupCandidates().map(group => [group.id, group]));
  const nodeMap = new Map(nodes.map(node => [node.id, node]));

  focusGroupIds.forEach(groupId => {
    const group = groupMap.get(groupId);
    const groupPos = next.get(groupId);
    if (!group || !groupPos) return;

    const members = (group.members || []).filter(member => next.has(member) && nodeMap.has(member));
    const clusterRadius = Math.max(18, Math.min(42, 16 + members.length * 0.65));

    members.forEach((memberId, index) => {
      const memberPos = next.get(memberId);
      if (!memberPos) return;
      const angle = (Math.PI * 2 * index) / Math.max(members.length, 1);
      const height = ((index % 3) - 1) * 6;
      const wobble = 0.42 + ((index % 4) * 0.05);
      next.set(memberId, {
        x: groupPos.x + Math.cos(angle) * clusterRadius * wobble,
        y: groupPos.y + height,
        z: groupPos.z + Math.sin(angle) * clusterRadius * wobble,
      });
    });
  });

  return next;
}

function projectOrbitPoint(point) {
  const yaw = orbitRotation.yaw;
  const pitch = orbitRotation.pitch;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const zoomFactor = orbitZoom;

  const x1 = point.x * cy - point.z * sy;
  const z1 = point.x * sy + point.z * cy;
  const y1 = point.y * cx - z1 * sx;
  const z2 = point.y * sx + z1 * cx;
  const scaledZ = z2 * zoomFactor * 0.78;
  const cameraDistance = 780 / Math.pow(zoomFactor, 0.35);
  const perspective = cameraDistance / Math.max(240, cameraDistance - (scaledZ * 0.82));
  const depth = 0.5 + (scaledZ / Math.max(1, cameraDistance * 1.6));

  return {
    x: x1 * perspective * zoomFactor,
    y: y1 * perspective * zoomFactor,
    z: scaledZ,
    depth: Math.max(0.15, Math.min(depth, 1)),
  };
}

function updateOrbitRender() {
  if (!nodesDataset || !orbitBasePositions.size) return;
  const focusNode = getActiveFocusNode();
  const focusGroupIds = new Set(getFocusGroupIds());
  const focusNodeId = focusNode?.id || null;

  const updates = currentGraph.nodes.map(node => {
    const base = orbitBasePositions.get(node.id) || { x: 0, y: 0, z: 0 };
    const projected = projectOrbitPoint(base);
    const baseSize = node.kind === 'group' ? 36 : (node.details ? 32 : 22);
    const size = Math.max(14, Math.round(baseSize * (0.86 + projected.depth * 0.28) * Math.pow(orbitZoom, 0.06)));
    const alpha = Math.max(0.34, Math.min(0.98, 0.42 + projected.depth * 0.5));
    const accentAlpha = Math.max(0.3, Math.min(0.98, 0.32 + projected.depth * 0.56));
    const isFocus = focusNodeId && node.id === focusNodeId;
    const isFocusAdjacent = focusNodeId && currentGraph.edges.some(edge =>
      (edge.from === focusNodeId && edge.to === node.id) || (edge.to === focusNodeId && edge.from === node.id)
    );
    const isGroupMemberFocus = focusNodeId && focusGroupIds.size > 0 && node.kind !== 'group' && getNodeGroups(node).some(group => focusGroupIds.has(group.id));
    const dimFactor = (!focusNodeId || isFocus || isFocusAdjacent || isGroupMemberFocus) ? 1 : 0.18;
    return {
      id: node.id,
      x: projected.x,
      y: projected.y,
      fixed: { x: true, y: true },
      physics: false,
      size: Math.max(10, Math.round(size * (focusNodeId && !isFocus && !isFocusAdjacent && !isGroupMemberFocus ? 0.82 : 1))),
      color: node.kind === 'group'
        ? {
            background: `rgba(95, 74, 18, ${alpha * dimFactor})`,
            border: `rgba(255, 224, 138, ${accentAlpha * dimFactor})`,
            highlight: { background: `rgba(123, 93, 22, ${Math.min(1, (alpha + 0.08) * dimFactor)})`, border: '#fff1b8' },
            hover: { background: `rgba(111, 85, 20, ${Math.min(1, (alpha + 0.05) * dimFactor)})`, border: '#fff1b8' },
          }
        : node.details
        ? {
            background: `rgba(47, 95, 136, ${alpha * dimFactor})`,
            border: `rgba(147, 243, 229, ${accentAlpha * dimFactor})`,
            highlight: { background: `rgba(58, 109, 155, ${Math.min(1, (alpha + 0.08) * dimFactor)})`, border: '#fff1b8' },
            hover: { background: `rgba(52, 95, 136, ${Math.min(1, (alpha + 0.05) * dimFactor)})`, border: '#b2fff1' },
          }
        : {
            background: `rgba(52, 64, 92, ${alpha * 0.9 * dimFactor})`,
            border: `rgba(158, 182, 216, ${accentAlpha * 0.9 * dimFactor})`,
            highlight: { background: `rgba(65, 81, 115, ${Math.min(1, alpha * dimFactor)})`, border: '#fff1b8' },
            hover: { background: `rgba(59, 73, 104, ${Math.min(1, alpha * dimFactor)})`, border: '#b2d8ff' },
          },
      font: {
        color: node.kind === 'group'
          ? `rgba(255, 242, 189, ${Math.max(0.75, projected.depth * dimFactor)})`
          : node.details
            ? `rgba(248, 246, 239, ${Math.max(0.72, projected.depth * dimFactor)})`
            : `rgba(222, 232, 247, ${Math.max(0.68, projected.depth * dimFactor)})`,
        size: node.kind === 'group'
          ? Math.max(16, Math.round(22 * (0.92 + projected.depth * 0.10)))
          : node.details ? Math.max(15, Math.round(21 * (0.90 + projected.depth * 0.12))) : 13,
        strokeWidth: 4,
        strokeColor: 'rgba(7, 11, 18, 0.92)',
      },
      shadow: (node.kind === 'group' || node.details)
        ? { enabled: true, color: 'rgba(91,191,181,0.22)', size: 10, x: 0, y: 0 }
        : { enabled: false },
    };
  });

  nodesDataset.update(updates);
  network?.redraw?.();
}

function scheduleOrbitRender() {
  if (orbitRenderFrame) return;
  orbitRenderFrame = requestAnimationFrame(() => {
    orbitRenderFrame = null;
    updateOrbitRender();
  });
}

function initOrbitInteractions() {
  if (!graphWrapper) return;

  graphWrapper.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    document.body.classList.add('orbit-dragging');
    orbitDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      startYaw: orbitRotation.yaw,
      startPitch: orbitRotation.pitch,
    };
    orbitVelocity = { yaw: 0, pitch: 0 };
    graphWrapper.setPointerCapture?.(event.pointerId);
  });

  const onWheel = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    const delta = Math.sign(event.deltaY);
    const nextZoom = delta > 0 ? orbitZoom * 0.95 : orbitZoom * 1.05;
    orbitZoom = Math.max(0.8, Math.min(1.45, nextZoom));
    scheduleOrbitRender();
  };

  graphCanvas?.addEventListener('wheel', onWheel, { passive: false, capture: true });

  graphWrapper.addEventListener('pointermove', (event) => {
    if (!orbitDrag || orbitDrag.pointerId !== event.pointerId) return;
    const dx = event.clientX - orbitDrag.startX;
    const dy = event.clientY - orbitDrag.startY;
    const stepDx = event.clientX - orbitDrag.lastX;
    const stepDy = event.clientY - orbitDrag.lastY;
    orbitRotation.yaw = orbitDrag.startYaw - dx * 0.008;
    orbitRotation.pitch = Math.max(-1.15, Math.min(1.15, orbitDrag.startPitch - dy * 0.008));
    orbitVelocity = {
      yaw: Math.max(-0.035, Math.min(0.035, -stepDx * 0.0016)),
      pitch: Math.max(-0.02, Math.min(0.02, -stepDy * 0.0012)),
    };
    orbitDrag.lastX = event.clientX;
    orbitDrag.lastY = event.clientY;
    scheduleOrbitRender();
  });

  const stopDrag = (event) => {
    if (!orbitDrag || orbitDrag.pointerId !== event.pointerId) return;
    orbitDrag = null;
    document.body.classList.remove('orbit-dragging');
  };

  graphWrapper.addEventListener('pointerup', stopDrag);
  graphWrapper.addEventListener('pointercancel', stopDrag);
}

function startOrbitAutoSpin() {
  if (orbitSpinFrame) return;

  const tick = (timestamp) => {
    orbitSpinFrame = requestAnimationFrame(tick);
    if (!orbitBasePositions.size || orbitDrag) return;
    if (timestamp - orbitLastSpinTick < 16) return;
    orbitLastSpinTick = timestamp;
    orbitRotation.yaw += orbitVelocity.yaw || 0.00075;
    orbitRotation.pitch = Math.max(-1.15, Math.min(1.15, orbitRotation.pitch + (orbitVelocity.pitch || 0)));
    orbitVelocity.yaw *= 0.985;
    orbitVelocity.pitch *= 0.985;
    if (Math.abs(orbitVelocity.yaw) < 0.00005) orbitVelocity.yaw = 0;
    if (Math.abs(orbitVelocity.pitch) < 0.00003) orbitVelocity.pitch = 0;
    updateOrbitRender();
  };

  orbitSpinFrame = requestAnimationFrame(tick);
}

// ── 圖形資料渲染 ─────────────────────────────────────────────
function renderGraph(graphData) {
  try {
    lastGraphData = graphData || { nodes: [], edges: [] };
    const augmentedGraph = augmentGraphData(graphData);
    currentGraph = augmentedGraph;
    const resolvedCount = augmentedGraph.nodes.filter(n => n.details).length;
    nodeCountEl.textContent = resolvedCount;
    if (graphModeBtn) {
      graphModeBtn.classList.toggle('active', !timelineMode);
    }
    if (timelineToggle) {
      timelineToggle.classList.toggle('active', timelineMode);
    }
    if (modeHint) {
      modeHint.textContent = '目前：3D 球體模式（拖曳旋轉／滾輪縮放／重置視角）';
    }

    orbitBasePositions = buildOrbitLayout(augmentedGraph.nodes);
    const focusNode = getActiveFocusNode();
    const focusGroupIds = new Set(getFocusGroupIds());
    const focusNodeId = focusNode?.id || null;
    const orbitPositions = compressGroupCluster(orbitBasePositions, augmentedGraph.nodes, focusGroupIds);

    const visNodes = augmentedGraph.nodes.map(n => {
      const baseNode = buildVisNode(n);
      const projected = projectOrbitPoint(orbitPositions.get(n.id) || { x: 0, y: 0, z: 0 });
      const size = Math.max(14, Math.round((n.details ? 32 : 22) * (0.86 + projected.depth * 0.28)));
      const isFocus = focusNodeId && n.id === focusNodeId;
      const isFocusAdjacent = focusNodeId && augmentedGraph.edges.some(edge =>
        (edge.from === focusNodeId && edge.to === n.id) || (edge.to === focusNodeId && edge.from === n.id)
      );
      const isGroupMemberFocus = focusNodeId && focusGroupIds.size > 0 && n.kind !== 'group' && getNodeGroups(n).some(group => focusGroupIds.has(group.id));
      const nodeDim = (!focusNodeId || isFocus || isFocusAdjacent || isGroupMemberFocus) ? 1 : 0.16;
      return {
        ...baseNode,
        x: projected.x,
        y: projected.y,
        fixed: { x: true, y: true },
        physics: false,
        size: Math.max(10, Math.round(size * (focusNodeId && !isFocus && !isFocusAdjacent && !isGroupMemberFocus ? 0.82 : 1))),
        font: {
          color: n.kind === 'group'
            ? `rgba(255,242,189,${Math.max(0.75, projected.depth * nodeDim)})`
            : n.details
              ? `rgba(248,246,239,${Math.max(0.72, projected.depth * nodeDim)})`
              : `rgba(222,232,247,${Math.max(0.68, projected.depth * nodeDim)})`,
          size: n.kind === 'group'
            ? Math.max(16, Math.round(22 * (0.92 + projected.depth * 0.08)))
            : n.details ? Math.max(15, Math.round(21 * (0.90 + projected.depth * 0.10))) : 13,
          strokeWidth: 4,
          strokeColor: 'rgba(7, 11, 18, 0.92)',
        },
        hidden: Boolean(focusNodeId && !isFocus && !isFocusAdjacent && !isGroupMemberFocus && n.kind !== 'group'),
      };
    });
    const visEdges = augmentedGraph.edges.map((e, i) => {
      const isSocial = e.type === '社交' || e.label === '同義' || e.label === '反義';
      const isGroupEdge = e.type === '群組';
      const isRelated = !focusNodeId
        ? !isGroupEdge
        : (e.from === focusNodeId || e.to === focusNodeId || (isGroupEdge && focusGroupIds.has(e.from)));
      const edgeColor = isSocial ? EDGE_COLORS['社交'] : (EDGE_COLORS[e.type] || EDGE_COLORS['血緣']);
      const alpha = isRelated ? 0.88 : 0.10;
      const rgba = (hex, a) => hex.startsWith('#')
        ? `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`
        : hex;
      const edge = {
        id:     `edge-${i}`,
        from:   e.from,
        to:     e.to,
        label:  (focusNodeId && isRelated && !isGroupEdge) ? (e.label || e.type || '') : '',
        color:  {
          color: rgba(edgeColor.color, alpha),
          highlight: rgba(edgeColor.highlight, 1),
          hover: rgba(edgeColor.hover, 1),
        },
        dashes: isGroupEdge ? [4, 4] : (e.dashes || (e.type === '社交' ? [6, 3] : false)),
        width:  isRelated ? (isSocial ? 1.7 : 1.0) : 0.45,
      };
      if (focusNodeId && isRelated && isSocial) {
        edge.font = { size: 12, color: '#d8cdfa', strokeWidth: 0, align: 'middle' };
      }
      edge.hidden = Boolean(isGroupEdge && !focusNodeId);
      if (focusNodeId && !isRelated && !isGroupEdge) {
        edge.hidden = true;
      }
      return edge;
    });

    if (!network) initNetwork();

    if (graphData.nodes.length > 0) {
      emptyState.classList.add('hidden');
    } else {
      emptyState.classList.remove('hidden');
    }

    nodesDataset.clear();
    edgesDataset.clear();
    nodesDataset.add(visNodes);
    edgesDataset.add(visEdges);
    updateOrbitRender();
  } catch (err) {
    console.error('renderGraph failed:', err);
    emptyState.classList.remove('hidden');
  }
}

function buildVisNode(n) {
  if (n.kind === 'group') {
    const group = n.groupInfo || findGroupById(n.id) || {};
    const memberCount = (group.members || []).length;
    return {
      id: n.id,
      label: n.label || n.id,
      shape: 'circle',
      title: `<div style="padding:4px 8px;font-family:'Noto Sans TC',sans-serif">
           <strong style="font-size:18px;font-family:'Noto Serif TC',serif;color:#f1d48a">${n.label || n.id}</strong><br>
           <span style="font-size:11px;color:#8a97b0">${group.group_type || '群組'}</span><br>
           <span style="font-size:11px;color:#d4a843">${memberCount} 個成員</span>
         </div>`,
      color: {
        background: '#5f4a12',
        border: '#ffe08a',
        highlight: { background: '#7b5d16', border: '#fff1b8' },
        hover: { background: '#6f5514', border: '#fff1b8' },
      },
      font: { color: '#fff3c7', size: 22, align: 'center', vadjust: 0, strokeWidth: 4, strokeColor: 'rgba(7, 11, 18, 0.92)' },
      size: 38,
      shadow: { enabled: true, color: 'rgba(212,168,67,0.40)', size: 18, x: 0, y: 0 },
    };
  }

  return {
    id: n.id,
    label: n.id,
    shape: 'circle',
    title: n.details
      ? `<div style="padding:4px 8px;font-family:'Noto Sans TC',sans-serif">
           <strong style="font-size:18px;font-family:'Noto Serif TC',serif;color:#fff1b8">${n.id}</strong><br>
           <span style="font-size:11px;color:#cbd8ea">${n.details.sixia_type || ''}</span><br>
           <span style="font-size:11px;color:#8ff0e2">${n.details.first_record_year || n.details.earliest_period || ''}</span>
         </div>`
      : `<div style="padding:4px 8px;font-size:11px;color:#4a5568">雙擊解析「${n.id}」</div>`,
    color: n.details
      ? {
          background: '#2f5f88',
          border:     '#93f3e5',
          highlight:  { background: '#3a6d9b', border: '#fff1b8' },
          hover:      { background: '#345f88', border: '#b2fff1' },
        }
      : {
          background: '#34405c',
          border:     '#9eb6d8',
          highlight:  { background: '#415173', border: '#fff1b8' },
          hover:      { background: '#3b4968', border: '#b2d8ff' },
        },
    font: {
      color: n.details ? '#fbfbf8' : '#e1ecff',
      size: n.details ? 19 : 15,
      align: 'center',
      vadjust: 0,
      strokeWidth: 4,
      strokeColor: 'rgba(7, 11, 18, 0.92)',
    },
    size: n.details ? 36 : 25,
    shadow: n.details
      ? { enabled: true, color: 'rgba(91,191,181,0.42)', size: 16, x: 0, y: 0 }
      : { enabled: true, color: 'rgba(62, 78, 110, 0.28)', size: 10, x: 0, y: 0 },
  };
}

function computeTimelinePosition(node) {
  const chronology = estimateChronologyValue(node.details);
  const laneCount = 4;
  const lane = hashString(node.id) % laneCount;
  return {
    x: chronology * 0.45,
    y: (lane - 1.5) * 150,
    fixed: { x: true, y: true },
    physics: false,
  };
}

// ── 節點詳情展示 ─────────────────────────────────────────────
function showNodeDetail(node) {
  detailPlaceholder.classList.add('hidden');
  detailContent.classList.add('hidden');
  detailLoading.classList.remove('hidden');

  // 模擬短暫載入感（資料已在本地，假裝讀取）
  setTimeout(() => {
    detailLoading.classList.add('hidden');
    currentDetailNode = node;
    const editNodeBtn = document.getElementById('edit-node-btn');

    const isGroupNode = node?.kind === 'group' || node?.details?.is_group;
    if (isGroupNode) {
      if (editNodeBtn) editNodeBtn.classList.add('hidden');
      const group = node.groupInfo || node?.details?.group_info || findGroupById(node?.id) || {};
      const glyphEl = document.getElementById('detail-glyph');
      glyphEl.textContent = node.label || node.id || '群組';
      glyphEl.classList.add('group-glyph');
      document.getElementById('detail-pinyin').textContent   = group.group_type || '群組';
      document.getElementById('detail-sixia').textContent    = '群組';
      document.getElementById('detail-period').textContent   = group.summary ? '群組概述' : '';
      document.getElementById('detail-first-record-source').textContent = group.group_type ? `群組類型：${group.group_type}` : '';
      document.getElementById('detail-first-record-year').textContent = group.members?.length ? `成員數：${group.members.length}` : '';
      document.getElementById('detail-first-record').textContent = group.summary || '—';

      const treeEl = document.getElementById('detail-semantic-tree');
      treeEl.innerHTML = '';
      const groupSummary = document.getElementById('detail-structure');
      groupSummary.textContent = group.summary || '此為可逐步擴充的群組節點。';

      const relationsEl = document.getElementById('detail-relations');
      relationsEl.innerHTML = '';
      detailSurnamePanel.classList.add('hidden');
      renderGroupInfo(node);

      detailContent.classList.remove('hidden');
      return;
    }

    if (!node.details) {
      detailContent.classList.add('hidden');
      detailPlaceholder.classList.remove('hidden');
      detailPlaceholder.querySelector('p').textContent = `「${node.id}」尚未解析。雙擊節點或輸入後解析。`;
      renderSurnameInfo(null);
      document.getElementById('detail-glyph').classList.remove('group-glyph');
      return;
    }

    if (editNodeBtn) editNodeBtn.classList.remove('hidden');
    const d = node.details;
    document.getElementById('detail-glyph').classList.remove('group-glyph');

    // 基本資訊
    document.getElementById('detail-glyph').textContent    = node.id;
    document.getElementById('detail-pinyin').textContent   = d.pinyin_zhuyin || '';
    document.getElementById('detail-sixia').textContent    = d.sixia_type || '';
    document.getElementById('detail-period').textContent   = d.earliest_period ? `字形最早：${d.earliest_period}` : '';
    document.getElementById('detail-structure').textContent = d.structure_analysis || '';

    // 語義樹
    const treeEl = document.getElementById('detail-semantic-tree');
    treeEl.innerHTML = '';
    if (Array.isArray(d.semantic_tree)) {
      d.semantic_tree.forEach(item => {
        const div = document.createElement('div');
        div.className = 'semantic-item';
        div.innerHTML = `
          <div class="semantic-level">${item.level || ''}<span class="semantic-pos">${item.pos || ''}</span></div>
          <p class="semantic-desc">${item.desc || ''}</p>
          <p class="semantic-example">${item.example || ''}</p>
        `;
        treeEl.appendChild(div);
      });
    }

    // 最早文獻
    const firstRecordSource = d.first_record_source || extractFirstRecordSource(d.first_record || '');
    const firstRecordYear = d.first_record_year || inferFirstRecordYear(d.earliest_period, d.first_record || '');
    document.getElementById('detail-first-record-source').textContent = firstRecordSource ? `最早出處：${firstRecordSource}` : '最早出處：待補';
    document.getElementById('detail-first-record-year').textContent = `文獻最早：約 ${firstRecordYear || '待考'}`;
    document.getElementById('detail-first-record').textContent = d.first_record || '—';

    // 姓氏 / 百家姓
    renderSurnameInfo(node);
    renderGroupInfo(node);

    // 字族關係
    const relationsEl = document.getElementById('detail-relations');
    relationsEl.innerHTML = '';
    if (d.relations) {
      const relMap = [
        ['血緣·分化字', d.relations.lineage_derived],
        ['血緣·形聲群', d.relations.lineage_phonetic],
        ['古今字/異體', d.relations.ancient_modern],
        ['經典複詞',     d.relations.classic_compounds],
        ['同/反義字',    d.relations.synonyms_antonyms],
      ];
      relMap.forEach(([label, val]) => {
        const row = document.createElement('div');
        row.className = 'relation-row';
        if (label === '同/反義字') {
          const synAnt = parseSynAntRelation(val || '');
          const synHtml = renderRelationTags(synAnt.synonyms);
          const antHtml = renderRelationTags(synAnt.antonyms);
          row.innerHTML = `
            <span class="relation-label">${label}</span>
            <div class="relation-group">
              <div>
                <div class="relation-subtitle">同義</div>
                <div class="relation-tags">${synHtml || '<span class="relation-empty">—</span>'}</div>
              </div>
              <div>
                <div class="relation-subtitle">反義</div>
                <div class="relation-tags">${antHtml || '<span class="relation-empty">—</span>'}</div>
              </div>
            </div>
          `;
          relationsEl.appendChild(row);
          return;
        }

        if (!val || val.trim() === '—' || val.trim() === '') return;
        const chars = splitRelationValues(val);
        if (!chars.length) return;
        const tagsHtml = renderRelationTags(chars);
        row.innerHTML = `
          <span class="relation-label">${label}</span>
          <div class="relation-tags">${tagsHtml}</div>
        `;
        relationsEl.appendChild(row);
      });

      // 點擊關係字 → 自動填入輸入框
      relationsEl.querySelectorAll('.relation-tag').forEach(tag => {
        tag.addEventListener('click', () => {
          hanziInput.value = tag.dataset.char;
          hanziInput.focus();
        });
      });
    }

    detailContent.classList.remove('hidden');
  }, 300);
}

function hideNodeDetail() {
  detailLoading.classList.add('hidden');
  detailContent.classList.add('hidden');
  detailPlaceholder.classList.remove('hidden');
  detailPlaceholder.querySelector('p').textContent = '點擊圖中任意漢字節點，\n查看其詳細字形屬性與字族關係。';
}

function extractFirstRecordSource(firstRecord) {
  if (!firstRecord) return '';
  const match = firstRecord.match(/^(.+?)[：:]/);
  return match ? match[1].trim() : '';
}

function renderSurnameInfo(node) {
  if (!detailSurnamePanel || !detailSurnameContent) return;

  const details = node?.details || null;
  const info = details?.surname_info || null;
  const fallbackSurname = COMMON_SURNAMES.get(node?.id || '');
  const isSurname = Boolean(info?.is_surname || details?.is_surname || fallbackSurname);
  if (!isSurname) {
    detailSurnamePanel.classList.add('hidden');
    detailSurnameContent.innerHTML = '';
    return;
  }

  const baiJiaXing = info?.bai_jia_xing || details?.bai_jia_xing || fallbackSurname?.bai_jia_xing || '《百家姓》收錄';
  const baiJiaXingOrder = info?.bai_jia_xing_order || details?.bai_jia_xing_order || fallbackSurname?.bai_jia_xing_order || '';
  const originSummary = info?.origin_summary || details?.surname_origin || fallbackSurname?.origin_summary || '';
  const gentry = info?.gentry || details?.surname_gentry || fallbackSurname?.gentry || '';
  const people = info?.representative_people || details?.surname_people || fallbackSurname?.representative_people || [];
  const note = info?.note || details?.surname_note || fallbackSurname?.note || '此字可作為姓氏使用，後續可再補充《百家姓》與族源說明。';
  const peopleText = Array.isArray(people) ? people.join('、') : String(people || '');
  const peopleHtml = peopleText ? `<div class="surname-line"><span class="surname-label">代表人物</span><span class="surname-value">${peopleText}</span></div>` : '';
  detailSurnameContent.innerHTML = `
    <div class="surname-badge-row">
      <span class="surname-badge">姓氏字</span>
      <span class="surname-badge">百家姓：${baiJiaXing}</span>
      ${baiJiaXingOrder ? `<span class="surname-badge">${baiJiaXingOrder}</span>` : ''}
    </div>
    ${originSummary ? `<div class="surname-line"><span class="surname-label">源流</span><span class="surname-value">${originSummary}</span></div>` : ''}
    ${gentry ? `<div class="surname-line"><span class="surname-label">郡望</span><span class="surname-value">${gentry}</span></div>` : ''}
    ${peopleHtml}
    <div class="surname-note">${note}</div>
  `;
  detailSurnamePanel.classList.remove('hidden');
}

function renderGroupInfo(node) {
  if (!detailGroupPanel || !detailGroupContent) return;

  const groups = getNodeGroups(node);
  if (!groups.length) {
    detailGroupPanel.classList.add('hidden');
    detailGroupContent.innerHTML = '';
    return;
  }

  detailGroupContent.innerHTML = groups.map(group => {
    const isFocusedGroup = graphFocus.nodeId === group.id;
    const members = (group.members || []).map(member => {
      const label = String(member || '').trim();
      const chipClass = label.length > 1 ? 'group-chip is-member-group' : 'group-chip';
      return `<span class="${chipClass}" data-query="${label}" title="點擊查看「${label}」">${label}</span>`;
    }).join('');
    return `
      <div class="group-card">
        <div class="group-card-title">
          <div class="group-card-name">${group.id}</div>
          <button class="group-collapse-btn" data-group-id="${group.id}">
            ${isFocusedGroup ? '收合群組' : '展開群組'}
          </button>
        </div>
        <div class="group-card-meta">${group.group_type || '群組'}</div>
        ${group.summary ? `<div class="group-card-desc">${group.summary}</div>` : ''}
        <div class="group-chip-row">${members}</div>
        ${group.note ? `<div class="group-note">${group.note}</div>` : ''}
      </div>
    `;
  }).join('');

  detailGroupContent.querySelectorAll('.group-chip').forEach(tag => {
    tag.addEventListener('click', () => {
      const query = tag.dataset.query || '';
      nodeSearch.value = query;
      searchAndFocusNode(query);
    });
  });

  detailGroupContent.querySelectorAll('.group-collapse-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      toggleGroupFocus(btn.dataset.groupId || '');
    });
  });

  detailGroupPanel.classList.remove('hidden');
}

function splitRelationValues(val) {
  return String(val || '')
    .split(/[，,、\s]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .filter(s => s !== '無' && s !== '—');
}

function renderRelationTags(chars) {
  return (chars || []).map(ch =>
    `<span class="relation-tag" data-char="${ch}" title="點擊輸入「${ch}」">${ch}</span>`
  ).join('');
}

function parseSynAntRelation(raw) {
  const text = String(raw || '').trim();
  if (!text || text === '—' || text === '無') {
    return { synonyms: [], antonyms: [] };
  }

  const result = { synonyms: [], antonyms: [] };
  const hasLabels = /同義|反義|同义|反义/.test(text);

  if (hasLabels) {
    const chunks = text.split(/[；;]+/).map(s => s.trim()).filter(Boolean);
    for (const chunk of chunks) {
      if (/^同義|^同义/.test(chunk)) {
        result.synonyms.push(...splitRelationValues(chunk.replace(/^同義[：:]/, '').replace(/^同义[：:]/, '')));
      } else if (/^反義|^反义/.test(chunk)) {
        result.antonyms.push(...splitRelationValues(chunk.replace(/^反義[：:]/, '').replace(/^反义[：:]/, '')));
      }
    }
    return result;
  }

  result.synonyms = splitRelationValues(text);
  return result;
}

function augmentGraphData(graphData) {
  const nodes = (graphData.nodes || []).map(node => ({ ...node }));
  const edges = (graphData.edges || []).map(edge => ({ ...edge }));
  const nodeMap = new Map(nodes.map(node => [node.id, node]));
  const edgeKeySet = new Set(edges.map(edge => `${edge.from}::${edge.to}::${edge.type || ''}::${edge.label || ''}`));

  const ensureNode = (id) => {
    if (!id || nodeMap.has(id)) return;
    const node = { id, label: id, details: null };
    nodeMap.set(id, node);
    nodes.push(node);
  };

  nodes.forEach(node => {
    if (!node.details || !node.details.relations) return;
    const synAnt = parseSynAntRelation(node.details.relations.synonyms_antonyms || '');

    synAnt.synonyms.forEach(target => {
      ensureNode(target);
      const key = `${node.id}::${target}::社交::同義`;
      if (edgeKeySet.has(key)) return;
      edges.push({ from: node.id, to: target, type: '社交', label: '同義' });
      edgeKeySet.add(key);
    });

    synAnt.antonyms.forEach(target => {
      ensureNode(target);
      const key = `${node.id}::${target}::社交::反義`;
      if (edgeKeySet.has(key)) return;
      edges.push({ from: node.id, to: target, type: '社交', label: '反義', dashes: [8, 4] });
      edgeKeySet.add(key);
    });
  });

  getGroupCandidates().forEach(group => {
    const groupId = group.id;
    if (!nodeMap.has(groupId)) {
      const groupNode = {
        id: groupId,
        label: groupId,
        kind: 'group',
        groupInfo: group,
        details: {
          is_group: true,
          group_info: group,
        },
      };
      nodeMap.set(groupId, groupNode);
      nodes.push(groupNode);
    } else {
      const existing = nodeMap.get(groupId);
      existing.kind = 'group';
      existing.groupInfo = existing.groupInfo || group;
      existing.details = existing.details || { is_group: true, group_info: group };
    }

    group.members.forEach(member => {
      ensureNode(member);
      const key = `${groupId}::${member}::群組::成員`;
      if (edgeKeySet.has(key)) return;
      edges.push({ from: groupId, to: member, type: '群組', label: '成員', dashes: [4, 4] });
      edgeKeySet.add(key);
    });
  });

  const focusNode = getActiveFocusNode();
  const focusGroupIds = getFocusGroupIds();

  return { nodes, edges };
}

function estimateChronologyValue(details) {
  const period = String(details?.earliest_period || '').trim();
  const recordYear = String(details?.first_record_year || '').trim();

  const periodMap = [
    ['商代', -1200],
    ['西周', -900],
    ['春秋', -700],
    ['戰國', -350],
    ['秦代', -220],
    ['漢代', -100],
    ['東漢', 100],
    ['魏晉', 350],
    ['南北朝', 500],
    ['隋唐', 700],
    ['宋', 1100],
    ['元', 1250],
    ['明', 1500],
    ['清', 1750],
    ['晚清', 1890],
    ['近代', 1910],
  ];

  for (const [needle, value] of periodMap) {
    if (period.includes(needle)) return value;
  }

  if (recordYear.includes('前11至前7')) return -900;
  if (recordYear.includes('前11至前5')) return -800;
  if (recordYear.includes('前5世紀')) return -450;
  if (recordYear.includes('前2世紀')) return -150;
  if (recordYear.includes('4世紀')) return 350;
  if (recordYear.includes('19至20世紀初')) return 1900;
  return 0;
}

function hashString(input) {
  let hash = 0;
  const str = String(input || '');
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function inferFirstRecordYear(earliestPeriod, firstRecordText) {
  const period = String(earliestPeriod || '').trim();
  if (!period) return '待考';
  if (period.includes('商代')) return '約前13至前11世紀';
  if (period.includes('西周')) return '約前11至前8世紀';
  if (period.includes('春秋')) return '約前8至前5世紀';
  if (period.includes('戰國')) return '約前5至前3世紀';
  if (period.includes('秦代')) return '約前3至前2世紀';
  if (period.includes('漢代')) return '約前2世紀至公元2世紀';
  if (period.includes('魏晉')) return '3至4世紀';
  if (period.includes('南北朝')) return '5至6世紀';
  if (period.includes('隋唐')) return '6至9世紀';
  if (period.includes('宋')) return '10至13世紀';
  if (period.includes('元')) return '13至14世紀';
  if (period.includes('明')) return '14至17世紀';
  if (period.includes('清')) return '17至20世紀初';
  if (period.includes('近代') || period.includes('晚清')) return '19至20世紀初';

  const source = String(firstRecordText || '');
  if (source.includes('《左傳》') || source.includes('《論語》')) return '約前5世紀';
  if (source.includes('《詩經》') || source.includes('《尚書》')) return '約前11至前5世紀';
  if (source.includes('《急就篇》')) return '西漢（約前2世紀）';
  return '待考';
}

function searchAndFocusNode(query) {
  const raw = String(query || '').trim();
  if (!raw) return;

  const normalized = raw.replace(/\s+/g, '');
  const directGroupMatch = findGroupById(normalized);
  if (directGroupMatch) {
    if (graphFocus.nodeId === directGroupMatch.id) {
      clearGraphFocus();
      hideNodeDetail();
    } else {
      setGraphFocus(directGroupMatch.id);
      centerOrbitOnNode(directGroupMatch.id);
      showNodeDetail({
        id: directGroupMatch.id,
        label: directGroupMatch.id,
        kind: 'group',
        groupInfo: directGroupMatch,
        details: { is_group: true, group_info: directGroupMatch },
      });
    }
    renderGraph(lastGraphData);
    return;
  }

  const directMatch = currentGraph.nodes.find(n => n.id === normalized || n.label === normalized);
  const partialMatch = currentGraph.nodes.find(n => n.id.includes(normalized) || (n.label || '').includes(normalized));
  const relationMatch = currentGraph.nodes.find(n => {
    if (!n.details || !n.details.relations) return false;
    const relValues = Object.values(n.details.relations).join(' ');
    return relValues.includes(normalized);
  });
  const node = directMatch || partialMatch || relationMatch;

  if (!node) {
    const chars = normalized.match(/[\u4E00-\u9FFF]/g) || [];
    if (chars.length === 1) {
      hanziInput.value = chars[0];
      hanziInput.focus();
      analyzeBtn.focus();
      showError(`「${chars[0]}」尚未解析，已放入左側輸入框，請按解析。`);
      return;
    }
    showError(`找不到「${normalized}」`);
    return;
  }

  const dataNode = currentGraph.nodes.find(n => n.id === node.id);
  if (dataNode) {
    setGraphFocus(dataNode.id);
    centerOrbitOnNode(dataNode.id);
    renderGraph(lastGraphData);
    showNodeDetail(dataNode);
  }
}

async function analyzeWord(word, { source = 'input' } = {}) {
  const normalized = String(word || '').trim();
  if (!normalized || normalized.length !== 1 || !/^[\u4E00-\u9FFF]$/.test(normalized)) {
    inputError.classList.remove('hidden');
    setTimeout(() => inputError.classList.add('hidden'), 3000);
    return false;
  }

  inputError.classList.add('hidden');
  setLoading(true, normalized);

  try {
    const res = await fetch(`${BASE_PATH}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: normalized }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }

    timelineMode = false;
    renderGraph(data.graph);

    if (data.target) {
      const node = data.graph.nodes.find(n => n.id === normalized);
      if (node) {
        setGraphFocus(node.id);
        centerOrbitOnNode(node.id);
        renderGraph(data.graph);
        showNodeDetail(node);
      }
    }

    if (source === 'doubleClick') {
      hanziInput.value = normalized;
    }

    return true;
  } catch (err) {
    console.error('分析失敗:', err);
    showError(`解析失敗：${err.message}`);
    return false;
  } finally {
    setLoading(false);
  }
}

// ── 分析觸發器 ───────────────────────────────────────────────
async function triggerAnalyze() {
  await analyzeWord(hanziInput.value.trim(), { source: 'input' });
}

// ── UI 狀態管理 ──────────────────────────────────────────────
function setLoading(isLoading, word = '') {
  analyzeBtn.disabled = isLoading;
  hanziInput.disabled = isLoading;

  if (isLoading) {
    btnText.classList.add('hidden');
    btnSpinner.classList.remove('hidden');
    loadingGlyph.textContent = word || '字';
    loadingOverlay.classList.remove('hidden');
  } else {
    btnText.classList.remove('hidden');
    btnSpinner.classList.add('hidden');
    loadingOverlay.classList.add('hidden');
  }
}

function showError(msg) {
  inputError.textContent = msg;
  inputError.classList.remove('hidden');
  setTimeout(() => {
    inputError.classList.add('hidden');
    inputError.textContent = '⚠️ 請輸入單個漢字';
  }, 5000);
}

// ── 事件綁定 ─────────────────────────────────────────────────
analyzeBtn.addEventListener('click', triggerAnalyze);
if (nodeSearchBtn) {
  nodeSearchBtn.addEventListener('click', () => searchAndFocusNode(nodeSearch.value));
}

  if (graphModeBtn) {
  graphModeBtn.addEventListener('click', () => {
    timelineMode = false;
    renderGraph(lastGraphData);
  });
}

if (resetViewBtn) {
  resetViewBtn.addEventListener('click', resetOrbitView);
}

if (timelineToggle) {
  timelineToggle.addEventListener('click', () => {
    timelineMode = false;
    showError('時間軸模式先暫停，已維持關係圖顯示。');
    renderGraph(lastGraphData);
  });
}

if (nodeSearch) {
  nodeSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchAndFocusNode(nodeSearch.value);
  });
}

hanziInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') triggerAnalyze();
});

// ── 初始化：載入現有圖 ───────────────────────────────────────
async function loadInitialGraph() {
  try {
    const res  = await fetch(`${BASE_PATH}/graph`);
    const data = await res.json();
    initNetwork();
    timelineMode = false;
    renderGraph(data);
  } catch (err) {
    console.error('無法載入初始圖資料:', err);
    initNetwork();
    timelineMode = false;
    renderGraph({ nodes: [], edges: [] });
  }
}

initSidebarWidth();
initSidebarResize();
initOrbitInteractions();
startOrbitAutoSpin();
initEditModal();

// ── 數據指正編輯彈窗互動 ─────────────────────────────────────
let activeEditTab = 'form';

function initEditModal() {
  const editNodeBtn = document.getElementById('edit-node-btn');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const cancelNodeBtn = document.getElementById('cancel-node-btn');
  const saveNodeBtn = document.getElementById('save-node-btn');
  const tabFormBtn = document.getElementById('tab-form-btn');
  const tabJsonBtn = document.getElementById('tab-json-btn');
  const editModal = document.getElementById('edit-modal');

  if (editNodeBtn) {
    editNodeBtn.addEventListener('click', openEditModal);
  }
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', closeEditModal);
  }
  if (cancelNodeBtn) {
    cancelNodeBtn.addEventListener('click', closeEditModal);
  }
  if (saveNodeBtn) {
    saveNodeBtn.addEventListener('click', saveNodeEdits);
  }
  if (tabFormBtn) {
    tabFormBtn.addEventListener('click', () => switchTab('form'));
  }
  if (tabJsonBtn) {
    tabJsonBtn.addEventListener('click', () => switchTab('json'));
  }

  // 點擊彈窗外部背景關閉
  if (editModal) {
    editModal.addEventListener('click', (e) => {
      if (e.target === editModal) {
        closeEditModal();
      }
    });
  }
}

function openEditModal() {
  if (!currentDetailNode || !currentDetailNode.details) return;

  const d = currentDetailNode.details;
  document.getElementById('modal-target-glyph').textContent = currentDetailNode.id;

  // 預填「欄位編輯」表單
  document.getElementById('edit-pinyin').value = d.pinyin_zhuyin || '';
  document.getElementById('edit-sixia').value = d.sixia_type || '象形';
  document.getElementById('edit-period').value = d.earliest_period || '';
  document.getElementById('edit-first-source').value = d.first_record_source || '';
  document.getElementById('edit-first-year').value = d.first_record_year || '';
  document.getElementById('edit-structure').value = d.structure_analysis || '';
  document.getElementById('edit-first-record').value = d.first_record || '';

  // 預填「原始 JSON」代碼框
  document.getElementById('edit-json-area').value = JSON.stringify(d, null, 2);
  document.getElementById('json-error-msg').classList.add('hidden');

  // 預設切換回 Form Tab
  switchTab('form');

  // 顯示彈窗
  document.getElementById('edit-modal').classList.remove('hidden');
}

function closeEditModal() {
  const editModal = document.getElementById('edit-modal');
  if (editModal) {
    editModal.classList.add('hidden');
  }
}

function switchTab(tab) {
  const formBtn = document.getElementById('tab-form-btn');
  const jsonBtn = document.getElementById('tab-json-btn');
  const formPane = document.getElementById('tab-content-form');
  const jsonPane = document.getElementById('tab-content-json');
  const errorMsg = document.getElementById('json-error-msg');

  if (!formBtn || !jsonBtn || !formPane || !jsonPane) return;

  if (tab === 'form') {
    // 從 JSON 切換至 Form：嘗試解析 JSON
    if (activeEditTab === 'json') {
      const jsonText = document.getElementById('edit-json-area').value;
      try {
        const parsed = JSON.parse(jsonText);
        // 同步解析後的值到表單
        document.getElementById('edit-pinyin').value = parsed.pinyin_zhuyin || '';
        document.getElementById('edit-sixia').value = parsed.sixia_type || '象形';
        document.getElementById('edit-period').value = parsed.earliest_period || '';
        document.getElementById('edit-first-source').value = parsed.first_record_source || '';
        document.getElementById('edit-first-year').value = parsed.first_record_year || '';
        document.getElementById('edit-structure').value = parsed.structure_analysis || '';
        document.getElementById('edit-first-record').value = parsed.first_record || '';
        errorMsg.classList.add('hidden');
      } catch (err) {
        errorMsg.textContent = '⚠️ JSON 格式錯誤，無法切換分頁：' + err.message;
        errorMsg.classList.remove('hidden');
        return; // 阻斷切換
      }
    }
    formBtn.classList.add('active');
    jsonBtn.classList.remove('active');
    formPane.classList.add('active');
    jsonPane.classList.remove('active');
    activeEditTab = 'form';
  } else if (tab === 'json') {
    // 從 Form 切換至 JSON：將表單屬性同步寫入 JSON 物件
    if (activeEditTab === 'form') {
      let currentJson = {};
      try {
        currentJson = JSON.parse(document.getElementById('edit-json-area').value || '{}');
      } catch (e) {
        currentJson = JSON.parse(JSON.stringify(currentDetailNode.details));
      }

      currentJson.pinyin_zhuyin = document.getElementById('edit-pinyin').value;
      currentJson.sixia_type = document.getElementById('edit-sixia').value;
      currentJson.earliest_period = document.getElementById('edit-period').value;
      currentJson.first_record_source = document.getElementById('edit-first-source').value;
      currentJson.first_record_year = document.getElementById('edit-first-year').value;
      currentJson.structure_analysis = document.getElementById('edit-structure').value;
      currentJson.first_record = document.getElementById('edit-first-record').value;

      document.getElementById('edit-json-area').value = JSON.stringify(currentJson, null, 2);
      errorMsg.classList.add('hidden');
    }
    jsonBtn.classList.add('active');
    formBtn.classList.remove('active');
    jsonPane.classList.add('active');
    formPane.classList.remove('active');
    activeEditTab = 'json';
  }
}

async function saveNodeEdits() {
  if (!currentDetailNode) return;

  const saveBtn = document.getElementById('save-node-btn');
  const errorMsg = document.getElementById('json-error-msg');
  let finalDetails = {};

  if (activeEditTab === 'form') {
    // 欄位編輯：合併表單值與原始細節 (保留 nested 屬性)
    finalDetails = JSON.parse(JSON.stringify(currentDetailNode.details));
    finalDetails.pinyin_zhuyin = document.getElementById('edit-pinyin').value;
    finalDetails.sixia_type = document.getElementById('edit-sixia').value;
    finalDetails.earliest_period = document.getElementById('edit-period').value;
    finalDetails.first_record_source = document.getElementById('edit-first-source').value;
    finalDetails.first_record_year = document.getElementById('edit-first-year').value;
    finalDetails.structure_analysis = document.getElementById('edit-structure').value;
    finalDetails.first_record = document.getElementById('edit-first-record').value;
  } else {
    // 原始 JSON 編輯：直接解析文字域
    const jsonText = document.getElementById('edit-json-area').value;
    try {
      finalDetails = JSON.parse(jsonText);
      errorMsg.classList.add('hidden');
    } catch (err) {
      errorMsg.textContent = '⚠️ 儲存失敗：JSON 格式錯誤！' + err.message;
      errorMsg.classList.remove('hidden');
      return;
    }
  }

  // 停用儲存按鈕，防止重複點擊
  saveBtn.disabled = true;
  saveBtn.textContent = '儲存中...';

  try {
    const res = await fetch(`${BASE_PATH}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: currentDetailNode.id, details: finalDetails })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }

    // 更新成功：更新本地記憶體中的節點數據
    currentDetailNode.details = finalDetails;
    if (finalDetails.label) {
      currentDetailNode.label = finalDetails.label;
    }

    // 同步更新 lastGraphData 的節點列表
    if (lastGraphData.nodes) {
      const idx = lastGraphData.nodes.findIndex(n => n.id === currentDetailNode.id);
      if (idx !== -1) {
        lastGraphData.nodes[idx] = currentDetailNode;
      }
    }

    // 重新渲染圖譜與側邊欄詳情
    renderGraph(data.graph);
    showNodeDetail(currentDetailNode);

    closeEditModal();
  } catch (err) {
    console.error('儲存指正失敗:', err);
    alert('儲存修改失敗，請檢查後台連線：' + err.message);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = '儲存修改';
  }
}
loadInitialGraph();
