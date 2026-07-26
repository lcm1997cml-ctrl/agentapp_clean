# Sprint 2 — Deploy & Test Guide

## 1. 安裝 Supabase CLI

```bash
# macOS
brew install supabase/tap/supabase

# 或用 npm
npm install -g supabase
```

---

## 2. 執行 Storage Migration

Supabase Dashboard → SQL Editor → 貼上 `supabase/migrations/002_audio_storage.sql` → Run

---

## 3. 設定 Edge Function Secrets

```bash
# Link 到你的 Supabase project
supabase link --project-ref YOUR_PROJECT_ID

# 設定 OpenAI key
supabase secrets set OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxx

# 確認已設定
supabase secrets list
```

---

## 4. Deploy Edge Function

```bash
# Deploy process-recording function
supabase functions deploy process-recording --no-verify-jwt

# 確認已 deploy
supabase functions list
```

---

## 5. 本地測試（不用開App）

### 5a. 啟動本地 Supabase + Edge Function server

```bash
# Terminal 1 — 啟動本地 Supabase
supabase start

# Terminal 2 — 啟動 Edge Functions locally
supabase functions serve process-recording --env-file .env.local
```

建立 `.env.local`：
```
OPENAI_API_KEY=sk-proj-xxxxxxxxxx
SUPABASE_URL=http://localhost:54321
SUPABASE_SERVICE_ROLE_KEY=your-local-service-role-key  # from supabase start output
```

### 5b. 先上傳測試音頻到 Storage

```bash
# 上傳一個測試 m4a 到 Storage（用 CLI 或 Dashboard）
# Dashboard: Storage → audio bucket → Upload file
# 放在 test-user-id/test.m4a
```

---

## 6. Curl 測試指令

### 測試 process-recording（本地）

```bash
curl -X POST http://localhost:54321/functions/v1/process-recording \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -d '{
    "audio_url": "test-user-id/test.m4a",
    "user_id": "YOUR_TEST_USER_UUID"
  }'
```

### 測試 process-recording（Production）

```bash
curl -X POST https://YOUR_PROJECT_ID.supabase.co/functions/v1/process-recording \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -d '{
    "audio_url": "YOUR_USER_ID/recording.m4a",
    "user_id": "YOUR_USER_UUID",
    "client_id": "OPTIONAL_EXISTING_CLIENT_UUID"
  }'
```

### 預期回應（成功）

```json
{
  "client_id": "uuid-xxx",
  "is_new_client": true,
  "extracted": {
    "full_name": "陳大文",
    "phone": "91234567",
    "intent": "buy",
    "budget_min": 5000000,
    "budget_max": 8000000,
    "preferred_regions": ["沙田", "馬鞍山"],
    "school_network_priority": true,
    "tags": ["首置", "校網優先", "急買"],
    "follow_up_days": 7,
    "summary": "首次置業客戶，預算500萬至800萬，沙田馬鞍山一帶，校網係主要考慮因素，下星期跟進。"
  },
  "transcript": "你好，我係陳大文，想睇下沙田..."
}
```

### 測試 GPT extraction（純文字，跳過 Whisper）

可以用以下 script 直接測試 extraction 邏輯：

```bash
# 直接 mock 一個 transcript 測試 GPT 抽取
curl -X POST https://YOUR_PROJECT_ID.supabase.co/functions/v1/process-recording \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -d '{
    "audio_url": "test/silent.m4a",
    "user_id": "YOUR_USER_UUID"
  }'
```

---

## 7. 查看 Edge Function Logs

```bash
# 本地
supabase functions logs process-recording

# Production（實時）
supabase functions logs process-recording --project-ref YOUR_PROJECT_ID --scroll
```

---

## 8. 常見問題

### `OPENAI_API_KEY is not set`
→ 執行 `supabase secrets set OPENAI_API_KEY=...` 然後 re-deploy

### Storage 403 / Object not found
→ 確認 audio bucket 已建立，RLS policy 已設定，路徑格式為 `user_id/filename.m4a`

### Whisper timeout
→ 音頻太長（>5分鐘）或網絡慢。考慮分段錄音或增加 timeout 值

### GPT 回傳非 JSON
→ `extractors.ts` 會自動 strip markdown fences + 優雅降級，不會 crash

### iOS 錄音沒聲音
→ 確認 `app.json` 有 `microphonePermission`，模擬器不支援麥克風（用實機測試）
