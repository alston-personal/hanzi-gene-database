# 漢字基因庫知識圖譜 (Hanzi Gene Knowledge Graph) 標準化數據結構

## 1. 核心實體定義 (Core Entities)

### 1.1 基因單元 (Gene Unit / Grapheme)
- **ID**: `gene_id` (唯一標識符)
- **屬性**:
    - `glyph`: 字形 (SVG/Unicode)
    - `type`: 類型 (偏旁, 部件, 單獨字, 或是基元)
    - `stroke_count`: 筆畫數
    - `meaning_seed`: 核心意義 (基因種子)
    - `evolution_stage`: 進化階段 (甲骨文 $\rightarrow$ 金文 $\rightarrow$ 小篆 $\rightarrow$ 隸書 $\rightarrow$ 楷書)

### 1.2 漢字個體 (Character Individual)
- **ID**: `char_id` (Unicode)
- **屬性**:
    - `pinyin`: 拼音
    - `meaning`: 綜合義項
    - `structure_type`: 結構類型 (左右, 上下, 環抱, 獨體)
    - `frequency`: 使用頻率

### 1.3 語義域 (Semantic Domain)
- **ID**: `domain_id`
- **屬性**:
    - `label`: 領域名稱 (如：水域, 植物, 情感)
    - `hierarchy`: 層級 (大類 $\rightarrow$ 子類)

## 2. 關係網絡定義 (Relationship Network)

### 2.1 結構關係 (Structural Relations)
- `COMPOSED_OF(Character, GeneUnit)`: 漢字由該基因單元組成。
- `DERIVED_FROM(GeneUnit, GeneUnit)`: 基因單元由另一單元演變/衍生而來。
- `SITS_AT(GeneUnit, Position)`: 基因單元在漢字中的位置 (左, 右, 上, 下, 外, 內)。

### 2.2 語義關係 (Semantic Relations)
- `CONTRIBUTES_TO(GeneUnit, SemanticDomain)`: 基因單元對漢字語義的貢獻。
- `SYNONYM_OF(Character, Character)`: 同義關係。
- `ANTONYM_OF(Character, Character)`: 反義關係。

### 2.3 演化關係 (Evolutionary Relations)
- `EVOLVED_FROM(Glyph_V2, Glyph_V1)`: 字形演化路徑。
- `SIMPLIFIED_TO(Traditional_Char, Simplified_Char)`: 繁簡轉換關係。

## 3. 數據格式標準 (Data Format)
- **存儲格式**: JSON-LD (Linked Data) 或 RDF (Resource Description Framework)。
- **命名空間**: `http://hanzi-gene.org/schema/`
