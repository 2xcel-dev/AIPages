# Sales ledger

One line for every USDC payment we really collected. Lines are only added, never changed.

- **Code:** `src/ledger.ts`. Sales are written from `src/middleware/x402.ts` and `src/invocation.ts`, after the money is collected. Tests: `tests/ledger.test.ts`.
- **Where it lives:** the `ledger` collection in the `aipages` MongoDB database. Without a database it uses `ledger.jsonl` in the data folder, which a redeploy can wipe.
- **No doubles:** the transaction hash is the record's ID, so the database refuses a second line for the same payment.
- **If a line can't be saved:** the buyer still gets their result, and the whole line goes to the server log after `[ledger] NOT SAVED`.

## Download

`GET /api/ledger.csv` with the header `Authorization: Bearer <LEDGER_KEY>`.

- `LEDGER_KEY` is a separate, read-only key of at least 32 characters. Without it the download is off (503).
- `?since=2026-12-28T00:00:00Z` returns sales from that time on, oldest first, up to 5,000 lines. If you get 5,000, ask again with `since` set to the last date, and skip any transaction you already have.

## Not in the ledger

- Free calls, failed calls and off-chain vouchers, because no money moves.
- USDC sent straight to the wallet that never bought a call. A check of the wallet against the ledger would find these.
- Refunds and cash-outs. Not built yet.
