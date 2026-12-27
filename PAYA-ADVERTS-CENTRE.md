# Paya Live Adverts Centre

Development scope for the `paya-manager-plugin` branch. This is not enabled on the live website.

## Goal

Extend the existing Paya advertising request flow beyond static banner images so businesses can submit video adverts, voice-only adverts, and combined video-plus-voice campaigns. Management can review submissions, schedule campaigns, pause/resume them, and inspect performance.

## Existing implementation discovered

- The public site already has an advert submission form and `POST /api/ads`.
- Advert submissions are stored in the existing Supabase `ads` table with `status = pending`.
- Public adverts are currently read from `GET /api/ads` only when approved.
- Management review currently uses `GET /api/admin/ads` and `PATCH /api/admin/ads/:id`.
- The homepage currently renders static image advert cards only.
- The current frontend deliberately treats `payamusic361@gmail.com` differently from owner/admin access in some checks. Management access must be audited and made consistent before calling it full access.

## Planned media types

- `image`: existing banner image (backward compatible).
- `video`: MP4 advert with optional poster image.
- `audio`: voice advert (MP3/M4A).
- `video_audio`: video with spoken audio or voice-over.

New campaign fields are introduced by `supabase/migrations/20261227_paya_live_adverts.sql`. The migration is additive and new campaigns default to inactive. It has NOT been applied to Supabase.

## Campaign controls

Management Centre should provide:
- Review and approve/reject advertiser submissions.
- Upload media to the existing `media` storage bucket using server-side authenticated uploads.
- Set placement, start/end dates, and campaign status.
- Pause/resume an approved campaign.
- Preview media before activation.
- View impressions, clicks and campaign dates.
- Keep advertiser contact details private from public responses.

## Playback and visitor experience

- Never force sound on visitors.
- Video may autoplay muted only where browser policy permits; always provide visible play and sound controls.
- Voice-only adverts must require a visitor action to play.
- Respect campaign dates and the active flag on every public response.
- Provide accessible labels and captions/transcript fields in a later iteration.

## Access policy

- The designated management account `payamusic361@gmail.com` should receive day-to-day operational access to adverts and other approved management functions.
- Owner-only actions remain separate: owner account recovery, master credentials, ownership transfer/change, and permanently disabling recovery.
- Do not rely on frontend hiding; every operation must be enforced server-side.
- The existing broad admin middleware is not automatically granted to management because it is also used by other privileged routes. Audit each route and grant management access only to operational actions; keep owner-only endpoints protected.

## Activation and safety gates

- This work is branch-only. No merge, deployment, Render configuration change, Supabase migration, media upload, or campaign activation is authorized by this file.
- The migration must be reviewed and applied only after explicit owner approval.
- Keep all new campaign rows inactive until management deliberately schedules and activates them.
- Test image compatibility, MP4/MP3 upload limits, unauthorized access, date windows, pause/resume, and mobile playback before production activation.
- Check storage limits and provider costs before enabling uploads; do not promise unlimited or free video hosting.

## Owner approval gate

- The Owner dashboard includes a dedicated **Paya Adverts — Owner Approval** queue.
- Pending campaigns are shown only in that owner-only queue.
- Both the pending-advert read route and approve/reject route require the authenticated `owner` role.
- Approval sets the campaign to `approved` and `is_active = true`; rejection sets it inactive.
- Public advert listing serves only approved, active campaigns.
- The SQL migration preserves visibility for legacy approved adverts when applied, while new campaigns remain inactive by default.
- This branch change is not deployed; migration and activation require explicit owner approval.
