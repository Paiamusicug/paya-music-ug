-- Paya notifications and email outbox. In-app notifications are ready after migration.
-- Email messages remain queued until an authenticated email provider/worker is configured.
CREATE TABLE IF NOT EXISTS public.paya_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 140),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
 notification_type text NOT NULL DEFAULT 'announcement',
 link text,
 source_key text,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS paya_notifications_user_idx ON public.paya_notifications(user_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS paya_notifications_source_user_idx ON public.paya_notifications(user_id,source_key) WHERE source_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.paya_email_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
 recipient_email text NOT NULL,
 subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 180),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
 source_key text,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','cancelled')),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 provider_message_id text,
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS paya_email_outbox_status_idx ON public.paya_email_outbox(status,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS paya_email_outbox_source_recipient_idx ON public.paya_email_outbox(source_key,recipient_email) WHERE source_key IS NOT NULL;

ALTER TABLE public.paya_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paya_email_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paya_notifications, public.paya_email_outbox FROM anon, authenticated;
GRANT ALL ON public.paya_notifications, public.paya_email_outbox TO service_role;
COMMENT ON TABLE public.paya_notifications IS 'Private in-app notifications for each registered Paya user.';
COMMENT ON TABLE public.paya_email_outbox IS 'Email delivery queue. Queue records are not proof of delivery; a configured provider worker must send and update status.';

CREATE TABLE IF NOT EXISTS public.paya_notification_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 in_app_enabled boolean NOT NULL DEFAULT true,
 email_enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.paya_notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paya_notification_preferences FROM anon, authenticated;
GRANT ALL ON public.paya_notification_preferences TO service_role;
