import { useState, useCallback } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import type { RecordingResult } from '../types/recording';

export type ImageAnalysisStatus =
  | 'idle'
  | 'picking'
  | 'processing'
  | 'done'
  | 'error';

export interface UseImageAnalysisReturn {
  status: ImageAnalysisStatus;
  result: RecordingResult | null;
  error: string | null;
  pickImage: (clientId?: string) => Promise<void>;
  reset: () => void;
}

export function useImageAnalysis(): UseImageAnalysisReturn {
  const [status, setStatus] = useState<ImageAnalysisStatus>('idle');
  const [result, setResult] = useState<RecordingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const session = useAuthStore((s) => s.session);

  const pickImage = useCallback(async (clientId?: string) => {
    setError(null);
    setResult(null);

    try {
      // Request media library permission
      setStatus('picking');
      const { status: perm } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm !== 'granted') {
        throw new Error('需要相簿權限。請到設定 → 隱私 → 相片開啟。');
      }

      // Launch image picker
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.85,
        base64: false,
      });

      if (picked.canceled || !picked.assets?.[0]) {
        setStatus('idle');
        return;
      }

      const asset = picked.assets[0];
      if (!session?.user?.id) throw new Error('請先登入');

      // Convert to base64
      setStatus('processing');
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Detect media type from URI or mimeType
      let imageType = 'image/jpeg';
      const mimeType = asset.mimeType;
      if (mimeType) {
        imageType = mimeType;
      } else {
        const ext = asset.uri.split('.').pop()?.toLowerCase();
        if (ext === 'png') imageType = 'image/png';
        else if (ext === 'webp') imageType = 'image/webp';
        else if (ext === 'gif') imageType = 'image/gif';
      }

      // Call process-recording Edge Function with image
      const { data, error: fnErr } = await supabase.functions.invoke<RecordingResult>(
        'process-recording',
        {
          body: {
            image_base64: base64,
            image_type: imageType,
            user_id: session.user.id,
            client_id: clientId,
          },
        },
      );

      if (fnErr) throw new Error(`AI分析失敗：${fnErr.message}`);
      if (!data) throw new Error('AI無回應，請重試');

      setResult(data);
      setStatus('done');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'AI分析失敗，請重試');
      setStatus('error');
    }
  }, [session]);

  const reset = useCallback(() => {
    setStatus('idle');
    setResult(null);
    setError(null);
  }, []);

  return { status, result, error, pickImage, reset };
}
