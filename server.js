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
    "first_record": "[指出該字在傳世經典如《詩經》、《尚書》、《左傳》等中最古老的記載與原句，並附白話釋義]",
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
- 確保輸出的 JSON 格式絕對正確，所有的 key 與 string 都要用雙引號包覆。
`;

  let responseText = '';
  // 嘗試使用 gemini-2.5-flash，若失敗則使用 gemini-1.5-flash
  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    });
    responseText = result.response.text();
  } catch (err) {
    console.warn('⚠️ gemini-2.5-flash failed, falling back to gemini-1.5-flash:', err.message);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    });
    responseText = result.response.text();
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

  try {
    const existingWordList = db.nodes.filter(n => n.details).map(n => n.id);
    console.log(`🤖 Analyzing "${targetWord}" via Gemini API...`);
    const aiResult = await analyzeHanziWithAI(targetWord, existingWordList);
    
    // 2. 將新解析出的節點資料合併到資料庫
    // 如果原先是未解析節點，則填寫 details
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

    // 3. 處理關聯節點與邊
    if (aiResult.connections && Array.isArray(aiResult.connections)) {
      for (const conn of aiResult.connections) {
        if (!conn.target || conn.target === targetWord) continue;

        // 確保關聯的目標節點存在，如果不存在，建立為「未解析節點」
        const targetNodeExists = db.nodes.some(n => n.id === conn.target);
        if (!targetNodeExists) {
          db.nodes.push({
            id: conn.target,
            label: conn.target,
            details: null // 代表未解析
          });
        }

        // 建立雙向或單向的邊，防重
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
  }
});

// 將 API 路由掛載至 /api 與 /hanzi/api 下，確保 subpath 訪問相容性
app.use('/api', router);
app.use('/hanzi/api', router);

// 啟動伺服器
app.listen(PORT, () => {
  console.log(`🏛️ Hanzi Gene Database server running at http://localhost:${PORT}`);
  console.log(`🌐 Accessible via subpath at http://localhost:${PORT}/hanzi`);
});
