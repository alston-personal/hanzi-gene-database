require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;

function buildPrompt(word, existingWords) {
  return `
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
}

async function testFetchPrompt() {
  const prompt = buildPrompt('光', ['蟲', '黃', '簧', '磺', '硫']);
  const modelName = 'gemini-3.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  console.log(`Sending real prompt for '光' to ${modelName}...`);
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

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
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    console.log('Response status:', response.status);
    const data = await response.json();
    console.log('Response JSON keys:', Object.keys(data));
    if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
      console.log('✅ Generated text successfully!');
      console.log(data.candidates[0].content.parts[0].text.substring(0, 200) + '...');
    } else {
      console.log('❌ Failed. Response data:', JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.error('❌ Error during fetch:', err.message);
  }
}

testFetchPrompt();
