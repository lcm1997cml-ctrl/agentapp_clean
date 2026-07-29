// ============================================================
// Shared OpenAI helpers for Supabase Edge Functions (Deno)
// Supports both OpenAI and OpenRouter (auto-detected from key)
// ============================================================

// ── Provider auto-detection ───────────────────────────────────

interface ProviderConfig {
  baseUrl: string;
  chatModel: string;
}

function getLLMKey(): string {
  const k = Deno.env.get('OPENAI_API_KEY');
  if (!k) throw new Error('OPENAI_API_KEY secret is not set');
  return k;
}

function getWhisperKey(): string {
  // Whisper requires actual OpenAI (OpenRouter doesn't support audio)
  const whisperKey = Deno.env.get('OPENAI_WHISPER_KEY');
  if (whisperKey) return whisperKey;

  const mainKey = Deno.env.get('OPENAI_API_KEY');
  if (!mainKey) throw new Error('OPENAI_API_KEY secret is not set');
  if (mainKey.startsWith('sk-or-')) {
    throw new Error(
      'Whisper audio transcription requires a real OpenAI key. ' +
      'Set OPENAI_WHISPER_KEY secret with your OpenAI key, or use image upload instead.',
    );
  }
  return mainKey;
}

function getProviderConfig(): ProviderConfig {
  const key = getLLMKey();
  if (key.startsWith('sk-or-')) {
    return {
      baseUrl: 'https://openrouter.ai/api/v1',
      chatModel: 'openai/gpt-4o',
    };
  }
  return {
    baseUrl: 'https://api.openai.com/v1',
    chatModel: 'gpt-4o',
  };
}

// ── Whisper ──────────────────────────────────────────────────

export interface WhisperResult {
  text: string;
}

/**
 * Transcribe audio via Whisper-1.
 * Requires a real OpenAI key (set OPENAI_WHISPER_KEY if using OpenRouter for LLM).
 * Timeout: 90s.
 */
export async function transcribeAudio(
  blob: Blob,
  filename = 'recording.m4a',
  language = 'zh',
): Promise<WhisperResult> {
  const key = getWhisperKey();

  const form = new FormData();
  form.append('file', blob, filename);
  form.append('model', 'whisper-1');
  form.append('language', language);
  form.append('response_format', 'json');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 90_000);

  try {
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: ac.signal,
    });
    if (!res.ok) throw new Error(`Whisper ${res.status}: ${await res.text()}`);
    return res.json() as Promise<WhisperResult>;
  } finally {
    clearTimeout(timer);
  }
}

// ── GPT-4o chat ───────────────────────────────────────────────

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GPTResult {
  content: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
}

/**
 * GPT-4o (or OpenRouter) chat completion with automatic retry.
 */
export async function chatCompletion(
  messages: ChatMsg[],
  opts: {
    model?: string;
    temperature?: number;
    max_tokens?: number;
    response_format?: { type: 'json_object' | 'text' };
    maxRetries?: number;
  } = {},
): Promise<GPTResult> {
  const config = getProviderConfig();
  const {
    model = config.chatModel,
    temperature = 0.1,
    max_tokens = 2000,
    response_format = { type: 'json_object' },
    maxRetries = 2,
  } = opts;

  const key = getLLMKey();
  let lastErr: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          // OpenRouter requires these headers
          ...(config.baseUrl.includes('openrouter') ? {
            'HTTP-Referer': 'https://ai-property-crm.app',
            'X-Title': 'AI Property CRM',
          } : {}),
        },
        body: JSON.stringify({ model, temperature, max_tokens, messages, response_format }),
      });

      if (!res.ok) {
        const body = await res.text();
        if (res.status === 429 && attempt < maxRetries) {
          await sleep(2000 * (attempt + 1));
          continue;
        }
        throw new Error(`GPT ${res.status}: ${body}`);
      }

      const data = await res.json();
      return {
        content: data.choices[0].message.content as string,
        usage: data.usage,
      };
    } catch (e) {
      lastErr = e as Error;
      if (attempt < maxRetries) await sleep(1500);
    }
  }

  throw lastErr ?? new Error('GPT call failed after retries');
}

// ── GPT-4o Vision ────────────────────────────────────────────

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export interface ImageInput {
  base64: string;
  type: ImageMediaType | string;
}

/**
 * GPT-4o Vision — analyze one or more images with a text prompt.
 * Supports both OpenAI and OpenRouter.
 */
export async function chatCompletionWithVision(
  systemPrompt: string,
  userText: string,
  images: ImageInput[],
  opts: {
    model?: string;
    temperature?: number;
    max_tokens?: number;
    response_format?: { type: 'json_object' | 'text' };
    maxRetries?: number;
  } = {},
): Promise<GPTResult> {
  const config = getProviderConfig();
  const {
    model = config.chatModel,
    temperature = 0.1,
    max_tokens = 2000,
    response_format = { type: 'json_object' },
    maxRetries = 2,
  } = opts;

  const key = getLLMKey();

  // Build image content blocks
  const imageBlocks = images.map((img) => ({
    type: 'image_url',
    image_url: {
      url: `data:${img.type};base64,${img.base64}`,
      detail: 'auto', // 'high' uses more tokens; 'auto' lets the model decide
    },
  }));

  const messages = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        { type: 'text', text: userText },
        ...imageBlocks,
      ],
    },
  ];

  let lastErr: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          ...(config.baseUrl.includes('openrouter') ? {
            'HTTP-Referer': 'https://ai-property-crm.app',
            'X-Title': 'AI Property CRM',
          } : {}),
        },
        body: JSON.stringify({ model, temperature, max_tokens, messages, response_format }),
      });

      if (!res.ok) {
        const body = await res.text();
        if (res.status === 429 && attempt < maxRetries) {
          await sleep(2000 * (attempt + 1));
          continue;
        }
        throw new Error(`GPT Vision ${res.status}: ${body}`);
      }

      const data = await res.json();
      return {
        content: data.choices[0].message.content as string,
        usage: data.usage,
      };
    } catch (e) {
      lastErr = e as Error;
      if (attempt < maxRetries) await sleep(1500);
    }
  }

  throw lastErr ?? new Error('GPT Vision call failed after retries');
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
