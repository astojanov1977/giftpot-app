import { ConvexError } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

// The three unique QA pots the owner approved for removal. Each is matched by its exact ID, title
// and payment link together. Nothing here comes from a caller, so no app client can name a row.
const QA_PAYMENT_URL = "https://pay.example.com/qa-edit-check";

export const QA_POTS = [
  { id: "j574xcexe0z7xckt3yewbzewgx8kjzn7", title: "QA test pot (edit check)", paymentUrl: QA_PAYMENT_URL },
  { id: "j57f570amkpcx2j8hqv1sd2ykn8kjzyj", title: "QA edit check local (edited)", paymentUrl: QA_PAYMENT_URL },
  { id: "j5791zp3fc5zj1t76a6t2db9tn8kjpjz", title: "QA edit check live (edited)", paymentUrl: QA_PAYMENT_URL },
];

export interface QaPotTarget {
  id: Id<"pots">;
  title: string;
  paymentUrl: string;
}

// Fails closed. Every target must be distinct and must re-read as a row whose title and payment link
// match exactly. A missing row or a mismatch refuses the whole run before anything is deleted.
export async function deleteMatchingQaPots(ctx: MutationCtx, targets: QaPotTarget[]) {
  if (new Set(targets.map((target) => target.id)).size !== targets.length) {
    throw new ConvexError("Refused: the approved QA list names the same pot twice. Nothing was deleted.");
  }
  const rows: Id<"pots">[] = [];
  for (const target of targets) {
    const row = await ctx.db.get(target.id);
    if (!row) throw new ConvexError(`Refused: pot ${target.id} is missing. Nothing was deleted.`);
    if (row.title !== target.title || row.paymentUrl !== target.paymentUrl) {
      throw new ConvexError(`Refused: pot ${target.id} no longer matches its approved QA record. Nothing was deleted.`);
    }
    rows.push(row._id);
  }
  for (const id of rows) await ctx.db.delete(id);
  return { deleted: rows.map(String) };
}

// Run once, by hand, from the Convex dashboard or CLI, after the owner's approval. Internal only.
export const deleteApprovedQaPots = internalMutation({
  args: {},
  handler: async (ctx) => {
    const targets = QA_POTS.map((pot) => {
      const id = ctx.db.normalizeId("pots", pot.id);
      if (!id) throw new ConvexError(`Refused: ${pot.id} is not a pot ID in this deployment. Nothing was deleted.`);
      return { ...pot, id };
    });
    return await deleteMatchingQaPots(ctx, targets);
  },
});
