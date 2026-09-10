const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// 載入環境變數
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3020;
const DATA_FILE_PATH = path.join(__dirname, 'hanzi_data.json');

app.use(cors());
app.use(express.json());

// 讀取資料庫
function readDatabase() {
  try {
    if (!fs.existsSync(DATA_FILE_PATH)) {
      fs.writeFileSync(DATA_FILE_PATH, JSON.stringify({ nodes: [], edges: [] }, null, 2), 'utf-8');
    }
    const raw = fs.readFileSync(DATA_FILE_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    console.error('Error reading database:', error);
    return { nodes: [], edges: [] };
  }
}

// 寫入資料庫
function writeDatabase(data) {
  try {
    fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error('Error writing database:', error);
    return false;
  }
}

// 初始化 Gemini AI
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('⚠️ GEMINI_API_KEY is not defined in .env! AI analysis will fail.');
}
const genAI = new GoogleGenerativeAI(apiKey || '');
const AUTO_CRAWL_ENABLED = process.env.AUTO_CRAWL_ENABLED !== '0';
const AUTO_CRAWL_INTERVAL_MS = Math.max(15000, Number(process.env.AUTO_CRAWL_INTERVAL_MS || 45000));
let autoCrawlTimer = null;
let aiBusy = false;

function isCrawlableWord(word) {
  return typeof word === 'string' && /^[\u4E00-\u9FFF]$/.test(word.trim());
}

function buildExistingWordList(db) {
  return (db.nodes || []).filter(n => n?.details).map(n => n.id);
}

function applyAiResultToDatabase(db, targetWord, aiResult) {
  const existingNode = db.nodes.find(n => n.id === targetWord);

  if (existingNode) {
    existingNode.details = aiResult.details;
    existingNode.label = aiResult.label || targetWord;
  } else {
    db.nodes.push({
      id: targetWord,
      label: aiResult.label || targetWord,
      details: aiResult.details
    });
  }

  if (aiResult.connections && Array.isArray(aiResult.connections)) {
    for (const conn of aiResult.connections) {
      if (!conn.target || conn.target === targetWord) continue;

      const targetNodeExists = db.nodes.some(n => n.id === conn.target);
      if (!targetNodeExists) {
        db.nodes.push({
          id: conn.target,
          label: conn.target,
          details: null
        });
      }

      const edgeExists = db.edges.some(
        e => (e.from === targetWord && e.to === conn.target) ||
             (e.from === conn.target && e.to === targetWord)
      );
      if (!edgeExists) {
        db.edges.push({
          from: targetWord,
          to: conn.target,
          type: conn.type || '血緣'
        });
      }
    }
  }

  return db;
}

function scheduleAutoCrawl(delay = AUTO_CRAWL_INTERVAL_MS) {
  if (!AUTO_CRAWL_ENABLED) return;
  clearTimeout(autoCrawlTimer);
  autoCrawlTimer = setTimeout(runAutoCrawlTick, delay);
}

async function runAutoCrawlTick() {
  if (!AUTO_CRAWL_ENABLED) return;
  if (aiBusy) {
    scheduleAutoCrawl();
    return;
  }

  const db = readDatabase();
  const nextNode = (db.nodes || []).find(n => n && !n.details && isCrawlableWord(n.id));
  if (!nextNode) {
    scheduleAutoCrawl();
    return;
  }

  aiBusy = true;
  try {
    const targetWord = nextNode.id;
    console.log(`🤖 Auto-crawling "${targetWord}"...`);
    const aiResult = await analyzeHanziWithAI(targetWord, buildExistingWordList(db));
    applyAiResultToDatabase(db, targetWord, aiResult);
    writeDatabase(db);
    console.log(`✅ Auto-crawled "${targetWord}"`);
  } catch (error) {
    console.warn(`⚠️ Auto-crawl failed: ${error.message}`);
  } finally {
    aiBusy = false;
    scheduleAutoCrawl();
  }
}

// 調用 Gemini 分析漢字的函數
async function analyzeHanziWithAI(word, existingWords) {
  const prompt = `
你是一位精通文字學、訓詁學、文獻學以及知識圖譜（Knowledge Graph）設計的「漢字基因庫專家」。
任務是將目標漢字「${word}」拆解為高密度的結構化屬性檔案，並為未來的字族關係網絡（血緣與社交關係）預留標準化接口。

【造字學術共識】
1. 嚴謹考證：文字演變需符合《說文解字》、古文字形（甲骨、金文、楚系、小篆）及現代出土文獻學術共識。
2. 經典互證：所有本義與引申義，必須附帶至少一個周秦漢魏的「經典文獻出處與原句」。
3. 語義樹邏輯：字義引申必須有明確的邏輯線索。
4. 繁體輸出：請一律使用繁體中文（台灣學術習慣用語，如：指事、會意、形聲、轉注、假借）。

目前資料庫中已存在的漢字列表為：[ ${existingWords.join(', ')} ]。

請為目標字「${word}」生成 JSON 格式數據，請嚴格按照以下 JSON Schema 回傳，不要包含任何額外的 Markdown 格式或解釋性文字，僅回傳合法的 JSON 字串：
{
  "id": "${word}",
  "label": "${word}",
  "details": {
    "pinyin_zhuyin": "[目標字]（注音/拼音）",
    "sixia_type": "[象形 / 指事 / 會意 / 形聲 / 轉注 / 假借]",
    "structure_analysis": "[詳細描述最早字形如甲骨文或金文的構形邏輯、畫了什麼、代表什麼概念]",
    "earliest_period": "[如：商代甲骨文 / 西周金文 / 春秋戰國簡帛 / 秦代小篆]",
    "first_record_source": "[最早出處的書名、篇名或文獻名稱]",
    "first_record": "[指出該字在傳世經典如《詩經》、《尚書》、《左傳》等中最古老的記載與原句，並附白話釋義]",
    "first_record_year": "[最早出處的大略年代，如：約前5世紀 / 西漢 / 東晉 / 晚清；若不可考請寫待考]",
    "surname_info": {
      "is_surname": true,
      "bai_jia_xing": "[是否收錄於《百家姓》或相關姓氏說明]",
      "bai_jia_xing_order": "[如：第20位；不確定可寫常見單姓]",
      "origin_summary": "[姓氏源流、得姓來源、改姓或避諱來源]",
      "gentry": "[郡望或主要望族，如：汝南、琅琊；不確定可寫待補]",
      "representative_people": ["[代表人物1]", "[代表人物2]"],
      "note": "[若此字可作姓氏，請簡述姓氏來源、常見族源或郡望；不要只寫可作姓氏帶過]"
    },
    "group_info": {
      "groups": [
        {
          "group_name": "[如：十二地支 / 十二長生 / 姓氏 / 百家姓]",
          "group_type": "[如：傳統曆法群組 / 姓氏群組 / 命理群組 / 類屬群組]",
          "summary": "[此群組的總體說明與規則]",
          "members": ["[成員1]", "[成員2]"],
          "note": "[若此字屬於群組，請簡述其在群組中的角色或位置]"
        }
      ]
    },
    "semantic_tree": [
      {
        "level": "層級一：本義",
        "pos": "[名詞/動詞/形容詞等]",
        "desc": "[造字時的最原始字面意思]",
        "example": "[經典文獻出處]：「[原句]」（簡短白話釋義）"
      },
      {
        "level": "層級二：引申義",
        "pos": "[名詞/動詞/形容詞等]",
        "desc": "[引申意義與演變邏輯]",
        "example": "[經典文獻出處]：「[原句]」（簡短白話釋義）"
      }
    ],
    "relations": {
      "lineage_derived": "[血緣節點：分化字/後起本字，如：莫之於暮，請列出 1-4 個相關漢字，以逗號分隔]",
      "lineage_phonetic": "[血緣節點：同族形聲字群，共享此字根的同族字，如：沐、沐，以逗號分隔]",
      "ancient_modern": "[文字節點：古今字/異體字/通假字，以逗號分隔]",
      "classic_compounds": "[社交節點：經典複詞，最常凝固成固定詞彙的字，以逗號分隔]",
      "synonyms_antonyms": "[社交節點：在本義或核心引申義上的對立/同義節點，以逗號分隔]"
    }
  },
  "connections": [
    {
      "target": "[與此字有直接文字演變或字根關係的漢字，例如若是「林」，則可連到「木」]",
      "type": "[關係類型：血緣 / 文字 / 社交]"
    }
  ]
}

【注意事項】
- "connections" 中您可以列出與目標字「${word}」有字族關係的字（如：它的部首偏旁、分化字、同源字等）。這些關聯字即便現在不在已存在列表 [ ${existingWords.join(', ')} ] 中也可以列出。我們會將它們作為未解析節點繪製在關係網中。請列出最關鍵的 2 到 5 個關聯字，不要過多。
- 如果目標字本身是常見姓氏或可作姓氏，務必完整填寫 "surname_info"（不要只寫可作姓氏帶過），並盡量補上《百家姓》收錄說明、常見源流或郡望線索。
- 如果目標字屬於可被放入固定群組的字（例如十二地支、十二長生、姓氏群組等），請補上 "group_info"；若目標本身就是群組標題，也請列出可見成員。
- 確保輸出的 JSON 格式絕對正確，所有的 key 與 string 都要用雙引號包覆。
`;

  let responseText = '';
  const candidateModels = [
    'gemini-3.5-flash',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite'
  ];

  let success = false;
  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      console.log(`🤖 Attempting Gemini analysis with model (fetch): ${modelName}...`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            responseMimeType: 'application/json'
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMsg = errorData.error?.message || `HTTP error! status: ${response.status}`;
        throw new Error(errorMsg);
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error('Empty response or invalid format from Gemini API');
      }

      responseText = text;
      success = true;
      console.log(`✅ Gemini analysis succeeded with model: ${modelName}`);
      break;
    } catch (err) {
      lastError = err;
      console.warn(`⚠️ Model ${modelName} failed:`, err.message);
    }
  }

  if (!success) {
    throw new Error(`All candidate Gemini models failed. Last error: ${lastError ? lastError.message : 'Unknown error'}`);
  }

  // 清理可能存在的 markdown code block 標記
  let cleanJson = responseText.trim();
  if (cleanJson.startsWith('```json')) {
    cleanJson = cleanJson.slice(7);
  }
  if (cleanJson.endsWith('```')) {
    cleanJson = cleanJson.slice(0, -3);
  }
  cleanJson = cleanJson.trim();

  return JSON.parse(cleanJson);
}

// 靜態檔案路由：支援根目錄訪問與 subpath /hanzi 訪問
app.use('/hanzi', express.static(path.join(__dirname, 'public')));
app.use('/', express.static(path.join(__dirname, 'public')));

// API 路由定義
const router = express.Router();

// 取得整個關係圖
router.get('/graph', (req, res) => {
  const db = readDatabase();
  res.json(db);
});

// 分析並新增一個漢字
router.post('/analyze', async (req, res) => {
  const { word } = req.body;
  if (!word || typeof word !== 'string' || word.trim().length !== 1) {
    return res.status(400).json({ error: '請提供單個漢字進行分析。' });
  }

  const targetWord = word.trim();
  const db = readDatabase();

  // 1. 檢查是否已經存在且已被完整解析
  const existingNode = db.nodes.find(n => n.id === targetWord);
  if (existingNode && existingNode.details) {
    return res.json({ success: true, isNew: false, graph: db, target: existingNode });
  }

  if (aiBusy) {
    return res.status(429).json({ error: '系統正在慢速擴充中，請稍後再試。' });
  }

  aiBusy = true;
  try {
    const existingWordList = buildExistingWordList(db);
    console.log(`🤖 Analyzing "${targetWord}" via Gemini API...`);
    const aiResult = await analyzeHanziWithAI(targetWord, existingWordList);
    applyAiResultToDatabase(db, targetWord, aiResult);

    writeDatabase(db);
    res.json({
      success: true,
      isNew: true,
      graph: db,
      target: db.nodes.find(n => n.id === targetWord)
    });

  } catch (error) {
    console.error('Error analyzing Hanzi:', error);
    res.status(500).json({ error: 'AI 分析漢字失敗，請稍後再試。', details: error.message });
  } finally {
    aiBusy = false;
    scheduleAutoCrawl();
  }
});

// 手動更新/指正漢字屬性
router.post('/update', (req, res) => {
  const { id, details } = req.body;
  if (!id || typeof id !== 'string' || id.trim().length !== 1) {
    return res.status(400).json({ error: '請提供有效的單個漢字 ID。' });
  }
  if (!details || typeof details !== 'object') {
    return res.status(400).json({ error: '請提供完整的 details 數據。' });
  }

  const targetWord = id.trim();
  const db = readDatabase();

  const node = db.nodes.find(n => n.id === targetWord);
  if (!node) {
    return res.status(404).json({ error: '找不到該漢字節點。' });
  }

  // 覆寫 details 數據
  node.details = details;
  if (details.label) {
    node.label = details.label;
  }

  // 同步更新 connections 到 edges
  if (details.connections && Array.isArray(details.connections)) {
    // 清除由該漢字發起的舊關聯線 (from === targetWord)
    db.edges = db.edges.filter(e => e.from !== targetWord);

    for (const conn of details.connections) {
      if (!conn.target || conn.target === targetWord) continue;

      // 確保關聯目標節點存在，不存在則新增為未解析節點
      const targetNodeExists = db.nodes.some(n => n.id === conn.target);
      if (!targetNodeExists) {
        db.nodes.push({
          id: conn.target,
          label: conn.target,
          details: null
        });
      }

      // 雙向防重建立邊
      const edgeExists = db.edges.some(
        e => (e.from === targetWord && e.to === conn.target) ||
             (e.from === conn.target && e.to === targetWord)
      );
      if (!edgeExists) {
        db.edges.push({
          from: targetWord,
          to: conn.target,
          type: conn.type || '血緣'
        });
      }
    }
  }

  const success = writeDatabase(db);
  if (success) {
    console.log(`✏️ Manually updated details for "${targetWord}"`);
    res.json({ success: true, graph: db, target: node });
  } else {
    res.status(500).json({ error: '寫入資料庫失敗，請重試。' });
  }
});

// 將 API 路由掛載至 /api 與 /hanzi/api 下，確保 subpath 訪問相容性
app.use('/api', router);
app.use('/hanzi/api', router);

// 啟動伺服器
app.listen(PORT, () => {
  console.log(`🏛️ Hanzi Gene Database server running at http://localhost:${PORT}`);
  console.log(`🌐 Accessible via subpath at http://localhost:${PORT}/hanzi`);
  scheduleAutoCrawl(10000);
});
