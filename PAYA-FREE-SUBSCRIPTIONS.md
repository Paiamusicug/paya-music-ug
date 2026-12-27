# Paya Free Subscriptions

## Product behaviour
- Subscriptions are free. There are no paid tiers, billing records, recurring charges, or payment collection.
- Signed-in listeners can subscribe to Paya Music UG and to individual artist accounts.
- A listener can unsubscribe at any time.
- Duplicate subscriptions are prevented by database unique constraints.
- Artist subscriber totals are aggregate counts; private subscriber email addresses are not exposed to artists.
- Management can view operational totals and manage notification campaigns.
- Owner retains control of platform-wide subscription settings and security.

## Notifications
Subscription records express user interest; they do not by themselves send email or push notifications. Release notifications must be sent only after a supported delivery provider is configured, users have been given clear notification preferences, and the owner approves the sending workflow. Avoid sending email for every event until rate limits, unsubscribe handling and consent are implemented.

## Security
- API routes must require a valid Paya session.
- Subscribe/unsubscribe operations may only affect the signed-in user's own subscription.
- Artist subscriber lists must not expose subscriber email addresses to artists.
- Management access uses the existing management authorization policy; owner-only controls remain owner-only.
- Supabase service-role credentials remain server-side only.
- No production migration, deployment, or public activation is authorized by this development commit.

## Database
See `supabase/migrations/20261227_paya_free_subscriptions.sql`. It creates one Paya subscription per user and unique listener-to-artist subscriptions. Apply only after owner review.
