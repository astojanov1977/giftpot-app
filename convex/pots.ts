import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { checkPotFields, isEditToken, isShareId } from "./validation";
import { bindPurchaseKey, findUnusedPurchaseKey } from "./keys";

const potArgs = {
  title: v.string(),
  occasion: v.string(),
  note: v.string(),
  targetCents: v.optional(v.number()),
  paymentUrl: v.string(),
  imageUrls: v.optional(v.array(v.string())),
};

// What anyone with the share link may read. editToken is deliberately absent.
function publicView(pot: Doc<"pots">) {
  return {
    shareId: pot.shareId,
    title: pot.title,
    occasion: pot.occasion,
    note: pot.note,
    targetCents: pot.targetCents,
    paymentUrl: pot.paymentUrl,
    imageUrls: pot.imageUrls,
    updatedAt: pot.updatedAt,
  };
}

async function findPot(ctx: QueryCtx | MutationCtx, shareId: string) {
  if (!isShareId(shareId)) return null;
  return await ctx.db
    .query("pots")
    .withIndex("by_share_id", (q) => q.eq("shareId", shareId))
    .unique();
}

export const create = mutation({
  args: { ...potArgs, shareId: v.string(), editToken: v.string(), purchaseKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (!isShareId(args.shareId) || !isEditToken(args.editToken)) {
      throw new ConvexError("Something went wrong making the pot. Please try again.");
    }
    const checked = checkPotFields(args);
    if (!checked.ok) throw new ConvexError(checked.error);
    // The key is checked before anything is written. Marking it used and inserting the pot happen
    // in this one mutation, so a refusal anywhere after this point leaves the key unused.
    const keyId = await findUnusedPurchaseKey(ctx, args.purchaseKey);
    if (await findPot(ctx, args.shareId)) {
      throw new ConvexError("Something went wrong making the pot. Please try again.");
    }
    const now = Date.now();
    const potId = await ctx.db.insert("pots", {
      ...checked.value,
      shareId: args.shareId,
      editToken: args.editToken,
      createdAt: now,
      updatedAt: now,
    });
    await bindPurchaseKey(ctx, keyId, potId);
    return { shareId: args.shareId };
  },
});

export const getPublic = query({
  args: { shareId: v.string() },
  handler: async (ctx, args) => {
    const pot = await findPot(ctx, args.shareId);
    return pot ? publicView(pot) : null;
  },
});

// Returns the pot only to someone holding its edit token; otherwise null, which says nothing
// about whether the share id exists.
export const getForEdit = query({
  args: { shareId: v.string(), editToken: v.string() },
  handler: async (ctx, args) => {
    const pot = await findPot(ctx, args.shareId);
    if (!pot || pot.editToken !== args.editToken) return null;
    return publicView(pot);
  },
});

export const update = mutation({
  args: { ...potArgs, shareId: v.string(), editToken: v.string() },
  handler: async (ctx, args) => {
    const pot = await findPot(ctx, args.shareId);
    if (!pot || pot.editToken !== args.editToken) {
      throw new ConvexError("This edit link doesn't match the pot. Check that you copied all of it.");
    }
    const checked = checkPotFields(args);
    if (!checked.ok) throw new ConvexError(checked.error);
    // replace, not patch, so clearing the target removes it.
    await ctx.db.replace(pot._id, {
      ...checked.value,
      shareId: pot.shareId,
      editToken: pot.editToken,
      createdAt: pot.createdAt,
      updatedAt: Date.now(),
    });
    return { shareId: pot.shareId };
  },
});
