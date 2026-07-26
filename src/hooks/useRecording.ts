import { useState, useRef, useCallback } from 'react';
import { Audio } from 'expo-av';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import type { RecordingResult } from '../types/recording';

export type RecordingStatus =
  | 'idle'
  | 'requesting_permission'
  | 'recording'
  | 'stopping'
  | 'uploading'
  | 'processing'
  | 'done'
  | 'error';

export interface UseRecordingReturn {
  status: RecordingStatus;
  durationMs: number;
  result: RecordingResult | null;
  error: string | null;
  startRecording: (clientId?: string) => Promise<void>;
  stopRecording: () => Promise<void>;
  reset: () => void;
}

export function useRecording(): UseRecordingReturn {
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [durationMs, setDurationMs] = useState(0);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clientIdRef = useRef<string | undefined>(undefined);
  const startMsRef = useRef(0);

  const session = useAuthStore((s) => s.session);

  const clearTimer = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  const startRecording = useCallback(async (clientId?: string) => {
    setError(null); setResult(null); setDurationMs(0);
    clientIdRef.current = clientId;

    try {
      setStatus('requesting_permission');
      const { status: perm } = await Audio.requestPermissionsAsync();
      if (perm !== 'granted') throw new Error('需要麥克風權限。請到設定 → 隱私 → 麥克風開啟。');

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );

      recordingRef.current = recording;
      startMsRef.current = Date.now();
      setStatus('recording');

      timerRef.current = setInterval(() => {
        setDurationMs(Date.now() - startMsRef.current);
      }, 500);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '錄音失敗');
      setStatus('error');
    }
  }, []);

  const stopRecording = useCallback(async () => {
    if (status !== 'recording' || !recordingRef.current) return;
    clearTimer();

    try {
      setStatus('stopping');
      await recordingRef.current.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });

      const uri = recordingRef.current.getURI();
      recordingRef.current = null;

      if (!uri) throw new Error('錄音檔案遺失，請重試');
      if (!session?.user?.id) throw new Error('請先登入');

      // Upload
      setStatus('uploading');
      const path = `${session.user.id}/${Date.now()}.m4a`;
      const fileBlob = await (await fetch(uri)).blob();

      const { error: upErr } = await supabase.storage
        .from('audio')
        .upload(path, fileBlob, { contentType: 'audio/m4a', upsert: false });
      if (upErr) throw new Error(`上傳失敗：${upErr.message}`);

      // Edge Function
      setStatus('processing');
      const { data, error: fnErr } = await supabase.functions.invoke<RecordingResult>(
        'process-recording',
        { body: { audio_url: path, user_id: session.user.id, client_id: clientIdRef.current } },
      );

      if (fnErr) throw new Error(`AI分析失敗：${fnErr.message}`);
      if (!data) throw new Error('AI無回應，請重試');

      setResult(data);
      setStatus('done');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'AI分析失敗，請重試');
      setStatus('error');
    }
  }, [status, session]);

  const reset = useCallback(() => {
    clearTimer();
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    setStatus('idle'); setDurationMs(0); setResult(null); setError(null);
  }, []);

  return { status, durationMs, result, error, startRecording, stopRecording, reset };
}
