# Lexicon Press · 多語打字與詞彙訓練器

以「辭典印刷美學（Lexicon Press × Lichen Warm Precision）」設計的純前端多語打字與詞彙記憶應用。涵蓋**英文（常用 10,000 詞）、粵語、韓文、韓文文法、西班牙文、日文（文法）、日文詞彙、中文**八大語言插件（共 45,406 個詞條與文法項目），採用統一的語言插件架構、7 層意象拆詞工坊、SM-2-lite 間隔重複系統（SRS）與雙主題介面（淺色暖紙／深色炭墨）。所有學習進度儲存於瀏覽器 `localStorage`（v2 Schema，支援 JSON 備份匯出／匯入與合併），免帳號、無後端依賴。

線上站點：GitHub Pages（`https://<user>.github.io/typing-trainer/`）

## 快速開始與品質檢查

```bash
npm install
npm run dev     # 啟動本地開發伺服器，http://localhost:5173/typing-trainer/
npm run check   # 完整品質驗證：npm run lint && npm test && npm run build
npm run lint    # oxlint 靜態檢查
npm test        # Vitest 單元測試（tests/**/*.test.ts）
npm run build   # TypeScript 嚴格編譯 + Vite 生產建置（dist/）
npm run preview # 預覽生產建置
```

## 核心功能

- **八大語言完整詞庫（共 45,406 條）**：各語言採動態延遲載入（Lazy Chunks），首頁僅載入輕量 `meta.ts`。
- **英文常用 10,000 詞模組（1,000 課）**：保留 20 個核心意象動詞於第 1–2 課（附手繪 7 層拆詞卡），其後依當代語料庫與 BNC 綜合詞頻排列 9,980 個最常用詞，分為 6 個詞頻語意單元，附 IPA 音標、OpenCC 繁中臺灣用語釋義、英文核心定義、Oxford/Collins/考試級別微標與 7,600+ 條詞形變化筆記。
- **7 層意象拆詞工坊（`#/:lang/cards`）**：
  - 內建英文 20 個核心意象動詞與跨語言 23 張精選示範拆詞卡（手繪感極簡線條 SVG ＋ 原始畫面 ＋ 詞源 ＋ 朱紅下底線參照詞對比 ＋ 生活填空 ＋ 一語道破），其餘詞條皆支援自動降級合成與一鍵升級。
  - **互動打字填空 × SRS 閉環**：生活填空可切換為行內即時打字過關（複用各語言插件判定引擎）或純閱讀模式，完成後直接連動現有 SM-2-lite 熟練度與每日目標。
  - **擴充詞卡與高解析度 PNG 長圖匯出**：內建專屬繁中 AI Prompt 範本、SVG 安全白名單淨化與 JSON 匯入，並支援離線純 Canvas 匯出 2× Retina PNG 精印長圖。
- **日文詞彙模組（10,311 詞）**：自 JLPT N5–N1 詞表加 JMdict 常用詞補充建構，每詞附假名讀音、自動推導的羅馬音打字目標、繁中詞義、日中對照例句與中文化詞性標籤，並按 N5→N1→補充分為六個語意單元。
- **三種練習鷹架模式與 60 秒衝刺**：
  - **引導（Guided）**：即時顯示注音／拆解、互動鍵盤亮燈與 `PhonemeRibbon` 進度對齊（絕不於 placeholder 洩露答案）。
  - **回憶（Recall）**：隱藏注音與按鍵拆解，鍛鍊主動提取能力。
  - **聽寫（Dictation）**：語音優先，隱藏詞頭與注音，完成作答或主動揭示後方顯示完整詞條。
  - **60 秒衝刺模式（Sprint）**：限時 60 秒連續計分衝刺，即時追蹤答對詞數與 WPM，並支援按 `Alt+→` 快速略過卡關詞條。
- **SM-2-lite 間隔重複（SRS）**：將打字練習與翻牌複習整合至同一熟練度模型（0 未學 → 1 學習中 → 2 熟悉 → 3 已精熟），自動排程到期複習並跨語言彙整於首頁儀表板。
- **四分頁語言工作區（Hash Router 同步）**：
  - **課程與進度**：依語意分級（JLPT N5–N1、HSK 1–7、詞頻階梯）瀏覽課程、查看最弱前 5 詞，並支援順序／隨機練習與 60 秒衝刺入口。
  - **複習工坊**：整合 SRS 到期／錯詞／收藏直打牌組、3D 翻轉閃卡、同級別四選一測驗與單詞本。
  - **辭典**：支援 `useDeferredValue` 即時搜尋詞頭、讀音、釋義、當前輸入方案鍵碼（如小鶴雙拼編碼）與語言對比註記，一鍵「練此詞」。
  - **音系與鍵盤**：互動式鍵盤檢視器、完整鍵位參考圖、重音指南、認鍵記憶閃卡與**認鍵實戰操練（Keymap Drill）**。
- **全域與練習快捷鍵**：支援 `?` 開啟快捷鍵一覽、`Ctrl+,`（或 `⌘+,`）開啟設定、`/` 快速聚焦辭典搜尋，以及練習中 `Alt+→` 略過詞條、語音重播與顯示答案等無滑鼠操作。
- **四分頁設定與 Web Audio 音效**：設定視窗分為外觀、練習、音效與資料四分頁，內建免外部音檔的 Web Audio 合成按鍵與正誤回饋音效；資料層採 `typing-trainer:v2` 無損遷移舊版 v1 資料，並支援 JSON 備份匯出／驗證／合併。
- **PWA 離線安裝**：提供 Web App Manifest 與輕量 Service Worker（`lexicon-press-v1`），支援桌面與行動端加入主畫面獨立啟動，並快取核心介面與靜態資源以便離線練習。

## 八大語言插件特性

| 語言 | 詞庫規模 | 語意分級 | 輸入與判定特色 | 專屬語言學輔助 |
| --- | --- | --- | --- | --- |
| **英文** (`en-US`) | **10,000 詞 / 1,000 課** | 核心意象 20 + 詞頻 5 階 | 標準 QWERTY 直打（忽略大小寫）；即時前綴與下一鍵提示 | 20 張精選手繪 7 層拆詞卡、97.2% IPA 音標、Oxford 3000 / Collins 標記、7,608 條屈折詞形變化筆記 |
| **粵語** (`zh-HK`) | 6,000 詞 / 600 課 | 詞頻 4 階 | SGPB 雙拼；支援**無調**與**九聲帶調（1–9，含 7/8/9 入聲）** | 互動式雙拼鍵盤、完整鍵位圖、26 張聲／韻／簡碼記憶卡與認鍵操練 |
| **韓文** (`ko-KR`) | 6,000 詞 / 600 課 | 詞頻 4 階 | 標準 **26 鍵 KS X 5002 두벌식**；內建 `HangulAutomaton` 直打與系統輸入法，支援**免按 Enter 自動判定過關** | 複合元音與複合韻尾物理鍵位拆解、21 種詞性繁中對照與認鍵操練 |
| **韓文文法** (`ko-KR`) | **551 條 / 56 課** | TOPIK 1·2 / 3·4 / 5·6 + 補充 | 2-bulsik 直打與系統輸入法；**自動支援陰陽母音多變體（如 `아서/어서`）與寬鬆空白判定** | 實際連音發音（如 `김에 → 기메`）、韓日對照釋義、289 條近義文法、接續規則、同形異義 `senseTag` 消歧與 4 張精選 7 層拆詞卡 |
| **西班牙文** (`es-ES`) | 6,000 詞 / 600 課 | 詞頻 4 階 | **寬鬆模式**（免重音並提示正確正字法）與**嚴格模式**切換 | 快捷重音輸入列、自動偵測全庫 37 組重音最小對立對（如 `tú/tu`、`sí/si`） |
| **日文（文法）** (`ja-JP`) | 544 條 / 55 課 | JLPT N5–N1 | 多系統羅馬音（平邦式、訓令式／IME、促音 `xtu/ltu`、撥音 `nn`、助詞 `wo/o`）與直接假名輸入 | 17 組同形文法 `senseTag` 消歧、完整呈現 500 條日韓對比（`koNote`）與 132 條用法備註 |
| **日文詞彙** (`ja-JP`) | **10,311 詞 / 1,032 課** | JLPT N5–N1 + 補充（未分級） | 由假名自動推導 Hepburn 羅馬音作為打字目標；相容訓令式／IME（`si`/`ti`/`tu`/`hu`/`zya`…）、促音 `xtu/ltu`、撥音 `n`/`nn`/`n'`，亦可**直接輸入假名** | 詞性代碼中文化（如 `v5u` → 五段動詞（ウ行））、同形詞 `senseTag` 消歧、每詞附日中對照例句、26 張五十音記憶卡 |
| **中文** (`zh-CN`) | 6,000 詞 / 600 課 | HSK 1–7 | 支援**全拼**與**四種主流雙拼（小鶴 Flypy／自然碼 ZRM／微軟 MSPY／搜狗 Sogou）**，並可切換**無聲調**或**數字聲調（1–4）** | 動態雙拼互動鍵盤與鍵位對照、23 聲母 + 24 韻母檢索表、雙拼鍵碼辭典搜尋與認鍵操練 |

## 專案架構

```text
src/
  core/                  # 領域型別、SRS 排程、v2 持久化與遷移、Hash Router、Hangul 自動機、語音合成
  state/appStore.tsx     # 全域狀態 Context（進度、SRS、偏好、每日目標與活動紀錄）
  hooks/
    usePractice.ts       # 純函式 practiceReducer 與練習流程控制（WPM、錯詞、計時器安全清理）
    useVisualViewport.ts # 行動端軟鍵盤高度追蹤（--vv / --vv-compact）
  languages/
    meta.ts              # 輕量靜態語言中繼資料（首頁零詞庫負擔）
    index.ts             # 延遲載入插件註冊表
    cantonese/ korean/ spanish/ japanese/ japanese-vocab/ chinese/
  components/            # Lexicon Press 編輯排版介面、互動鍵盤、音素進度帶、複習工坊、設定備份視窗
  lib/scriptFont.ts      # 依 BCP-47 標籤選 CJK 字體堆疊（避免日文假名被中文字體渲染）
  data/                  # 六大語言原始詞庫 JSON（verbatim 保留，請勿直接修改）
tests/                   # Vitest 單元測試（6 大語言插件 + 核心 SRS/Storage/Router/Reducer）
```

## 英文詞彙資料來源與授權

`src/data/english-words.json` 由 `scripts/build-english-vocab.py` 建置，共 10,000 條（核心意象 20 詞 + 當代／BNC 雙語料庫綜合詞頻前 9,980 詞）：

- [ECDICT](https://github.com/skywind3000/ECDICT)（MIT License）— 雙語釋義、IPA 音標、Oxford 3000、Collins 星級、BNC／當代詞頻與詞形變化
- [OpenCC](https://github.com/BYVoid/OpenCC)（Apache 2.0）— 簡體釋義轉換至繁體中文（臺灣異體字與慣用語）

## 日文詞彙資料來源與授權

`src/data/japanese-vocab.json` 由 `JLPT_10311词_中日例句版.xlsx` 轉換而成，10,311 條，分為 N5 674 / N4 630 / N3 1,659 / N2 1,778 / N1 3,070 / 補充（未分級）2,500。上游來源：

- [OpenJLPT](https://github.com/evanclan/OpenJLPT)（CC BY-SA 4.0）— 原 7,811 條等級、詞形、假名、詞性、英文釋義
- [Jonathan Waller JLPT 詞表](https://www.tanos.co.uk/jlpt/)（CC BY）— 等級與英文釋義上游來源
- [JMdict / EDRDG](https://www.edrdg.org/jmdict/j_jmdict.html)（CC BY-SA 4.0）— 補充 2,500 條常用詞
- [Tatoeba](https://tatoeba.org)（CC BY 2.0 FR）— 語料例句
- [Japanese-Chinese-thesaurus](https://github.com/lxl66566/Japanese-Chinese-thesaurus) — 日中詞庫

**品質限制**：例句中文主要為機器翻譯，未經逐條人工審校；「補充（未分級）」並無可靠 JLPT 分級依據，不應視為考綱。本衍生資料依 CC BY-SA 4.0 發布。

打字目標（`r` 欄）由假名經 `kana_to_romaji` 規則自動推導，非人工標注，因此讀音以假名為準；同形詞以 `senseTag`（單元 + 假名）消歧。

## 必須守住的兩項硬教訓（請勿迴歸）

1. **行動端練習區必須完整容納於軟鍵盤上方**：`useVisualViewport` 監聽 `window.visualViewport` 並寫入 `--vv` CSS 變數；當視窗高度緊湊（如軟鍵盤彈出至 ~460px）時自動啟用精簡卡片模式，確保詞頭、輸入框與按鍵提示零裁切且無水平捲動。
2. **每換一詞強制重新掛載 `<input>` 防止 IME 殘留**：`PracticeScreen` 的輸入框以 `key={`${plugin.id}:${level ?? 'deck'}:${sessionId}:${session.index}`}` 強制 React 在換詞時 remount，杜絕韓文／日文／中文輸入法組字緩衝區跨詞洩漏造成的誤判。

## 部署

透過 `.github/workflows/deploy.yml` 於推送至 `main` 分支時自動執行建置並部署至 GitHub Pages。若專案倉庫名稱變更，請同步調整 `vite.config.ts` 中的 `base` 路徑。
