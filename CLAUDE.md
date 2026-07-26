# CLAUDE.md — AI Property CRM Assistant

> 給 Claude Code 的工作手冊。每次啟動自動讀取。直接照做，不要猜測。

---

## 1. 產品定位

**這不是一個 CRM。**

這是一位 AI Assistant。一位會記住每一位客戶、理解每一段對話、知道客戶人生故事、並主動協助地產經紀成交的私人助理。

**正確定位：AI Relationship Intelligence Platform**

CRM 只是其中一個功能。

核心問題：香港地產經紀每天接觸大量客戶，無法記住每個人的故事、偏好、家庭狀況、財務情況。解法：經紀錄音 → AI 自動轉錄（Whisper）→ GPT-4o 深度理解 → 持續更新每位客戶的 Memory Graph → 主動提醒跟進 → 協助成交。

**唯一優先目標**：讓經紀永遠不需要手動輸入客戶資料，同時擁有一個對每位客戶持續加深理解的 AI 助理。

---

## 2. AI 的角色定義

AI 不只是整理資料。AI 是一位一直跟著經紀的私人助理。

每次經紀見客、打電話、WhatsApp、睇樓、開會，AI 都應該**理解內容**，而不是只記錄內容。

AI 必須做到五層能力：

- **記住（Remember）**：每位客戶的完整故事，跨越所有互動，永久累積
- **理解（Understand）**：對話背後的意思，而不只是文字表面
- **推理（Reason）**：從已知事實推論客戶的真實需求、障礙、成交機會
- **建議（Suggest）**：主動提出下一步行動、跟進訊息、睇樓安排
- **主動提醒（Proactively Alert）**：在經紀沒主動問的情況下，自動發現重要資訊

AI 應該像一位 Sales Manager，而不是一個 Database。

---

## 3. Customer Memory Graph（核心架構）

每位客戶擁有一個持續成長的 Memory Graph。這不是 Database，而是一個會不斷更新的 Knowledge Graph。

```
Customer
  ├── Identity（身份）
  │     姓名、電話、電郵、職業、年齡
  │
  ├── Family（家庭）
  │     配偶、子女、父母、家庭角色、決策者
  │
  ├── Property Journey（置業旅程）
  │     首置 / 換樓 / 投資 / 放盤 / 租樓
  │
  ├── Financial Situation（財務）
  │     收入、首期、預算（min/max）、銀行、按揭狀況
  │
  ├── Preferences（偏好）
  │     地區、校網、景觀、樓齡、發展商、裝修
  │
  ├── Life Events（人生事件）
  │     結婚、生小朋友、升學、加薪、轉工、創業、移民、退休
  │
  ├── Relationship Memory（關係記憶）
  │     最重視什麼、最擔心什麼、決策者是誰
  │     容易因什麼猶豫、哪些事令他開心、哪些事令他拒絕
  │
  └── Timeline（時間線）
        所有互動按時序排列，形成完整的置業旅程故事
```

### 關係記憶範例（必須儲存的 Memory，不是 Notes）

```
「太太比先生更有決定權。」
「非常重視校網，優先考慮沙田第一校網。」
「希望農曆年前完成交易，有心理死線。」
「上次因為樓層太低而拒絕，不接受低於15樓。」
```

### 長期記憶原則

AI 必須一直累積記憶，不可只依賴最新一次對話。

```
第一次錄音（6個月前）：「客戶有一個兒子，讀幼稚園。」
最新錄音：「兒子升小學了。」

正確處理：更新同一個 fact，記錄變化，加入 life event。
錯誤處理：新增一個獨立 note，忽略關聯。
```

如果資料互相衝突，AI 應保留歷史版本，不要直接覆蓋。

---

## 4. Conversation Memory（每次錄音的 7 個輸出）

每次錄音，AI 不應只產生 Transcript。AI 必須同時建立以下 7 個輸出，全部寫入 DB：

```
1. interactions.raw_transcript      — Whisper 原始轉錄文字
2. interactions.ai_summary          — 對話摘要（2-3 句，重點說明發生了什麼）
3. interactions.extracted_fields    — JSONB，本次對話新增或更新的所有 ExtractedClientFields
4. clients.*                        — 自動 UPSERT 所有更新的客戶欄位（保留歷史，不覆蓋衝突）
5. client_tags                      — AI 新增標籤（保留舊標籤，不覆蓋）
6. clients.ai_score + ai_summary    — 更新成交可能性評分（0-100）和一句話摘要
7. follow_ups                       — 插入一筆 AI 建議的跟進任務（due_at = NOW() + follow_up_days）
```

### 每次對話額外分析（寫入 extracted_fields）

除了結構化資料，每次對話必須分析：

- **New Facts** — 本次對話新增的客戶事實
- **Changed Facts** — 本次對話更新的既有事實（附上舊值）
- **Possible Opportunities** — AI 觀察到的成交機會
- **Possible Risks** — AI 觀察到的成交障礙
- **Next Follow-up** — 建議下一步行動
- **AI Confidence** — AI 對自身分析的信心度（高 / 中 / 低）

---

## 5. AI 主動洞察（Insight Engine）

AI 應主動提出，而不是等待查詢。

### 主動提醒範例

```
「客戶已經 14 天沒有聯絡，建議主動跟進。」
「客戶租約還有 45 天到期，是換樓的好時機。」
「客戶最近兩次對話都提及校網，這是核心考慮因素。」
「建議本週安排睇樓，客戶已表示急於決定。」
```

### AI Scoring（成交可能性）

- `ai_score` 0-100 代表成交可能性
- 評分邏輯放在 `supabase/functions/process-recording/prompts.ts`
- 評分依據：預算明確度、時間急迫性、決策能力、偏好具體程度、歷史互動深度

### Facts vs Inference（必須區分）

AI 必須清楚標示：

```
事實（Fact）：客戶說「預算 600 萬至 800 萬」。
推論（Inference）：根據職業和預算，估計首期約 160 萬。
```

不可混淆。Inference 必須標示信心度。

---

## 6. 見客模式（Meeting Mode）

每次見客前，AI 自動生成 30 秒簡報，包含：

- 客戶背景（3 句話）
- 最近互動（上次見面說了什麼）
- 重要事件（近期有什麼變化）
- 注意事項（地雷、敏感話題）
- 建議話題（可以主動提的話題）
- 建議行動（今次見面的目標）

---

## 7. 技術棧（版本已鎖定，不可自行升級）

```
Expo SDK       ~54.0.0
expo-router    ~6.0.0
React Native   0.81.4
React          19.1.0
Supabase JS    ^2.46.1
Zustand        ^5.0.1
expo-av        ~15.0.0
TypeScript     ~5.9.2
```

- **Backend**: Supabase（Postgres + Auth + Storage + Edge Functions）
- **AI**: OpenAI Whisper（語音轉文字）+ GPT-4o（深度理解與抽取）
- **Edge Function runtime**: Deno（不是 Node.js）
- **Routing**: expo-router file-based，root 在 `src/`（`app.json` 已設定 `"root": "src"`）

---

## 8. 專案結構

```
agentapp/
├── src/
│   ├── app/                        ← expo-router pages
│   │   ├── _layout.tsx             ← Root layout + Auth guard
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx         ← Bottom tab bar
│   │   │   ├── index.tsx           ← Dashboard
│   │   │   ├── clients.tsx         ← 客戶列表
│   │   │   ├── record.tsx          ← 錄音 (Sprint 2)
│   │   │   └── settings.tsx
│   │   └── clients/
│   │       └── [id].tsx            ← 客戶詳情
│   ├── components/
│   │   └── ai/
│   │       ├── RecordButton.tsx    ← 錄音按鈕 UI (Sprint 2)
│   │       └── TranscriptPreview.tsx ← AI 結果預覽 (Sprint 2)
│   ├── hooks/
│   │   ├── useAuthBootstrap.ts     ← Session restore
│   │   └── useRecording.ts         ← 錄音邏輯 (Sprint 2)
│   ├── lib/
│   │   └── supabase.ts             ← Supabase client
│   ├── stores/
│   │   └── authStore.ts            ← Zustand auth state
│   └── types/
│       ├── client.ts               ← Client / User types + STAGE_LABELS
│       ├── interaction.ts          ← Interaction types
│       ├── database.ts             ← Supabase DB types (auto-gen stub)
│       └── recording.ts            ← ExtractedClientFields + FIELD_LABELS
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql  ← 7 tables + RLS (Sprint 1)
│   │   └── 002_audio_storage.sql   ← Storage bucket + policies (Sprint 2)
│   └── functions/
│       └── process-recording/      ← Deno Edge Function (Sprint 2)
│           ├── index.ts            ← Entry point
│           ├── openai.ts           ← Whisper + GPT-4o calls
│           ├── prompts.ts          ← System prompts
│           ├── extractors.ts       ← Parse + validate GPT output
│           └── recording.ts        ← Types (mirrors src/types/recording.ts)
├── app.json
├── package.json
├── tsconfig.json                   ← baseUrl: ".", paths: @/* → src/*
└── .env.example
```

---

## 9. Sprint 計劃（每個 Sprint 只做一件事）

| Sprint | 核心功能 | 狀態 |
|--------|----------|------|
| Sprint 1 | Auth + Navigation + DB Schema (7 tables) | ✅ 完成 |
| Sprint 2 | 錄音 + Whisper 轉錄 + GPT-4o 抽取 + Edge Function | ✅ 完成 |
| Sprint 3 | 客戶列表 UI（真實資料 + 搜尋 + 排序） | 待做 |
| Sprint 4 | 客戶詳情頁（Memory Graph 完整 profile + 時間線） | 待做 |
| Sprint 5 | Dashboard（今日跟進 + AI 評分排行 + 主動提醒） | 待做 |
| Sprint 6 | WhatsApp 訊息生成 + 一鍵複製 | 待做 |
| Sprint 7 | 見客模式（Meeting Mode — 30秒簡報） | 待做 |
| Sprint 8 | Push Notifications（跟進提醒） | 待做 |

**規則**：不可以在一個 Sprint 裡偷做下一個 Sprint 的功能。先完成、先測試、才推進。

---

## 10. 技術守則

### 版本管理（最重要）

Claude 不可自行決定任何 Framework 或 Package 版本。

修改 `package.json` 前，必須：
1. 先查閱官方文件
2. 使用官方推薦版本
3. 驗證版本彼此相容
4. 不可假設最新版本
5. 不可自行猜測不存在的版本號

expo 版本升級必須用 `npx expo install`，不要用 `npm install`。

### Import 路徑

- 絕對路徑用 `@/` prefix（對應 `src/`），例如 `@/lib/supabase`
- 相對路徑只在同一 directory 層級使用
- Edge Function（Deno）用 `npm:` prefix，例如 `import OpenAI from 'npm:openai'`

### TypeScript

- `strict: true`，不允許 `any`（除非絕對必要，加 comment 說明）
- DB 操作必須用 `Database` type（`src/types/database.ts`）
- API response 必須 parse + validate（參考 `extractors.ts` 的 graceful degradation 模式）

### Supabase

- 所有 DB 操作必須過 RLS，不可繞過
- `supabase.auth.getUser()` 取得 user，不要相信 client-side JWT payload
- Storage path 格式：`{user_id}/{filename}.m4a`（必須嚴格遵守 RLS policy）
- Edge Function 用 `SUPABASE_SERVICE_ROLE_KEY`（server-side only，不可 expose 給 client）

### React Native / Expo

- 所有 UI 必須支援 iOS（Android 次要）
- 錄音功能只可在實機測試，模擬器沒有麥克風
- `SafeAreaView` 必須包住所有 screen root
- 顏色：主色 `#2563EB`（藍），危險 `#EF4444`（紅），背景 `#F8FAFC`

### 錯誤處理

- 所有 async 操作必須有 try/catch
- 網絡錯誤不可 crash app，必須顯示用戶看得懂的錯誤訊息（繁體中文）
- GPT 輸出不穩定，`extractors.ts` 的 graceful degradation 邏輯不可刪除

---

## 11. 環境變數

```bash
# Client-side（EXPO_PUBLIC_ prefix，build 時 bundle 進去）
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=

# Server-side only（Supabase Edge Function secrets，不可放進 app）
OPENAI_API_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # 自動注入，不需手動設
```

- `.env` 已在 `.gitignore`，永遠不 commit
- `.env.example` 放 key names，不放值

---

## 12. Edge Function — process-recording 流程

```
Client → [1] Upload audio to Storage (user_id/filename.m4a)
       → [2] Call process-recording Edge Function with { audio_url, user_id, client_id? }

Edge Function:
  [3]  Download audio from Storage (service role)
  [4]  Send to Whisper API → raw_transcript
  [5]  Send transcript to GPT-4o with system prompt → JSON ExtractedClientFields
  [6]  Validate + parse GPT output (extractors.ts)
  [7]  UPSERT client record (create new if no client_id)
  [8]  Insert interaction record (transcript + extracted_fields)
  [9]  Upsert client_tags (AI tags，保留舊 tags)
  [10] Insert follow_up record
  [11] Return { client_id, is_new_client, extracted, transcript }
```

---

## 13. 每個功能決策的最高原則

1. **零手動輸入**：如果功能讓經紀需要手動輸入資料，重新設計
2. **香港語境**：所有 UI 文字用繁體中文，地區名稱用香港叫法（沙田、不是「Sha Tin District」）
3. **速度優先**：經紀在見客後馬上錄音，UX 必須 < 3 步完成一次錄音
4. **AI 可錯，系統不可 crash**：AI 輸出不穩定，永遠做 graceful degradation
5. **Data owned by agent**：RLS 嚴格執行，一個經紀永遠看不到另一個人的客戶
6. **節省時間**：所有設計決策都應以「節省經紀時間、提升客戶關係、增加成交機率」為最高原則
7. **Memory over Storage**：AI 應累積對客戶的理解，而不是只儲存資料

---

## 14. 本地啟動

```bash
# 安裝依賴
npm install --legacy-peer-deps

# 設定 env
cp .env.example .env
# 填入 EXPO_PUBLIC_SUPABASE_URL 和 EXPO_PUBLIC_SUPABASE_ANON_KEY

# 啟動
npx expo start

# iOS: 按 i  |  Android: 按 a  |  實機: 掃 QR (需 Expo Go app)
```

Sprint 2 Edge Function 部署見 `SPRINT2_DEPLOY.md`。
