-- ============================================================
-- Sprint 2: Create audio Storage bucket + RLS policies
-- Run in Supabase SQL Editor
-- ============================================================

-- Create the audio bucket (private — users can only access their own files)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'audio',
  'audio',
  false,
  52428800,  -- 50MB max per file
  ARRAY['audio/m4a', 'audio/mp4', 'audio/mpeg', 'audio/webm', 'audio/ogg']
)
ON CONFLICT (id) DO NOTHING;

-- RLS: Users can only upload to their own folder (user_id/*)
CREATE POLICY "audio: user upload own folder"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'audio'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- RLS: Users can read their own audio files
CREATE POLICY "audio: user read own files"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'audio'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- RLS: Users can delete their own audio files
CREATE POLICY "audio: user delete own files"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'audio'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Edge Function service role needs to read audio for Whisper
-- (Service role bypasses RLS by default — no extra policy needed)
