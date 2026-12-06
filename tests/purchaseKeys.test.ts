import { convexTest } from "convex-test";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { hashPurchaseKey } from "../convex/purchaseKey";
import * as keys from "../convex/keys";

const modules = import.meta.glob("../convex/**/*.ts");

const keyA = "AAAAAAAAAAAAAAAAAAAAAAAA";
const keyB = "BBBBBBBBBBBBBBBBBBBBBBBB";
const keyC = "CCCCCCCCCCCCCCCCCCCCCCCC";

const fields = {
  title: "Maya's 30th",
  occasion: "birthday",
  note: "Chip in for the trip.",
  targetCents: 20000,
  paymentUrl: "https://pay.example.com/maya",
};

const editToken = "b".repeat(43);

async function setup(keys: string[] = [keyA, keyB]) {
  const t = convexTest(schema, modules);
  await t.mutation(internal.keys.importKeyHashes, { hashes: await Promise.all(keys.map(hashPurchaseKey)) });
  return t;
}

// The stored rows, read the way the server reads them, to check what is kept and what is bound.
function keyRows(t: Awaited<ReturnType<typeof setup>>) {
  return t.run((ctx) => ctx.db.query("purchaseKeys").collect());
}

describe("purchase keys", () => {
  it("hashes a key with SHA-256 in hex, the same as Node's digest", async () => {
    const expected = createHash("sha256").update(keyA).digest("hex");
    expect(await hashPurchaseKey(keyA)).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
  });

  it("accepts a valid unused key, makes the pot, and binds the key to that pot", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId: "p1".padEnd(22, "x"), editToken });

    const pot = await t.run((ctx) => ctx.db.query("pots").unique());
    const [row] = await keyRows(t);
    expect(row.redeemedPotId).toBe(pot!._id);
    expect(typeof row.redeemedAt).toBe("number");
  });

  it("accepts a key with spaces around it, as a buyer pastes it", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey: `  ${keyA}  `, shareId: "p1".padEnd(22, "x"), editToken });
    expect(await t.query(api.pots.getPublic, { shareId: "p1".padEnd(22, "x") })).not.toBeNull();
  });

  it("refuses a missing key, whether omitted or blank, and makes no pot", async () => {
    const t = await setup();
    const shareId = "m1".padEnd(22, "x");
    await expect(t.mutation(api.pots.create, { ...fields, shareId, editToken })).rejects.toThrow(
      "Enter the purchase key from your GiftPot email.",
    );
    await expect(t.mutation(api.pots.create, { ...fields, purchaseKey: "  ", shareId, editToken })).rejects.toThrow(
      "Enter the purchase key",
    );
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
  });

  it("refuses a key of the wrong shape without looking it up", async () => {
    const t = await setup();
    const shareId = "i1".padEnd(22, "x");
    await expect(t.mutation(api.pots.create, { ...fields, purchaseKey: "short", shareId, editToken })).rejects.toThrow(
      "That purchase key isn't valid",
    );
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
  });

  it("refuses a well-formed key that was never provisioned", async () => {
    const t = await setup();
    const shareId = "u1".padEnd(22, "x");
    await expect(t.mutation(api.pots.create, { ...fields, purchaseKey: keyC, shareId, editToken })).rejects.toThrow(
      "That purchase key isn't valid",
    );
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
  });

  it("refuses a key that already made a pot, and leaves the first pot alone", async () => {
    const t = await setup();
    const first = "r1".padEnd(22, "x");
    const second = "r2".padEnd(22, "x");
    await t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId: first, editToken });
    await expect(
      t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId: second, editToken: "d".repeat(43) }),
    ).rejects.toThrow("That purchase key has already been used");

    expect(await t.query(api.pots.getPublic, { shareId: second })).toBeNull();
    expect(await t.query(api.pots.getPublic, { shareId: first })).toMatchObject({ title: "Maya's 30th" });
  });

  it("does not spend a key on a pot that a later check refuses", async () => {
    const t = await setup();
    const shareId = "f1".padEnd(22, "x");
    await expect(
      t.mutation(api.pots.create, { ...fields, paymentUrl: "http://pay.example.com", purchaseKey: keyA, shareId, editToken }),
    ).rejects.toThrow("The payment link must start with https://.");

    await t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).not.toBeNull();
  });

  it("stores only digests, never the plain key, and no public read exposes the keys", async () => {
    const t = await setup();
    const shareId = "s1".padEnd(22, "x");
    await t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId, editToken });

    const stored = JSON.stringify(await keyRows(t));
    expect(stored).not.toContain(keyA);
    expect(stored).not.toContain(keyB);
    expect(JSON.stringify(await t.query(api.pots.getPublic, { shareId }))).not.toContain("redeemed");
    // The import is registered as internal, so no app client can call it.
    expect((keys.importKeyHashes as { isInternal?: boolean }).isInternal).toBe(true);
  });

  it("imports hashes once: a repeat import adds nothing and cannot revive a used key", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId: "v1".padEnd(22, "x"), editToken });

    const again = await t.mutation(internal.keys.importKeyHashes, { hashes: [await hashPurchaseKey(keyA)] });
    expect(again).toEqual({ added: 0 });
    await expect(
      t.mutation(api.pots.create, { ...fields, purchaseKey: keyA, shareId: "v2".padEnd(22, "x"), editToken }),
    ).rejects.toThrow("already been used");
  });

  it("refuses a malformed hash on import and adds nothing from that batch", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.mutation(internal.keys.importKeyHashes, { hashes: [await hashPurchaseKey(keyC), "not-a-hash"] }),
    ).rejects.toThrow("64 lowercase hex");
    expect(await keyRows(t)).toHaveLength(0);
  });
});
