-- Paya Music UG: live video and voice advert foundation
-- Apply to Supabase only after owner approval and after reviewing the branch.
-- Existing image adverts remain compatible; new media campaigns start inactive.

ALTER TABLE public.ads
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS impressions bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS clicks bigint NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ads_media_type_check'
      AND conrelid = 'public.ads'::regclass
  ) THEN
    ALTER TABLE public.ads
      ADD CONSTRAINT ads_media_type_check
      CHECK (media_type IN ('image', 'video', 'audio', 'video_audio'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS ads_live_campaign_lookup_idx
  ON public.ads (status, is_active, placement, starts_at, ends_at);

-- Preserve public visibility for already-approved legacy campaigns after migration.
UPDATE public.ads SET is_active = true WHERE status = 'approved' AND is_active = false;
