# Paya Music UG Management API (branch-only integration)

The management REST API is mounted at `/api/mcp`. The MCP Streamable HTTP server is mounted at `/mcp` and exposes ChatGPT tools. It remains disabled until all three unique secrets below are configured in the hosting provider's environment settings. No live service has been changed by this branch commit.

## Authentication

Use HTTPS and send `Authorization: Bearer <key>`. Generate three independent random secrets (at least 32 characters each) and store them only in Render Environment settings:

- `PAYA_MCP_READ_KEY`: read dashboard, songs, artists and news.
- `PAYA_MCP_WRITE_KEY`: read plus update songs, artist profile fields and news.
- `PAYA_MCP_OWNER_KEY`: read/write plus access to registered user records.

The keys are compared in constant time. All three must be present, at least 32 characters, and unique or the API remains disabled. Do not commit real keys, send them in chat, or put them in browser code. Rotate a key immediately if exposed. A write key cannot read users or change account roles. This integration does not expose the Supabase service-role key.

## Endpoints

All endpoints below require a bearer key.

- `GET /api/mcp/health`
- `GET /api/mcp/dashboard`
- `GET /api/mcp/songs?page=1&limit=25&q=...` (optional `status`)
- `PATCH /api/mcp/songs/:id` (write key): title, artist, country, genre, description, cover_url, status
- `GET /api/mcp/artists?page=1&limit=25&q=...`
- `PATCH /api/mcp/artists/:id` (write key): name, bio, avatar_url, cover_url
- `GET /api/mcp/news?page=1&limit=25&status=published`
- `PATCH /api/mcp/news/:id` (write key): title, content, category, image_url, status
- `GET /api/mcp/users?page=1&limit=25&q=...` (owner key only; returns account email)

Page size is capped at 100. Requests are rate-limited and writes emit structured audit events to Render logs. No delete, role-change, payment, email-send, or scheduling endpoint is included yet; those require schema/provider review and separate safeguards.

## Activation checklist

1. Review the code on the `paya-manager-plugin` branch.
2. Confirm Render deploy settings still target the intended branch. This work has not changed Render.
3. Add the three secret values in Render Environment settings only after approval.
4. Deploy only after explicit approval.
5. Test health and read endpoints using the read key, test updates with the write key, and verify the users endpoint rejects non-owner keys.


## MCP tools

The ChatGPT-facing MCP endpoint is `POST/GET/DELETE /mcp` using Streamable HTTP. It requires one of the same bearer credentials above. Available tools:

- `paya_dashboard` — platform totals.
- `paya_list_songs` — search/list songs (up to 50 per call).
- `paya_list_artists` — list artist accounts.
- `paya_list_news` — list news.
- `paya_update_song` — edit song metadata (write or owner key).
- `paya_update_artist` — edit artist profile fields (write or owner key).
- `paya_update_news` — edit/publish/reject news (write or owner key).
- `paya_list_users` — search registered accounts including email (owner key only).

The endpoint uses the official Model Context Protocol TypeScript server SDK and Node adapter. The plugin cannot connect until this branch is deployed and the three unique credentials are securely configured in Render. No secrets are stored in GitHub.
