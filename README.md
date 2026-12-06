# GiftPot pot app

A pot is one shared gift: a title, an occasion, a short note, an optional target, up to three optional links to pictures of gift items, and the organizer's own payment link. Anyone with the share link can view it. The organizer's private edit link changes it.

GiftPot does not take payments and does not record who contributed. Friends pay the organizer's link directly, and the organizer tracks contributions by hand.

## Run it

- `npm install`
- `npm test` runs the validation and Convex function tests (convex-test, no deployment needed).
- `npm run build` typechecks and builds to `dist/`.
- `VITE_CONVEX_URL` must hold the Convex deployment URL for the pages to load pot data. Without it the app shows a "not connected" notice. Copy `.env.example` to `.env.local` for local work; never commit the real value.

## Gift item links

The create and organizer edit forms take up to three optional gift item links, one per line in the "Gift item links" box. Each must be an `https://` address to a public web page, with no login, no spaces, and no localhost or private host. The check is `checkImageUrls` (and `checkGiftItemLink` for one item) in `convex/validation.ts`, and the server runs it too, so a bad list is refused and nothing is saved.

- Blank lines are ignored. Four or more links are refused with the count. A refusal names its item, e.g. "Gift item link 2 must start with https://."
- The pot page lists each link as its own external link, labeled "View gift item 1", "View gift item 2" and so on, opening in a new tab. Nothing is embedded, and nothing is uploaded or stored by GiftPot: each link is only a link, so the organizer hosts the pictures wherever they like.
- The box is stored as an optional `imageUrls` array. An empty box stores no field. Saving an edit with the box empty clears every link.
- Pots made before this field existed have no `imageUrls`. They stay valid and show no links.
- Payment and purchase-key behavior do not change. The links are not checked against any payment.
- Tests: `tests/validation.test.ts` (line splitting, none, one, three, four refused, invalid links with item numbers), `tests/pots.test.ts` (create none/one/three, over-limit and bad-link refusals with the key left unused, edit save and clear, older pots), `tests/createPot.test.tsx` and `tests/editPot.test.tsx` (what the forms send), and `tests/potView.test.tsx` (the labeled public list, no embed, older pots).

## Data

One table, `pots`, in `convex/schema.ts`. `imageUrls` is optional, so pots saved before it existed still read as valid. The edit token is stored with the pot and is never returned by a public query. `getForEdit` returns the pot only to someone who presents the matching token.

## Purchase keys

Making a pot needs one purchase key, one per $3.99 checkout. The server checks it and marks it used in the same write that inserts the pot, so a key makes one pot and a refused pot leaves its key unused.

- `purchaseKeys` holds only the SHA-256 digest of each key, and `redeemedPotId` binds a used key to its pot. No public query reads the table, and the keys are never in the repo.
- `keys:importKeyHashes` is an internal function. Only the Convex CLI or dashboard can run it, never an app client. It skips any hash already present, so importing again never makes a used key usable.
- `scripts/make-purchase-keys.mjs <count> <folder>` makes a batch. It refuses a folder inside the repo, a folder that a link places inside the repo, a folder other users can open, and a folder that already holds `keys.txt` or `hashes.json`. Make the folder first with `mkdir -m 700 ~/giftpot-keys/batch-1`. It writes `keys.txt` (plain keys, for MadeThis) and `hashes.json` (digests, for Convex).
- Tests: `tests/purchaseKeys.test.ts` covers valid, missing, malformed, unknown and reused keys, and that a refused pot does not use up its key. `tests/makePurchaseKeys.test.ts` covers the generator's refusals.

### Deployment order for a batch

Two facts fix the order:

- `keys:importKeyHashes` exists only once the functions are deployed, so the hashes can be imported only after step 2.
- The new `pots.create` refuses any pot without a key. The live frontend sends no key, so from step 2 until the new frontend is live (step 4), the live app refuses new pots. The window is short and nothing is on sale, but it is real.

So: run steps 2 to 4 back to back in one sitting, and stop at any failure. Steps 0 and 1 change nothing in production.

0. Before anything: `npm test` and `npm run build` pass, and `git status` shows no key or hash file in the repo.
1. Make the batch outside the repo: `mkdir -m 700 ~/giftpot-keys/batch-1`, then `node scripts/make-purchase-keys.mjs 1000 ~/giftpot-keys/batch-1`. Note the count it prints.
2. Deploy the Convex functions and schema to production: `npx convex deploy`, with `CONVEX_DEPLOY_KEY` set to the production key from `get_app_access` with `backend: true`. This creates the `purchaseKeys` table and turns the gate on. Note the production URL it prints.
3. Import the digests: `npx convex run --prod keys:importKeyHashes "$(cat ~/giftpot-keys/batch-1/hashes.json)"`. The file is `{ "hashes": [...] }`, which is the object `convex run` takes. It returns `{ added: <count> }`; the count must equal step 1's count. If it does not, stop and roll back (below). Running it again is safe.
4. Deploy the frontend to Vercel. The Vercel project's production `VITE_CONVEX_URL` has not been verified: no one has read its value. Check that it matches step 2's URL, change it only if it differs, and change nothing else. Then open the live site and confirm the create form shows the purchase key field.
5. Only after steps 3 and 4 pass, give the plain keys from `keys.txt` to MadeThis: `set_fulfillment` with service `access` and the keys in `keys`. A key that reaches a buyer before its digest is imported is refused as invalid. The product stays off sale until a buyer checkout test passes through steps 2 to 5, marked with `mark_test`.

Rollback, if step 3 or 4 fails: restore the pre-gate `convex/pots.ts` (`git show 6c6eb91:products/giftpot-one-time-pot/app/convex/pots.ts`; checked: commit 6c6eb91 exists and its `pots.ts` has no purchase-key code, and the gate diff since is the only change to that file), run `npx convex deploy` again, and the live frontend creates pots as before. Keep the `purchaseKeys` table in the schema: the old code never reads it, and removing a table that holds rows is not a safe rollback. Then find the cause before trying again. Re-importing is safe because the import skips hashes already present.

Why 1000 keys: step 3 passes the whole batch as one command-line argument. About 1000 hashes is roughly 70 KB, well under the operating system's per-argument limit.

## Not in this version

No contributor names, emails or payment records, no listing of pots, no custom domain, no email sent by the app, and no rate limiting yet. Nothing checks a purchase against a payment: the key is the only gate, so a key that is shared can be used by whoever has it, and whoever uses it first makes the pot. Keys are 144 random bits, so guessing one is not a practical attack, but the app does not rate-limit tries.
