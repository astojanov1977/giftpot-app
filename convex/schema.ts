import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One row per pot. editToken is private: only mutations and the edit query read it,
  // and every public query picks its fields out so it never leaves the server.
  pots: defineTable({
    shareId: v.string(),
    editToken: v.string(),
    title: v.string(),
    occasion: v.string(),
    note: v.string(),
    targetCents: v.optional(v.number()),
    paymentUrl: v.string(),
    // Up to 3 optional https links to pictures of the gift, one per item. Older pots have none; each is linked, never embedded.
    imageUrls: v.optional(v.array(v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_share_id", ["shareId"]),

  // One row per purchase key, holding only its SHA-256 digest. No public query reads this table.
  // redeemedPotId is set when the key makes its pot, and a set key is refused from then on.
  purchaseKeys: defineTable({
    keyHash: v.string(),
    redeemedPotId: v.optional(v.id("pots")),
    redeemedAt: v.optional(v.number()),
  }).index("by_key_hash", ["keyHash"]),
});

