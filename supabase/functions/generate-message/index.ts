// ============================================================
// Supabase Edge Function: generate-message
// Runtime: Deno
//
// Generates personalized follow-up messages for clients.
// Stores in generated_messages table.
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { chatCompletion } from '../_shared/openai.ts';
import { GENERATE_MESSAGE_PROMPT } from '../_shared/prompts.ts';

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

// ── Handler ───────────────────────────────────────────────────

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('Method not allowed', 405);

  let body: { client_id?: string; user_id?: string; channel?: string };
  try {
    body = await req.json();
  } catch {
    return fail('Invalid JSON body');
  }

  const { client_id, user_id, channel = 'whatsapp' } = body;
  if (!client_id) return fail('client_id required');
  if (!user_id) return fail('user_id required');

  const VALID_CHANNELS = ['whatsapp', 'sms', 'email'];
  if (!VALID_CHANNELS.includes(channel)) return fail('channel must be whatsapp, sms, or email');

  const sb = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Fetch client data
  const { data: client, error: clientErr } = await sb
    .from('clients')
    .select('*')
    .eq('id', client_id)
    .eq('user_id', user_id)
    .single();

  if (clientErr || !client) {
    return fail(`Client not found: ${clientErr?.message}`, 404);
  }

  // Fetch most recent follow_up for context
  const { data: recentFollowUp } = await sb
    .from('follow_ups')
    .select('title, ai_suggestion, due_at')
    .eq('client_id', client_id)
    .eq('is_completed', false)
    .order('due_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  // Build user prompt
  const userPrompt = `【客戶資料】
${JSON.stringify({
    full_name: client.full_name,
    phone: client.phone,
    stage: client.stage,
    ai_summary: client.ai_summary,
    budget_min: client.budget_min,
    budget_max: client.budget_max,
    preferred_regions: client.preferred_regions,
    school_network_priority: client.school_network_priority,
    intent: client.intent,
    mortgage_status: client.mortgage_status,
    last_contacted_at: client.last_contacted_at,
  }, null, 2)}

【渠道】${channel}

【未完成跟進】
${recentFollowUp
    ? `${recentFollowUp.title}（${recentFollowUp.ai_suggestion ?? ''}）`
    : '暫無'}

請生成一條適合${channel === 'whatsapp' ? 'WhatsApp' : channel === 'sms' ? 'SMS' : '電郵'}的個人化訊息。`;

  // Call GPT-4o
  let content: string;
  let keyPoint: string;

  try {
    const gptRes = await chatCompletion(
      [
        { role: 'system', content: GENERATE_MESSAGE_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      { response_format: { type: 'json_object' }, temperature: 0.4, max_tokens: 500 },
    );

    let parsed: { content?: string; key_point?: string };
    try {
      parsed = JSON.parse(gptRes.content);
    } catch {
      // Graceful degradation: use raw content
      parsed = { content: gptRes.content, key_point: '訊息已生成' };
    }

    content = parsed.content ?? gptRes.content;
    keyPoint = parsed.key_point ?? '訊息已生成';
  } catch (e) {
    console.error('[generate-message] GPT failed:', e);
    return fail(`Message generation failed: ${(e as Error).message}`, 500);
  }

  // Save to generated_messages
  const { data: saved, error: saveErr } = await sb
    .from('generated_messages')
    .insert({
      client_id,
      user_id,
      channel,
      content,
      was_sent: false,
    })
    .select('id')
    .single();

  if (saveErr) {
    console.error('[generate-message] save failed:', saveErr);
  }

  return ok({
    message_id: saved?.id ?? null,
    content,
    key_point: keyPoint,
    channel,
    client_name: client.full_name,
  });
});
