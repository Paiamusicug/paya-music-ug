# Paya Music UG — Owner Recovery & Continuity Centre

Status: development plan for the `paya-manager-plugin` branch only. This document does not enable recovery, change production, or deploy anything.

## Purpose

Protect the owner from losing control of Paya when a phone, SIM, email account, or ChatGPT session becomes unavailable. Recovery must restore legitimate access without creating a back door.

## Recovery Centre sections

1. **Owner account recovery**
   - Start recovery using the owner's registered account identifier.
   - Verify through a separately registered recovery email or other independently controlled factor.
   - Use short-lived, single-use, high-entropy recovery tokens; store only token hashes.
   - Rate-limit attempts, return generic responses that do not reveal whether an account exists, and record security events.
   - Require the owner to set a new password and revoke all existing sessions after successful recovery.
   - Never allow recovery based only on a public profile, management email inbox, phone possession, or knowledge of Paya details.

2. **Lost-device response**
   - Owner can revoke all active Paya sessions.
   - Revoke or rotate Paya assistant API credentials.
   - Show a checklist for securing the lost SIM, email account, GitHub, hosting provider, and Supabase.
   - Do not store recovery codes or provider passwords in the website database.

3. **Paya assistant reconnection**
   - Keep the assistant integration configuration documented and version-controlled without secrets.
   - After the owner regains their ChatGPT account, provide a guided reconnect procedure.
   - The owner generates fresh API credentials in the hosting provider's secret settings and authorizes the assistant again.
   - ChatGPT account recovery itself must use OpenAI's official account recovery process; Paya cannot bypass it.

4. **Website and data continuity**
   - Keep source code in GitHub with protected main branch and reviewable changes.
   - Add automated database backups using a supported Supabase backup/export method and verify restore procedures.
   - Back up uploaded audio/artwork storage separately; database backups alone do not preserve storage objects.
   - Keep backup encryption keys separate from the production database and document who can restore them.
   - Monitor backup success and alert the owner when a backup is stale or fails.

5. **Emergency status page**
   - Display non-secret service health, last verified backup time, assistant integration status, and recovery instructions.
   - Never display environment variables, bearer tokens, password hashes, private user data, or Supabase service-role credentials.

## Required owner setup before activation

- Confirm a recovery email address that is independent of the Paya management inbox.
- Verify control of that recovery email using a one-time code.
- Generate and store offline recovery codes in a safe place outside the phone.
- Confirm where encrypted database and storage backups will be retained.
- Approve an email-delivery provider and any associated costs before enabling recovery emails or alerts.

## Implementation order

1. Review current authentication, database schema, and storage layout.
2. Design recovery tables and one-time-token lifecycle; do not run migrations against production without explicit approval.
3. Implement owner-only recovery endpoints with token hashing, expiry, one-time use, throttling, session revocation, and audit logging.
4. Build a mobile-friendly Recovery Centre UI that never exposes secrets.
5. Implement database and object-storage backup jobs, retention, encryption, and restore tests.
6. Add assistant credential rotation/reconnection instructions and health checks.
7. Test in a non-production environment, including lost-phone and lost-email scenarios.
8. Present test results and a deployment checklist for owner approval.

## Safety boundaries

- No hidden administrator account, password bypass, or recovery shortcut.
- No email or SMS sent until the owner approves the provider, recipient list, message, and test.
- No production database migration, backup overwrite, credential rotation, merge to `main`, or deployment without explicit owner approval.
- Do not put secrets, recovery codes, private keys, or personal account data in GitHub.
