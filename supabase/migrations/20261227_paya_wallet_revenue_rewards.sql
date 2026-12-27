-- Paya Wallet revenue + download reward foundation.
-- Apply only after explicit Owner approval. This does not activate adverts or charge listeners.
ALTER TABLE public.paya_earnings_ledger DROP CONSTRAINT IF EXISTS paya_earnings_ledger_source_check;
ALTER TABLE public.paya_earnings_ledger ADD CONSTRAINT paya_earnings_ledger_source_check CHECK (source IN (
  'download_fee', 'listener_tip', 'supporter_subscription', 'direct_sponsorship',
  'ad_network', 'advertiser_payment', 'download_reward', 'manual_adjustment', 'reversal'
));
CREATE TABLE IF NOT EXISTS public.paya_download_reward_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  song_id bigint NOT NULL REFERENCES public.songs(id) ON DELETE CASCADE,
  milestone_number integer NOT NULL CHECK (milestone_number > 0),
  unique_downloaders integer NOT NULL DEFAULT 10 CHECK (unique_downloaders >= 10),
  status text NOT NULL DEFAULT 'unfunded' CHECK (status IN ('unfunded','funded','credited','cancelled')),
  reward_amount_minor bigint CHECK (reward_amount_minor > 0),
  currency char(3),
  funding_ledger_id uuid REFERENCES public.paya_earnings_ledger(id) ON DELETE RESTRICT,
  reward_ledger_id uuid REFERENCES public.paya_earnings_ledger(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  funded_at timestamptz,
  credited_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (song_id, milestone_number),
  CHECK ((status = 'unfunded' AND funding_ledger_id IS NULL AND reward_ledger_id IS NULL) OR status = 'cancelled' OR (status IN ('funded','credited') AND funding_ledger_id IS NOT NULL)),
  CHECK (status <> 'credited' OR reward_ledger_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS paya_download_reward_status_idx ON public.paya_download_reward_milestones(status, created_at DESC);

-- Counts distinct registered accounts only; no IP or device fingerprint is stored.
CREATE TABLE IF NOT EXISTS public.paya_song_verified_downloaders (
  song_id bigint NOT NULL REFERENCES public.songs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  first_downloaded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (song_id, user_id)
);
CREATE INDEX IF NOT EXISTS paya_song_verified_downloaders_song_idx ON public.paya_song_verified_downloaders(song_id);

ALTER TABLE public.paya_download_reward_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_song_verified_downloaders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paya_download_reward_milestones FROM anon, authenticated;
REVOKE ALL ON public.paya_song_verified_downloaders FROM anon, authenticated;
GRANT ALL ON public.paya_download_reward_milestones TO service_role;
GRANT ALL ON public.paya_song_verified_downloaders TO service_role;

COMMENT ON TABLE public.paya_download_reward_milestones IS 'Milestones are not wallet income. A reward can only be credited after a real sponsor allocation is recorded.';
COMMENT ON TABLE public.paya_song_verified_downloaders IS 'One row per registered account and song. Guest downloads are not counted as verified people.';
