# Paya Owner Earnings Wallet (development only)

## Purpose
Paya can display an internal Owner Earnings Wallet inside the management website. The balance stays as an accounting balance in Paya; this feature does not automatically send money to a bank or mobile-money account.

## Important money rule
A song download is an activity metric, not a source of money. Paya must receive money from a real payer before any amount can be credited. This foundation supports:
- small paid-download fees (only after a payment provider is connected and the Owner enables the price),
- optional listener tips,
- paid supporter subscriptions,
- direct sponsorships,
- verified ad-network revenue (optional; ads are not required),
- audited manual adjustments.

No download charge, tip checkout, subscription charge, ad placement, or payout is enabled by this foundation. Ordinary downloads remain unchanged and free. Never credit the wallet merely because a download counter increased.

## Wallet behaviour
- The wallet is an internal ledger, not a bank account or stored-value payment service.
- Amounts are recorded in currency minor units and grouped by currency; do not combine UGX and KES into one total.
- Only confirmed, verified income contributes to the available balance. Pending items are shown separately. Reversals use negative ledger entries and preserve history.
- Duplicate external payment references are rejected by a unique index.
- Management may view operational earnings reports. Owner retains control of any future payment-provider credentials, pricing activation, and payout/withdrawal settings.
- No withdrawal or transfer feature is included. The Owner can leave the balance recorded inside Paya.

## Database
Migration: `supabase/migrations/20261227_paya_owner_earnings_wallet.sql`.
The ledger is private under RLS and accessible only through the trusted server service role. Do not expose service-role credentials in browser code.

## Not live
This is a development-branch foundation only. The SQL migration has not been applied to production, the website has not been deployed, and no real income source is connected. Before earning can start, the Owner must choose and approve a real funding method and its price/terms. A payment provider may charge transaction fees and may require business verification.
