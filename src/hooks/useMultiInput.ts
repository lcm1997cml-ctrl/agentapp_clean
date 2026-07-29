import { useState, useRef, useCallback } from 'react';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import type { RecordingResult } from '../types/recording';

// ── Types ─────────────────────────────────────────────────────

export interface AudioItem {
  id: string;
  type: 'audio';
  uri: string;
  durationMs: number;
  storagePath?: string; // set after upload
}

export interface ImageItem {
  id: string;
  type: 'image';
  uri: string;
  base64: string;
  mediaType: string;
}

export type InputItem = AudioItem | ImageItem;

export type MultiInputStatus =
  | 'idle'        // no inputs yet
  | 'recording'   // currently recording
  | 'uploading'   // uploading audio to storage
  | 'analyzing'   // calling Edge Function
  | 'done'        // got result
  | 'error';

export interface UseMultiInputReturn {
  status: MultiInputStatus;
  inputs: InputItem[];
  recordingDurationMs: number;
  result: RecordingResult | null;
  error: string | null;
  isRecording: boolean;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  addImage: () => Promise<void>;
  removeInput: (id: string) => void;
  analyzeAll: (clientId?: string) => Promise<void>;
  reset: () => void;
}

// ── Hook ──────────────────────────────────────────────────────

export function useMultiInput(): UseMultiInputReturn {
  const [status, setStatus] = useState<MultiInputStatus>('idle');
  const [inputs, setInputs] = useState<InputItem[]>([]);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startMsRef = useRef(0);

  const session = useAuthStore((s) => s.session);

  const clearTimer = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  // ── Recording ───────────────────────────────────────────────

  const startRecording = useCallback(async () => {
    if (status === 'recording' || status === 'analyzing') return;
    setError(null);

    try {
      const { status: perm } = await Audio.requestPermissionsAsync();
      if (perm !== 'granted') throw new Error('需要麥克風權限。請到設定 → 隱私 → 麥克風開啟。');

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );

      recordingRef.current = recording;
      startMsRef.current = Date.now();
      setRecordingDurationMs(0);
      setStatus('recording');

      timerRef.current = setInterval(() => {
        setRecordingDurationMs(Date.now() - startMsRef.current);
      }, 500);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '錄音失敗');
      if (inputs.length > 0) setStatus('idle');
    }
  }, [status, inputs]);

  const stopRecording = useCallback(async () => {
    if (status !== 'recording' || !recordingRef.current) return;
    clearTimer();

    try {
      await recordingRef.current.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });

      const uri = recordingRef.current.getURI();
      recordingRef.current = null;

      const durationMs = Date.now() - startMsRef.current;

      if (!uri) throw new Error('錄音檔案遺失，請重試');

      const newItem: AudioItem = {
        id: `audio_${Date.now()}`,
        type: 'audio',
        uri,
        durationMs,
      };

      setInputs((prev) => [...prev, newItem]);
      setStatus('idle');
      setRecordingDurationMs(0);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '停止錄音失敗');
      setStatus('idle');
    }
  }, [status]);

  // ── Image picking ────────────────────────────────────────────

  const addImage = useCallback(async () => {
    if (status === 'recording' || status === 'analyzing') return;
    setError(null);

    try {
      const { status: perm } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm !== 'granted') throw new Error('需要相簿權限。請到設定 → 隱私 → 相片開啟。');

      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'] as ImagePicker.MediaType[],
        allowsMultipleSelection: true,
        selectionLimit: 5,
        allowsEditing: false,
        quality: 0.85,
        base64: false,
      });

      if (picked.canceled || !picked.assets?.length) return;

      // Convert each picked image to base64 and add to inputs
      const newItems: ImageItem[] = [];
      for (const asset of picked.assets) {
        const base64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        let mediaType = 'image/jpeg';
        if (asset.mimeType) {
          mediaType = asset.mimeType;
        } else {
          const ext = asset.uri.split('.').pop()?.toLowerCase();
          if (ext === 'png') mediaType = 'image/png';
          else if (ext === 'webp') mediaType = 'image/webp';
        }

        newItems.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: 'image',
          uri: asset.uri,
          base64,
          mediaType,
        });
      }

      setInputs((prev) => [...prev, ...newItems]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '選圖失敗');
    }
  }, [status]);

  // ── Remove input ─────────────────────────────────────────────

  const removeInput = useCallback((id: string) => {
    setInputs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // ── Analyze all ──────────────────────────────────────────────

  const analyzeAll = useCallback(async (clientId?: string) => {
    if (inputs.length === 0) return;
    if (!session?.user?.id) { setError('請先登入'); return; }

    setError(null);
    setStatus('uploading');

    const audioInputs = inputs.filter((i): i is AudioItem => i.type === 'audio');
    const imageInputs = inputs.filter((i): i is ImageItem => i.type === 'image');

    // Upload all audio files to Storage
    const uploadedAudioPaths: string[] = [];
    for (const audio of audioInputs) {
      try {
        const path = `${session.user.id}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.m4a`;
        const fileBlob = await (await fetch(audio.uri)).blob();

        const { error: upErr } = await supabase.storage
          .from('audio')
          .upload(path, fileBlob, { contentType: 'audio/m4a', upsert: false });

        if (upErr) throw new Error(`上傳失敗：${upErr.message}`);
        uploadedAudioPaths.push(path);
      } catch (e: unknown) {
        console.warn('[useMultiInput] audio upload failed:', e);
        // Continue — if images are available, analysis can still proceed
      }
    }

    // Call Edge Function with all inputs
    setStatus('analyzing');

    try {
      const body: Record<string, unknown> = {
        user_id: session.user.id,
        client_id: clientId,
      };

      if (uploadedAudioPaths.length > 0) {
        body.audio_urls = uploadedAudioPaths;
      }

      if (imageInputs.length > 0) {
        body.images = imageInputs.map((img) => ({
          base64: img.base64,
          type: img.mediaType,
        }));
      }

      const { data, error: fnErr } = await supabase.functions.invoke<RecordingResult>(
        'process-recording',
        { body },
      );

      if (fnErr) {
        // fnErr.message is always generic "non-2xx status code".
        // Extract the actual error from the Edge Function response body.
        let detail = fnErr.message;
        try {
          const ctx = (fnErr as unknown as { context?: Response }).context;
          if (ctx) {
            const bodyJson = await ctx.clone().json();
            if (bodyJson?.error) detail = bodyJson.error;
          }
        } catch {
          // ignore parse errors — use generic message
        }
        throw new Error(`AI分析失敗：${detail}`);
      }
      if (!data) throw new Error('AI無回應，請重試');

      setResult(data);
      setStatus('done');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'AI分析失敗，請重試');
      setStatus('error');
    }
  }, [inputs, session]);

  // ── Reset ────────────────────────────────────────────────────

  const reset = useCallback(() => {
    clearTimer();
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => {});
      recordingRef.current = null;
    }
    setStatus('idle');
    setInputs([]);
    setRecordingDurationMs(0);
    setResult(null);
    setError(null);
  }, []);

  return {
    status,
    inputs,
    recordingDurationMs,
    result,
    error,
    isRecording: status === 'recording',
    startRecording,
    stopRecording,
    addImage,
    removeInput,
    analyzeAll,
    reset,
  };
}
