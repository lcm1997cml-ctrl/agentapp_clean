// ============================================================
// Supabase Edge Function: process-recording
// Runtime: Deno
//
// Accepts any combination of:
//   - audio_urls: string[]   → Whisper transcription (requires OpenAI key)
//   - images: {base64, type}[] → GPT-4o Vision
//
// All inputs combined into one GPT-4o analysis.
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import {
  transcribeAudio,
  chatCompletion,
  chatCompletionWithVision,
} from '../_shared/openai.ts';
import type { ImageInput } from '../_shared/openai.ts';
import { EXTRACT_FIELDS_PROMPT } from '../_shared/prompts.ts';
import { parseAIOutput, buildClientUpdateFromAI } from '../_shared/extractors.ts';

// ── CORS ─────────────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ok = (data: unknown) =>
  new Response(JSON.stringify(data), {
    status: 200,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const fail = (msg: string, status = 400) =>
  new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

// ── Request body ──────────────────────────────────────────────

interface RequestBody {
  user_id?: string;
  client_id?: string;
  // Single (backward compat)
  audio_url?: string;
  image_base64?: string;
  image_type?: string;
  // Multi (new)
  audio_urls?: string[];
  images?: { base64: string; type: string }[];
}

// ── Handler ───────────────────────────────────────────────────

serve(async (req: Request) => {
  // Top-level error catcher — ensures we always return a JSON error body
  // (uncaught errors in Deno edge functions become opaque 500s with empty body)
  try {
    return await handleRequest(req);
  } catch (e) {
    const msg = (e as Error)?.message ?? 'Unknown server error';
    console.error('[process-recording] UNCAUGHT:', msg, e);
    return fail(`Internal error: ${msg}`, 500);
  }
});

async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('Method not allowed', 405);

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return fail('Invalid JSON body');
  }

  const { user_id, client_id } = body;
  if (!user_id) return fail('user_id required');

  // Normalise inputs to arrays
  const audioUrls: string[] = [
    ...(body.audio_url ? [body.audio_url] : []),
    ...(body.audio_urls ?? []),
  ].filter(Boolean);

  const images: ImageInput[] = [
    ...(body.image_base64
      ? [{ base64: body.image_base64, type: body.image_type ?? 'image/jpeg' }]
      : []),
    ...(body.images ?? []),
  ].filter((img) => img.base64);

  if (audioUrls.length === 0 && images.length === 0) {
    return fail('Provide at least one audio_url or image');
  }

  // ── Supabase client ───────────────────────────────────────
  const sb = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // ── Transcribe all audio files ────────────────────────────
  const transcripts: string[] = [];
  let audioError: string | null = null;

  for (const audioUrl of audioUrls) {
    try {
      const { data, error } = await sb.storage.from('audio').download(audioUrl);
      if (error) throw error;

      const filename = audioUrl.split('/').pop() ?? 'recording.m4a';
      const result = await transcribeAudio(data, filename, 'zh');
      if (result.text.trim()) transcripts.push(result.text.trim());
    } catch (e) {
      const msg = (e as Error).message;
      console.error(`[process-recording] audio error (${audioUrl}):`, msg);
      audioError = msg;
      // Continue — don't fail if images are available
    }
  }

  // If only audio was requested and all failed, return error
  if (audioUrls.length > 0 && images.length === 0 && transcripts.length === 0) {
    return fail(`Audio transcription failed: ${audioError}`, 500);
  }

  const combinedTranscript = transcripts.join('\n\n---\n\n');

  // ── Determine interaction type ────────────────────────────
  const interactionType = images.length > 0
    ? (audioUrls.length > 0 ? 'meeting' : 'whatsapp')
    : 'call';

  // ── Fetch existing client data ────────────────────────────
  let existingClientData: Record<string, unknown> = {};
  const resolvedClientId: string | null = client_id ?? null;

  if (resolvedClientId) {
    const { data: existing } = await sb
      .from('clients')
      .select('*')
      .eq('id', resolvedClientId)
      .eq('user_id', user_id)
      .maybeSingle();
    if (existing) existingClientData = existing;
  }

  const existingDataStr = Object.keys(existingClientData).length > 0
    ? JSON.stringify(existingClientData, null, 2)
    : '（新客戶，暫時未有資料）';

  // ── GPT-4o analysis ───────────────────────────────────────
  let aiOutput;
  let parseErrors: string[] = [];

  try {
    let gptContent: string;

    if (images.length > 0) {
      // Vision mode — send all images + transcript (if any)
      const textParts: string[] = [];

      if (combinedTranscript) {
        textParts.push(`【錄音轉錄】\n${combinedTranscript}`);
      }

      textParts.push(
        `【截圖數量】${images.length} 張`,
        `【客戶現有資料】\n${existingDataStr}`,
        '請分析以上所有資料（錄音轉錄 + 截圖），按照system prompt格式輸出JSON。',
      );

      const gptRes = await chatCompletionWithVision(
        EXTRACT_FIELDS_PROMPT,
        textParts.join('\n\n'),
        images,
      );
      gptContent = gptRes.content;
    } else {
      // Text-only mode
      const userPrompt = `【今次對話轉錄】\n${combinedTranscript}\n\n【客戶現有資料】\n${existingDataStr}`;
      const gptRes = await chatCompletion([
        { role: 'system', content: EXTRACT_FIELDS_PROMPT },
        { role: 'user', content: userPrompt },
      ]);
      gptContent = gptRes.content;
    }

    const parsed = parseAIOutput(gptContent);
    aiOutput = parsed.data;
    parseErrors = parsed.errors;
    if (parseErrors.length > 0) console.warn('[process-recording] parse warnings:', parseErrors);
  } catch (e) {
    console.error('[process-recording] GPT failed:', e);
    aiOutput = {};
    parseErrors = [(e as Error).message];
  }

  const clientUpdate = buildClientUpdateFromAI(aiOutput);

  // ── Upsert client ─────────────────────────────────────────
  let finalClientId: string;
  let isNewClient = false;

  if (resolvedClientId) {
    const { error } = await sb
      .from('clients')
      .update({ ...clientUpdate, last_contacted_at: new Date().toISOString() })
      .eq('id', resolvedClientId)
      .eq('user_id', user_id);

    if (error) return fail(`Client update failed: ${error.message}`, 500);
    finalClientId = resolvedClientId;
  } else {
    const phone = (clientUpdate.phone as string) ?? null;
    let matchedId: string | null = null;

    if (phone) {
      const { data: match } = await sb
        .from('clients')
        .select('id')
        .eq('user_id', user_id)
        .eq('phone', phone)
        .maybeSingle();
      matchedId = match?.id ?? null;
    }

    if (matchedId) {
      await sb
        .from('clients')
        .update({ ...clientUpdate, last_contacted_at: new Date().toISOString() })
        .eq('id', matchedId);
      finalClientId = matchedId;
    } else {
      const { data: created, error } = await sb
        .from('clients')
        .insert({
          user_id,
          full_name: (clientUpdate.full_name as string) ?? '未知客戶',
          stage: (clientUpdate.stage as string) ?? 'new',
          last_contacted_at: new Date().toISOString(),
          ...clientUpdate,
        })
        .select('id')
        .single();

      if (error || !created) return fail(`Client creation failed: ${error?.message}`, 500);
      finalClientId = created.id;
      isNewClient = true;
    }
  }

  // ── Save interaction ──────────────────────────────────────
  await sb.from('interactions').insert({
    client_id: finalClientId,
    user_id,
    type: interactionType,
    raw_transcript: combinedTranscript || '[截圖分析]',
    ai_summary: aiOutput.conversation_summary ?? null,
    extracted_fields: {
      conversation_summary: aiOutput.conversation_summary,
      new_facts: aiOutput.new_facts ?? [],
      changed_facts: aiOutput.changed_facts ?? [],
      relationship_memory: aiOutput.relationship_memory ?? {},
      possible_opportunities: aiOutput.possible_opportunities ?? [],
      possible_risks: aiOutput.possible_risks ?? [],
      next_follow_up: aiOutput.next_follow_up,
      ai_confidence: aiOutput.ai_confidence,
      input_summary: {
        audio_count: audioUrls.length,
        image_count: images.length,
        transcripts_count: transcripts.length,
        audio_error: audioError,
      },
      parse_errors: parseErrors.length > 0 ? parseErrors : undefined,
    },
    audio_url: audioUrls[0] ?? null,
    occurred_at: new Date().toISOString(),
  });

  // ── Upsert tags ───────────────────────────────────────────
  const tags = aiOutput.structured_fields?.tags ?? [];
  if (tags.length > 0) {
    await sb
      .from('client_tags')
      .upsert(
        tags.map((tag_name: string) => ({ client_id: finalClientId, tag_name, tag_source: 'ai' })),
        { onConflict: 'client_id,tag_name', ignoreDuplicates: true },
      );
  }

  // ── Create follow_up ──────────────────────────────────────
  const nfu = aiOutput.next_follow_up;
  if (nfu) {
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + (aiOutput.structured_fields?.follow_up_days ?? 7));
    await sb.from('follow_ups').insert({
      client_id: finalClientId,
      user_id,
      title: nfu.action,
      ai_suggestion: `${nfu.reason}（${nfu.timing}）`,
      due_at: dueAt.toISOString(),
    });
  }

  // ── Return ────────────────────────────────────────────────
  return ok({
    client_id: finalClientId,
    is_new_client: isNewClient,
    transcript: combinedTranscript || '[截圖分析]',
    ai_output: aiOutput,
    parse_warnings: parseErrors.length > 0 ? parseErrors : undefined,
  });
}
