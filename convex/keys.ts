import { ConvexError, v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { hashPurchaseKey } from "./purchaseKey";
import { isPurchaseKey } from "./validation";

export const MISSING_KEY = "Enter the purchase key from your GiftPot email.";
export const INVALID_KEY = "That purchase key isn't valid. Check that you copied all of it.";
export const USED_KEY = "That purchase key has already been used for a pot.";

const HASH_PATTERN = /^[0-9a-f]{64}$/;

// Checks a buyer's key and returns its row, without marking it used. The caller marks it in the
// same mutation that inserts the pot, so a refused pot leaves the key unused.
export async function findUnusedPurchaseKey(ctx: MutationCtx, key: string | undefined) {
  const text = key?.trim() ?? "";
  if (text === "") throw new ConvexError(MISSING_KEY);
  if (!isPurchaseKey(text)) throw new ConvexError(INVALID_KEY);
  const keyHash = await hashPurchaseKey(text);
  const row = await ctx.db
    .query("purchaseKeys")
    .withIndex("by_key_hash", (q) => q.eq("keyHash", keyHash))
    .unique();
  if (!row) throw new ConvexError(INVALID_KEY);
  if (row.redeemedPotId !== undefined) throw new ConvexError(USED_KEY);
  return row._id;
}

export async function bindPurchaseKey(ctx: MutationCtx, keyId: Id<"purchaseKeys">, potId: Id<"pots">) {
  await ctx.db.patch(keyId, { redeemedPotId: potId, redeemedAt: Date.now() });
}

// Provisioning only: an internal function, so no app client can call it. The operator hashes the
// keys with scripts/make-purchase-keys.mjs and runs this with the Convex CLI or dashboard. Hashes
// already present are skipped, so a used key is never made usable again.
export const importKeyHashes = internalMutation({
  args: { hashes: v.array(v.string()) },
  handler: async (ctx, args) => {
    const unique = [...new Set(args.hashes)];
    if (!unique.every((keyHash) => HASH_PATTERN.test(keyHash))) {
      throw new ConvexError("Each key hash must be 64 lowercase hex characters.");
    }
    let added = 0;
    for (const keyHash of unique) {
      const existing = await ctx.db
        .query("purchaseKeys")
        .withIndex("by_key_hash", (q) => q.eq("keyHash", keyHash))
        .unique();
      if (existing) continue;
      await ctx.db.insert("purchaseKeys", { keyHash });
      added += 1;
    }
    return { added };
  },
});
