import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { QA_POTS, deleteMatchingQaPots, type QaPotTarget } from "../convex/qaCleanup";

const modules = import.meta.glob("../convex/**/*.ts");

const QA_URL = "https://pay.example.com/qa-edit-check";

function pot(overrides: { title: string; paymentUrl: string }, n: number) {
  return {
    shareId: String(n).repeat(22),
    editToken: String(n).repeat(43),
    title: overrides.title,
    occasion: "birthday",
    note: "Chip in for the trip.",
    targetCents: 20000,
    paymentUrl: overrides.paymentUrl,
    createdAt: 1,
    updatedAt: 1,
  };
}

// Inserts the three approved QA rows and one unrelated pot, returning the targets for them.
async function seed(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const qa: QaPotTarget[] = [];
    const titles = QA_POTS.map((p) => p.title);
    for (const [i, title] of titles.entries()) {
      const id = await ctx.db.insert("pots", pot({ title, paymentUrl: QA_URL }, i + 1));
      qa.push({ id, title, paymentUrl: QA_URL });
    }
    const unrelated = await ctx.db.insert("pots", pot({ title: "Maya's 30th", paymentUrl: "https://pay.example.com/maya" }, 7));
    return { qa, unrelated };
  });
}

async function present(t: ReturnType<typeof convexTest>, id: Id<"pots">) {
  return await t.run((ctx) => ctx.db.get(id));
}

describe("qaCleanup", () => {
  it("hardcodes exactly the three approved ID, title and payment link triples", () => {
    expect(QA_POTS).toEqual([
      { id: "j574xcexe0z7xckt3yewbzewgx8kjzn7", title: "QA test pot (edit check)", paymentUrl: QA_URL },
      { id: "j57f570amkpcx2j8hqv1sd2ykn8kjzyj", title: "QA edit check local (edited)", paymentUrl: QA_URL },
      { id: "j5791zp3fc5zj1t76a6t2db9tn8kjpjz", title: "QA edit check live (edited)", paymentUrl: QA_URL },
    ]);
  });

  it("deletes exact matches and leaves an unrelated pot", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);

    const result = await t.run((ctx) => deleteMatchingQaPots(ctx, qa));

    expect(result.deleted).toEqual(qa.map((row) => row.id));
    for (const row of qa) expect(await present(t, row.id)).toBeNull();
    expect(await present(t, unrelated)).toMatchObject({ title: "Maya's 30th" });
  });

  it("aborts with no deletion when one row's title differs, even if the others match", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);
    await t.run((ctx) => ctx.db.patch(qa[2].id, { title: "Maya's 30th (renamed)" }));

    await expect(t.run((ctx) => deleteMatchingQaPots(ctx, qa))).rejects.toThrow("Nothing was deleted");

    expect(await present(t, qa[0].id)).not.toBeNull();
    expect(await present(t, qa[1].id)).not.toBeNull();
    expect(await present(t, qa[2].id)).toMatchObject({ title: "Maya's 30th (renamed)" });
    expect(await present(t, unrelated)).toMatchObject({ title: "Maya's 30th" });
  });

  it("aborts with no deletion when one row's payment link differs", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);
    await t.run((ctx) => ctx.db.patch(qa[0].id, { paymentUrl: "https://pay.example.com/other" }));

    await expect(t.run((ctx) => deleteMatchingQaPots(ctx, qa))).rejects.toThrow("Nothing was deleted");

    expect(await present(t, qa[0].id)).toMatchObject({ paymentUrl: "https://pay.example.com/other" });
    expect(await present(t, qa[1].id)).not.toBeNull();
    expect(await present(t, qa[2].id)).not.toBeNull();
    expect(await present(t, unrelated)).not.toBeNull();
  });

  it("aborts with no deletion when one target is missing, even if the others match", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);
    const gone = qa[1].id;
    await t.run((ctx) => ctx.db.delete(gone));

    await expect(t.run((ctx) => deleteMatchingQaPots(ctx, qa))).rejects.toThrow("Nothing was deleted");

    expect(await present(t, qa[0].id)).not.toBeNull();
    expect(await present(t, qa[2].id)).not.toBeNull();
    expect(await present(t, unrelated)).not.toBeNull();
  });

  it("aborts with no deletion when the same pot is named twice", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);

    await expect(t.run((ctx) => deleteMatchingQaPots(ctx, [qa[0], qa[0], qa[1]]))).rejects.toThrow("Nothing was deleted");

    expect(await present(t, qa[0].id)).not.toBeNull();
    expect(await present(t, qa[1].id)).not.toBeNull();
    expect(await present(t, unrelated)).not.toBeNull();
  });

  // convex-test issues its own ID format, so the production IDs above are not valid here and the
  // real mutation refuses before deleting anything. Whether they resolve in production is not tested
  // locally: that needs a read-only check against the live deployment. The exact-match path through
  // the wrapper is therefore covered by the helper tests above, not by this one.
  it("the deployed mutation refuses on IDs this deployment does not know, and deletes nothing", async () => {
    const t = convexTest(schema, modules);
    const { qa, unrelated } = await seed(t);

    await expect(t.mutation(internal.qaCleanup.deleteApprovedQaPots, {})).rejects.toThrow("Nothing was deleted");

    for (const row of qa) expect(await present(t, row.id)).not.toBeNull();
    expect(await present(t, unrelated)).toMatchObject({ title: "Maya's 30th" });
  });
});
