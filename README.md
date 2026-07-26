# AI Property CRM Assistant 🏠

香港地產經紀智能 CRM — Expo React Native + Supabase

---

## Sprint 1 完成項目

- ✅ Supabase Database Schema（7張表 + RLS）
- ✅ Expo Router (file-based routing) + TypeScript
- ✅ Supabase Auth（登入/註冊/Session persistence）
- ✅ Auth Guard（未登入自動跳至 login）
- ✅ Bottom Tab Navigation（主頁 / 客戶 / 錄音 / 設定）
- ✅ Zustand Auth Store
- ✅ TypeScript types 配合 DB schema

---

## 安裝所有 Packages

```bash
npm install
```

主要依賴：
| Package | 用途 |
|---|---|
| `expo ~52` | Expo SDK |
| `expo-router ~4` | File-based navigation |
| `@supabase/supabase-js ^2.46` | Supabase client |
| `@react-native-async-storage/async-storage` | Session persistence |
| `zustand ^5` | Auth state management |
| `expo-av ~15` | 錄音（Sprint 2 用） |
| `@expo/vector-icons` | Tab bar icons |

---

## Supabase Dashboard 設定步驟

### 1. 建立 Project
1. 前往 [supabase.com](https://supabase.com) → New Project
2. 選擇最近的 region（建議 Southeast Asia）
3. 記下 **Project URL** 和 **anon public key**

### 2. 執行 Migration
1. 打開 **SQL Editor** → New Query
2. 複製貼上 `supabase/migrations/001_initial_schema.sql` 全部內容
3. 點擊 **Run**
4. 確認左側 Table Editor 出現 7 張表

### 3. 啟用 Email Auth
1. **Authentication → Providers → Email**
2. 確認 **Enable Email Provider** 已開啟
3. 開發階段可關閉 **Confirm email**（方便測試）

### 4. 設定 URL Configuration（Email link 用）
1. **Authentication → URL Configuration**
2. Site URL: `aipropertycrm://` （配合 app.json scheme）

### 5. 取得 API Keys
1. **Settings → API**
2. 複製 **Project URL** 和 **anon / public** key

---

## 本地啟動

```bash
# 1. Clone / 建立專案
cd ai-property-crm

# 2. 安裝依賴
npm install

# 3. 複製環境變數
cp .env.example .env
# 然後填入你的 Supabase URL 和 anon key

# 4. 啟動 Expo
npx expo start

# 5. 在裝置上執行
# iOS Simulator: 按 i
# Android Emulator: 按 a
# 實體機: 掃 QR code（需安裝 Expo Go app）
```

---

## 專案結構

```
ai-property-crm/
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql   ← 所有表 + RLS
├── src/
│   ├── app/
│   │   ├── _layout.tsx              ← Root layout + Auth guard
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   ├── login.tsx
│   │   │   └── register.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx          ← Bottom tab bar
│   │   │   ├── index.tsx            ← Dashboard
│   │   │   ├── clients.tsx          ← 客戶列表
│   │   │   ├── record.tsx           ← 錄音
│   │   │   └── settings.tsx         ← 設定
│   │   └── clients/
│   │       └── [id].tsx             ← 客戶詳情
│   ├── components/                  ← Sprint 2+ 共用組件
│   ├── stores/
│   │   └── authStore.ts             ← Zustand auth state
│   ├── hooks/
│   │   └── useAuthBootstrap.ts      ← Session restore hook
│   ├── lib/
│   │   └── supabase.ts              ← Supabase client
│   └── types/
│       ├── client.ts                ← Client / User types
│       ├── interaction.ts           ← Interaction types
│       └── database.ts              ← Supabase DB types stub
├── app.json
├── babel.config.js
├── package.json
├── tsconfig.json
└── .env.example
```

---

## Sprint 2 預備

架構已預留以下擴展空間：

| 功能 | 預留位置 |
|---|---|
| 錄音 | `expo-av` 已安裝，`record.tsx` 已建立 |
| 音頻上傳 | `interactions.audio_url` 欄位 |
| Whisper 轉文字 | `interactions.raw_transcript` |
| GPT 抽取 | `interactions.extracted_fields JSONB` |
| AI 評分 | `clients.ai_score` + `clients.ai_summary` |
| 自動 follow-up | `follow_ups` 表 + `clients.follow_up_at` |
| 訊息生成 | `generated_messages` 表 |
