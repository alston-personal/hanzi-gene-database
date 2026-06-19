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
const detailPanel     = document.getElementById('detail-panel');
const detailLoading   = document.getElementById('detail-loading');
const detailContent   = document.getElementById('detail-content');
const detailPlaceholder = document.getElementById('detail-placeholder');

// ── Vis-Network 初始化 ───────────────────────────────────────
function initNetwork() {
  nodesDataset = new vis.DataSet([]);
  edgesDataset = new vis.DataSet([]);

  const options = {
    physics: {
      enabled: true,
      solver: 'forceAtlas2Based',
      forceAtlas2Based: {
        gravitationalConstant: -55,
        centralGravity: 0.006,
        springLength: 120,
        springConstant: 0.04,
        damping: 0.5,
        avoidOverlap: 0.6,
      },
      maxVelocity: 60,
      minVelocity: 0.5,
      stabilization: { iterations: 200, fit: true },
    },
    nodes: {
      shape: 'dot',
      size: 32,
      font: {
        size: 20,
        face: '"Noto Serif TC", serif',
        color: '#e8e6df',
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
      arrows: { to: { enabled: true, scaleFactor: 0.5, type: 'vee' } },
    },
    interaction: {
      hover: true,
      tooltipDelay: 200,
      keyboard: { enabled: true },
      zoomView: true,
    },
    layout: { improvedLayout: true },
  };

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
      if (node) showNodeDetail(node);
    } else {
      hideNodeDetail();
    }
  });

  // 雙擊未解析節點 → 觸發分析
  network.on('doubleClick', (params) => {
    if (params.nodes.length > 0) {
      const nodeId = params.nodes[0];
      const node = currentGraph.nodes.find(n => n.id === nodeId);
      if (node && !node.details) {
        hanziInput.value = nodeId;
        triggerAnalyze();
      }
    }
  });
}

// ── 圖形資料渲染 ─────────────────────────────────────────────
function renderGraph(graphData) {
  currentGraph = graphData;
  const resolvedCount = graphData.nodes.filter(n => n.details).length;
  nodeCountEl.textContent = resolvedCount;

  const visNodes = graphData.nodes.map(n => ({
    id: n.id,
    label: n.id,
    title: n.details
      ? `<div style="padding:4px 8px;font-family:'Noto Sans TC',sans-serif">
           <strong style="font-size:18px;font-family:'Noto Serif TC',serif;color:#d4a843">${n.id}</strong><br>
           <span style="font-size:11px;color:#8a97b0">${n.details.sixia_type || ''}</span><br>
           <span style="font-size:11px;color:#5bbfb5">${n.details.earliest_period || ''}</span>
         </div>`
      : `<div style="padding:4px 8px;font-size:11px;color:#4a5568">雙擊解析「${n.id}」</div>`,
    color: n.details
      ? {
          background: '#1c3a55',
          border:     '#5bbfb5',
          highlight:  { background: '#0d2a45', border: '#d4a843' },
          hover:      { background: '#162e48', border: '#7ec8e3' },
        }
      : {
          background: '#1a1a2e',
          border:     '#3a4a6a',
          highlight:  { background: '#0f0f22', border: '#d4a843' },
          hover:      { background: '#151528', border: '#5bbfb5' },
        },
    font: {
      color: n.details ? '#e8e6df' : '#4a5568',
      size: n.details ? 20 : 16,
    },
    size: n.details ? 32 : 22,
    shadow: n.details
      ? { enabled: true, color: 'rgba(91,191,181,0.35)', size: 14, x: 0, y: 0 }
      : { enabled: false },
  }));

  const visEdges = graphData.edges.map((e, i) => {
    const edgeColor = EDGE_COLORS[e.type] || EDGE_COLORS['血緣'];
    return {
      id:     `edge-${i}`,
      from:   e.from,
      to:     e.to,
      label:  e.type || '',
      color:  edgeColor,
      dashes: e.type === '社交' ? [6, 3] : false,
    };
  });

  if (!network) initNetwork();

  nodesDataset.clear();
  edgesDataset.clear();
  nodesDataset.add(visNodes);
  edgesDataset.add(visEdges);

  if (graphData.nodes.length > 0) {
    emptyState.classList.add('hidden');
    setTimeout(() => network.fit({ animation: { duration: 600, easingFunction: 'easeInOutQuad' } }), 300);
  } else {
    emptyState.classList.remove('hidden');
  }
}

// ── 節點詳情展示 ─────────────────────────────────────────────
function showNodeDetail(node) {
  detailPlaceholder.classList.add('hidden');
  detailContent.classList.add('hidden');
  detailLoading.classList.remove('hidden');

  // 模擬短暫載入感（資料已在本地，假裝讀取）
  setTimeout(() => {
    detailLoading.classList.add('hidden');

    if (!node.details) {
      detailContent.classList.add('hidden');
      detailPlaceholder.classList.remove('hidden');
      detailPlaceholder.querySelector('p').textContent = `「${node.id}」尚未解析。雙擊節點或輸入後解析。`;
      return;
    }

    const d = node.details;

    // 基本資訊
    document.getElementById('detail-glyph').textContent    = node.id;
    document.getElementById('detail-pinyin').textContent   = d.pinyin_zhuyin || '';
    document.getElementById('detail-sixia').textContent    = d.sixia_type || '';
    document.getElementById('detail-period').textContent   = d.earliest_period || '';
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
    document.getElementById('detail-first-record').textContent = d.first_record || '—';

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
        if (!val || val.trim() === '—' || val.trim() === '') return;
        const chars = val.split(/[，,、\s]+/).map(s => s.trim()).filter(Boolean);
        if (!chars.length) return;
        const row = document.createElement('div');
        row.className = 'relation-row';
        const tagsHtml = chars.map(ch =>
          `<span class="relation-tag" data-char="${ch}" title="點擊輸入「${ch}」">${ch}</span>`
        ).join('');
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

// ── 分析觸發器 ───────────────────────────────────────────────
async function triggerAnalyze() {
  const word = hanziInput.value.trim();

  // 驗證
  if (!word || word.length !== 1) {
    inputError.classList.remove('hidden');
    setTimeout(() => inputError.classList.add('hidden'), 3000);
    return;
  }
  inputError.classList.add('hidden');

  // 更新 UI 狀態
  setLoading(true, word);

  try {
    const res  = await fetch(`${BASE_PATH}/analyze`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ word }),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }

    // 渲染新圖
    renderGraph(data.graph);

    // 自動展開已分析節點的詳情
    if (data.target) {
      const node = data.graph.nodes.find(n => n.id === word);
      if (node) showNodeDetail(node);
      // 聚焦到新節點
      setTimeout(() => {
        network.selectNodes([word]);
        network.focus(word, { scale: 1.2, animation: { duration: 500, easingFunction: 'easeInOutQuad' } });
      }, 400);
    }

    hanziInput.value = '';
  } catch (err) {
    console.error('分析失敗:', err);
    showError(`解析失敗：${err.message}`);
  } finally {
    setLoading(false);
  }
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

hanziInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') triggerAnalyze();
});

// 自動限制只輸入一個字
hanziInput.addEventListener('input', () => {
  if (hanziInput.value.length > 1) {
    hanziInput.value = hanziInput.value.slice(-1);
  }
});

// ── 初始化：載入現有圖 ───────────────────────────────────────
async function loadInitialGraph() {
  try {
    const res  = await fetch(`${BASE_PATH}/graph`);
    const data = await res.json();
    initNetwork();
    renderGraph(data);
  } catch (err) {
    console.error('無法載入初始圖資料:', err);
    initNetwork();
    renderGraph({ nodes: [], edges: [] });
  }
}

loadInitialGraph();
