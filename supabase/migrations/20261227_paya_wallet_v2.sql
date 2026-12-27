-- Paya Wallet v2: owner payouts, advertiser billing, verified provider events and server-side game profiles.
-- Branch-only migration. Do not apply to production until the Owner approves deployment and payment onboarding is complete.

ALTER TABLE public.paya_earnings_ledger DROP CONSTRAINT IF EXISTS paya_earnings_ledger_source_check;
ALTER TABLE public.paya_earnings_ledger ADD CONSTRAINT paya_earnings_ledger_source_check CHECK (source IN (
  'download_fee','listener_tip','supporter_subscription','direct_sponsorship','ad_network',
  'advertiser_payment','download_reward','game_entry','game_prize','payout',
  'manual_adjustment','reversal'
));

CREATE TABLE IF NOT EXISTS public.paya_wallet_payout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  destination_reference text,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','processing','paid','rejected','failed')),
  provider_reference text,
  note text,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS paya_wallet_payout_owner_idx ON public.paya_wallet_payout_requests(owner_user_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS paya_wallet_payout_status_idx ON public.paya_wallet_payout_requests(status, currency);

CREATE TABLE IF NOT EXISTS public.paya_advertiser_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  campaign_ref text,
  advertiser_name text NOT NULL,
  advertiser_email text,
  description text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','paid','cancelled')),
  due_at timestamptz,
  provider_reference text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS paya_advertiser_invoice_status_idx ON public.paya_advertiser_invoices(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.paya_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('advertiser_invoice','game_deposit')),
  invoice_id uuid REFERENCES public.paya_advertiser_invoices(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  provider_reference text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  ledger_id uuid REFERENCES public.paya_earnings_ledger(id) ON DELETE RESTRICT,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS public.paya_ad_delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL UNIQUE,
  campaign_ref text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('impression','click')),
  placement text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS paya_ad_delivery_campaign_idx ON public.paya_ad_delivery_events(campaign_ref, event_type, occurred_at DESC);

CREATE TABLE IF NOT EXISTS public.paya_game_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  total_free_points bigint NOT NULL DEFAULT 0 CHECK (total_free_points >= 0),
  games_played bigint NOT NULL DEFAULT 0 CHECK (games_played >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.paya_game_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  game_key text NOT NULL CHECK (game_key IN ('memory_match','beat_tap','word_scramble','daily_challenge','guess_song','music_quiz','spin_demo','match_predictor_demo')),
  score integer NOT NULL CHECK (score >= 0 AND score <= 1000000),
  points_awarded integer NOT NULL DEFAULT 0 CHECK (points_awarded >= 0 AND points_awarded <= 10000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS paya_game_scores_user_idx ON public.paya_game_scores(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS paya_game_scores_leaderboard_idx ON public.paya_game_scores(game_key, score DESC, created_at DESC);

ALTER TABLE public.paya_wallet_payout_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_advertiser_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_ad_delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_game_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_game_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paya_wallet_payout_requests, public.paya_advertiser_invoices, public.paya_payment_events, public.paya_ad_delivery_events, public.paya_game_profiles, public.paya_game_scores FROM anon, authenticated;
GRANT ALL ON public.paya_wallet_payout_requests, public.paya_advertiser_invoices, public.paya_payment_events, public.paya_ad_delivery_events, public.paya_game_profiles, public.paya_game_scores TO service_role;

-- Atomically reserve a payout so simultaneous requests cannot overspend the wallet.
CREATE OR REPLACE FUNCTION public.paya_create_wallet_payout(
  p_owner_user_id uuid, p_amount_minor bigint, p_currency text, p_destination_reference text DEFAULT NULL
) RETURNS public.paya_wallet_payout_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_available bigint; v_reserved bigint; v_row public.paya_wallet_payout_requests;
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 OR p_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid payout amount or currency';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('paya_wallet_payout_' || p_currency));
  SELECT COALESCE(SUM(amount_minor),0) INTO v_available
    FROM public.paya_earnings_ledger WHERE currency = p_currency AND status = 'confirmed';
  SELECT COALESCE(SUM(amount_minor),0) INTO v_reserved
    FROM public.paya_wallet_payout_requests
    WHERE currency = p_currency AND status IN ('requested','approved','processing');
  IF p_amount_minor > v_available - v_reserved THEN
    RAISE EXCEPTION 'Insufficient cleared wallet balance';
  END IF;
  INSERT INTO public.paya_wallet_payout_requests(owner_user_id,amount_minor,currency,destination_reference)
    VALUES(p_owner_user_id,p_amount_minor,p_currency,NULLIF(p_destination_reference,'')) RETURNING * INTO v_row;
  RETURN v_row;
END $$;

CREATE OR REPLACE FUNCTION public.paya_update_wallet_payout(
  p_payout_id uuid, p_next_status text, p_provider_reference text DEFAULT NULL,
  p_note text DEFAULT NULL, p_reviewer uuid DEFAULT NULL
) RETURNS public.paya_wallet_payout_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.paya_wallet_payout_requests;
BEGIN
  SELECT * INTO v_row FROM public.paya_wallet_payout_requests WHERE id=p_payout_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payout request not found'; END IF;
  IF NOT (
    (v_row.status='requested' AND p_next_status IN ('approved','rejected')) OR
    (v_row.status='approved' AND p_next_status IN ('processing','failed')) OR
    (v_row.status='processing' AND p_next_status IN ('paid','failed'))
  ) THEN RAISE EXCEPTION 'Invalid payout status transition'; END IF;
  IF p_next_status='paid' AND COALESCE(NULLIF(p_provider_reference,''),'')='' THEN
    RAISE EXCEPTION 'Provider reference required before marking payout paid';
  END IF;
  UPDATE public.paya_wallet_payout_requests SET
    status=p_next_status,
    provider_reference=COALESCE(NULLIF(p_provider_reference,''),provider_reference),
    note=COALESCE(NULLIF(p_note,''),note),
    reviewed_by=p_reviewer,
    updated_at=now(),
    completed_at=CASE WHEN p_next_status IN ('paid','rejected','failed') THEN now() ELSE completed_at END
    WHERE id=p_payout_id RETURNING * INTO v_row;
  IF p_next_status='paid' THEN
    INSERT INTO public.paya_earnings_ledger(source,source_reference,amount_minor,currency,status,description,confirmed_at,created_by,metadata)
    VALUES('payout','payout:'||v_row.id::text,-v_row.amount_minor,v_row.currency,'confirmed',
      'Owner wallet payout completed',now(),p_reviewer,
      jsonb_build_object('payout_id',v_row.id,'provider_reference',v_row.provider_reference));
  END IF;
  RETURN v_row;
END $$;

-- Idempotent receipt: only the trusted, signed payment adapter may call this RPC.
CREATE OR REPLACE FUNCTION public.paya_record_advertiser_payment(
  p_provider text, p_provider_event_id text, p_invoice_id uuid,
  p_amount_minor bigint, p_currency text, p_provider_reference text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_invoice public.paya_advertiser_invoices; v_event uuid; v_ledger uuid;
BEGIN
  IF EXISTS(SELECT 1 FROM public.paya_payment_events WHERE provider=p_provider AND provider_event_id=p_provider_event_id) THEN
    SELECT ledger_id INTO v_ledger FROM public.paya_payment_events WHERE provider=p_provider AND provider_event_id=p_provider_event_id;
    RETURN v_ledger;
  END IF;
  SELECT * INTO v_invoice FROM public.paya_advertiser_invoices WHERE id=p_invoice_id FOR UPDATE;
  IF NOT FOUND OR v_invoice.status <> 'issued' THEN RAISE EXCEPTION 'Invoice is not payable'; END IF;
  IF v_invoice.amount_minor <> p_amount_minor OR v_invoice.currency <> p_currency THEN
    RAISE EXCEPTION 'Payment amount or currency does not match invoice';
  END IF;
  INSERT INTO public.paya_earnings_ledger(source,source_reference,amount_minor,currency,status,description,confirmed_at,metadata)
    VALUES('advertiser_payment',p_provider||':'||p_provider_event_id,p_amount_minor,p_currency,'confirmed',
      'Verified advertiser invoice payment '||v_invoice.invoice_number,now(),
      COALESCE(p_metadata,'{}'::jsonb)||jsonb_build_object('invoice_id',p_invoice_id,'provider_reference',p_provider_reference))
    RETURNING id INTO v_ledger;
  INSERT INTO public.paya_payment_events(provider,provider_event_id,purpose,invoice_id,amount_minor,currency,provider_reference,ledger_id,metadata)
    VALUES(p_provider,p_provider_event_id,'advertiser_invoice',p_invoice_id,p_amount_minor,p_currency,p_provider_reference,v_ledger,COALESCE(p_metadata,'{}'::jsonb))
    RETURNING id INTO v_event;
  UPDATE public.paya_advertiser_invoices SET status='paid',provider_reference=p_provider_reference,paid_at=now() WHERE id=p_invoice_id;
  RETURN v_ledger;
END $$;

CREATE OR REPLACE FUNCTION public.paya_record_game_score(
  p_user_id uuid, p_game_key text, p_score integer, p_points_awarded integer, p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS public.paya_game_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_profile public.paya_game_profiles;
BEGIN
  IF p_game_key NOT IN ('memory_match','beat_tap','word_scramble','daily_challenge','guess_song','music_quiz','spin_demo','match_predictor_demo')
    OR p_score < 0 OR p_score > 1000000 OR p_points_awarded < 0 OR p_points_awarded > 10000 THEN
    RAISE EXCEPTION 'Invalid game score';
  END IF;
  INSERT INTO public.paya_game_scores(user_id,game_key,score,points_awarded,metadata)
    VALUES(p_user_id,p_game_key,p_score,p_points_awarded,COALESCE(p_metadata,'{}'::jsonb));
  INSERT INTO public.paya_game_profiles(user_id,total_free_points,games_played,updated_at)
    VALUES(p_user_id,p_points_awarded,1,now())
    ON CONFLICT(user_id) DO UPDATE SET
      total_free_points=public.paya_game_profiles.total_free_points+EXCLUDED.total_free_points,
      games_played=public.paya_game_profiles.games_played+1,updated_at=now()
    RETURNING * INTO v_profile;
  RETURN v_profile;
END $$;

REVOKE ALL ON FUNCTION public.paya_create_wallet_payout(uuid,bigint,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.paya_update_wallet_payout(uuid,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.paya_record_advertiser_payment(text,text,uuid,bigint,text,text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.paya_record_game_score(uuid,text,integer,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.paya_create_wallet_payout(uuid,bigint,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.paya_update_wallet_payout(uuid,text,text,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.paya_record_advertiser_payment(text,text,uuid,bigint,text,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.paya_record_game_score(uuid,text,integer,integer,jsonb) TO service_role;

COMMENT ON TABLE public.paya_wallet_payout_requests IS 'Owner payout requests. Requests reserve available confirmed funds; paid status requires a real provider reference and creates a negative ledger entry.';
COMMENT ON TABLE public.paya_payment_events IS 'Idempotent provider receipt events. Only a trusted provider adapter may submit signed events.';
COMMENT ON TABLE public.paya_game_scores IS 'Authenticated user game history. Demo games only; points have no cash value.';

-- One daily challenge submission per registered account and date, even when incorrect.
CREATE UNIQUE INDEX IF NOT EXISTS paya_game_daily_once_idx
  ON public.paya_game_scores(user_id, ((metadata->>'daily_date')))
  WHERE game_key='daily_challenge';

-- Limit free-point farming to 200 points per user per UTC day across all free games.
CREATE OR REPLACE FUNCTION public.paya_record_game_score(
  p_user_id uuid, p_game_key text, p_score integer, p_points_awarded integer, p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS public.paya_game_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_profile public.paya_game_profiles; v_today_points bigint;
BEGIN
  IF p_game_key NOT IN ('memory_match','beat_tap','word_scramble','daily_challenge','guess_song','music_quiz','spin_demo','match_predictor_demo')
    OR p_score < 0 OR p_score > 1000000 OR p_points_awarded < 0 OR p_points_awarded > 10000 THEN
    RAISE EXCEPTION 'Invalid game score';
  END IF;
  IF p_game_key='daily_challenge' AND COALESCE(p_metadata->>'daily_date','') !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION 'Daily challenge date is required';
  END IF;
  SELECT COALESCE(SUM(points_awarded),0) INTO v_today_points
    FROM public.paya_game_scores
    WHERE user_id=p_user_id AND created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  IF v_today_points + p_points_awarded > 200 THEN
    RAISE EXCEPTION 'Daily free-point limit reached';
  END IF;
  INSERT INTO public.paya_game_scores(user_id,game_key,score,points_awarded,metadata)
    VALUES(p_user_id,p_game_key,p_score,p_points_awarded,COALESCE(p_metadata,'{}'::jsonb));
  INSERT INTO public.paya_game_profiles(user_id,total_free_points,games_played,updated_at)
    VALUES(p_user_id,p_points_awarded,1,now())
    ON CONFLICT(user_id) DO UPDATE SET
      total_free_points=public.paya_game_profiles.total_free_points+EXCLUDED.total_free_points,
      games_played=public.paya_game_profiles.games_played+1,updated_at=now()
    RETURNING * INTO v_profile;
  RETURN v_profile;
END $$;
REVOKE ALL ON FUNCTION public.paya_record_game_score(uuid,text,integer,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.paya_record_game_score(uuid,text,integer,integer,jsonb) TO service_role;
