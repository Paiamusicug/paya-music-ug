# Paya Wallet — free listening and downloads

## Owner promise
Listening and downloads remain free. Paya does not charge listeners to stream or download a song. No adverts are required for access to music.

## How Paya can earn
1. Advertiser payments: businesses pay Paya for approved campaigns. A campaign view or playback is a delivery metric, not automatically money.
2. Ad-network revenue: if an ad partner is connected, only its verified payable reports or settlements may be entered as income. Never credit an estimated amount for an impression, click, stream, or download.
3. Sponsorships: confirmed money received from sponsors can be recorded and allocated to campaigns or the download-reward pool.
4. Other real receipts: future tips, partnerships, and other confirmed income can be recorded when payment is received.

## Advert-supported downloads
A sponsored advert may be placed in a permitted, clearly labelled position around a song page or download journey, but it must not block the download, force a click, autoplay sound, or mislead a visitor. The advertiser/ad partner's contract determines whether a served impression, completed video, click, or other event is payable. Paya must not assume every advert beside a download earns money.

## Every 10 downloaders reward
- Milestones are per song and every 10 distinct registered accounts.
- The database stores unique account IDs per song; repeat downloads by one account do not count again.
- Guest downloads are not counted as verified unique people in this first version.
- Reaching 10 creates an unfunded milestone only. It does not create money.
- Owner must first record a real sponsor receipt/allocation. Only then may a reward be funded and credited.
- No reward amount is configured. Owner approval is required for amount and currency.

## Wallet accounting
- Internal accounting ledger only; no bank or mobile-money payout is included.
- Balances are separated by currency (UGX and KES are never added together).
- Only confirmed real receipts contribute to earned balance.
- Every receipt requires a unique external reference and supporting description. Duplicate references are rejected.
- Advert delivery metrics and real cash receipts are separate.
- Management read access can view reports. Only the separate Owner credential can record/confirm receipts.

## Technical state
- The existing paya_earnings_ledger stores verified receipts.
- paya_download_reward_milestones stores the 10-download milestones and funding/credit state.
- paya_song_verified_downloaders stores one registered account per song for deduplication.
- The management API exposes a read-only earnings summary and Owner-only receipt-entry endpoint.
- The public download route still needs a tested authenticated identity handoff to populate verified downloaders and create milestones. Advert delivery/billing also needs a real advertiser or ad-network contract and reconciliation. Until then, no download milestones or advert events are automatically credited.
- This work is on paya-manager-plugin only. SQL is not applied to production; no deploy, campaign activation, or provider connection has occurred.
