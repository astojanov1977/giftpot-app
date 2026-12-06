import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { hashPurchaseKey } from "../convex/purchaseKey";

const modules = import.meta.glob("../convex/**/*.ts");

const shareId = "a".repeat(22);
const editToken = "b".repeat(43);
const otherToken = "c".repeat(43);
const purchaseKey = "K".repeat(24);
const otherKey = "L".repeat(24);

const fields = {
  title: "Maya's 30th",
  occasion: "birthday",
  note: "Chip in for the trip.",
  targetCents: 20000,
  paymentUrl: "https://pay.example.com/maya",
};

// Each test starts with both keys provisioned, the way the operator's import would leave them.
async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.keys.importKeyHashes, {
    hashes: await Promise.all([purchaseKey, otherKey].map(hashPurchaseKey)),
  });
  return t;
}

describe("pots", () => {
  it("creates a pot and returns it publicly without the edit token", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });

    const pot = await t.query(api.pots.getPublic, { shareId });
    expect(pot).toMatchObject({ shareId, title: "Maya's 30th", targetCents: 20000, paymentUrl: fields.paymentUrl });
    expect(pot).not.toHaveProperty("editToken");
    expect(JSON.stringify(pot)).not.toContain(editToken);
  });

  it("never returns the edit token from public reads, even with the share id", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    const pot = await t.query(api.pots.getPublic, { shareId });
    expect(Object.values(pot ?? {})).not.toContain(editToken);
  });

  it("returns null for an unknown or malformed share id", async () => {
    const t = await setup();
    expect(await t.query(api.pots.getPublic, { shareId: "z".repeat(22) })).toBeNull();
    expect(await t.query(api.pots.getPublic, { shareId: "../etc/passwd" })).toBeNull();
  });

  it("refuses to create with a bad payment link and stores nothing", async () => {
    const t = await setup();
    await expect(
      t.mutation(api.pots.create, { ...fields, paymentUrl: "http://pay.example.com", purchaseKey, shareId, editToken }),
    ).rejects.toThrow("The payment link must start with https://.");
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
  });

  it("refuses a share id or edit token of the wrong shape", async () => {
    const t = await setup();
    await expect(t.mutation(api.pots.create, { ...fields, purchaseKey, shareId: "short", editToken })).rejects.toThrow();
    await expect(t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken: "short" })).rejects.toThrow();
  });

  it("refuses a second pot with the same share id", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    await expect(
      t.mutation(api.pots.create, { ...fields, purchaseKey: otherKey, shareId, editToken: otherToken }),
    ).rejects.toThrow("Something went wrong making the pot");
  });

  it("gives the edit view only to the edit token holder", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });

    const mine = await t.query(api.pots.getForEdit, { shareId, editToken });
    expect(mine).toMatchObject({ title: "Maya's 30th" });
    expect(mine).not.toHaveProperty("editToken");
    expect(await t.query(api.pots.getForEdit, { shareId, editToken: otherToken })).toBeNull();
    expect(await t.query(api.pots.getForEdit, { shareId: "z".repeat(22), editToken })).toBeNull();
  });

  it("updates a pot with the edit token and can clear the target", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    await t.mutation(api.pots.update, {
      shareId,
      editToken,
      title: "Maya's 31st",
      occasion: "other",
      note: "",
      paymentUrl: "https://pay.example.com/new",
    });

    const pot = await t.query(api.pots.getPublic, { shareId });
    expect(pot).toMatchObject({ title: "Maya's 31st", occasion: "other", note: "", paymentUrl: "https://pay.example.com/new" });
    expect(pot).not.toHaveProperty("targetCents");
  });

  it("refuses an update without the matching edit token and changes nothing", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    await expect(
      t.mutation(api.pots.update, { ...fields, title: "Hacked", shareId, editToken: otherToken }),
    ).rejects.toThrow("This edit link doesn't match");
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ title: "Maya's 30th" });
  });

  it("refuses an update that breaks a rule", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    await expect(
      t.mutation(api.pots.update, { ...fields, targetCents: 5, shareId, editToken }),
    ).rejects.toThrow("The target must be between");
  });

  it("edits a pot made with a key without needing the key again", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    await t.mutation(api.pots.update, { ...fields, title: "Maya's 31st", shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ title: "Maya's 31st" });
  });

  it("stores one gift item link and returns it publicly and to the edit view", async () => {
    const t = await setup();
    const imageUrls = ["https://photos.example.com/maya-gift.jpg"];
    await t.mutation(api.pots.create, { ...fields, imageUrls, purchaseKey, shareId, editToken });

    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ imageUrls });
    expect(await t.query(api.pots.getForEdit, { shareId, editToken })).toMatchObject({ imageUrls });
  });

  it("stores three gift item links in order", async () => {
    const t = await setup();
    const imageUrls = ["https://a.example.com/1.jpg", "https://b.example.com/2.jpg", "https://c.example.com/3.jpg"];
    await t.mutation(api.pots.create, { ...fields, imageUrls, purchaseKey, shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ imageUrls });
  });

  it("creates a pot with no gift item links when the list is empty", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, imageUrls: [], purchaseKey, shareId, editToken });
    const pot = await t.query(api.pots.getPublic, { shareId });
    expect(pot).not.toHaveProperty("imageUrls");
  });

  it("refuses a create with more than three links, stores nothing, and leaves the key unused", async () => {
    const t = await setup();
    const imageUrls = ["a", "b", "c", "d"].map((x) => `https://photos.example.com/${x}.jpg`);
    await expect(t.mutation(api.pots.create, { ...fields, imageUrls, purchaseKey, shareId, editToken })).rejects.toThrow(
      "Add up to 3 gift item links, one per line. You have 4.",
    );
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).not.toBeNull();
  });

  it("refuses a create with a bad link, names its item, and leaves the key unused", async () => {
    const t = await setup();
    await expect(
      t.mutation(api.pots.create, {
        ...fields,
        imageUrls: ["https://photos.example.com/a.jpg", "http://photos.example.com/x.jpg"],
        purchaseKey,
        shareId,
        editToken,
      }),
    ).rejects.toThrow("Gift item link 2 must start with https://.");
    expect(await t.query(api.pots.getPublic, { shareId })).toBeNull();
    await t.mutation(api.pots.create, { ...fields, purchaseKey, shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).not.toBeNull();
  });

  it("saves new links on edit, and clears all of them when the list is empty", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, imageUrls: ["https://photos.example.com/a.jpg"], purchaseKey, shareId, editToken });

    const next = ["https://photos.example.com/b.jpg", "https://photos.example.com/c.jpg"];
    await t.mutation(api.pots.update, { ...fields, imageUrls: next, shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ imageUrls: next });

    await t.mutation(api.pots.update, { ...fields, imageUrls: [], shareId, editToken });
    expect(await t.query(api.pots.getPublic, { shareId })).not.toHaveProperty("imageUrls");
    expect(await t.query(api.pots.getForEdit, { shareId, editToken })).not.toHaveProperty("imageUrls");
  });

  it("refuses an edit with more than three links and keeps the saved ones", async () => {
    const t = await setup();
    const saved = ["https://photos.example.com/a.jpg", "https://photos.example.com/b.jpg"];
    await t.mutation(api.pots.create, { ...fields, imageUrls: saved, purchaseKey, shareId, editToken });
    const five = ["a", "b", "c", "d", "e"].map((x) => `https://photos.example.com/${x}.jpg`);
    await expect(t.mutation(api.pots.update, { ...fields, imageUrls: five, shareId, editToken })).rejects.toThrow(
      "You have 5.",
    );
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ imageUrls: saved });
  });

  it("refuses an edit with a link on a private host and keeps the saved one", async () => {
    const t = await setup();
    await t.mutation(api.pots.create, { ...fields, imageUrls: ["https://photos.example.com/a.jpg"], purchaseKey, shareId, editToken });
    await expect(
      t.mutation(api.pots.update, { ...fields, imageUrls: ["https://localhost/a.jpg"], shareId, editToken }),
    ).rejects.toThrow("Gift item link 1 needs a picture page with a public web address.");
    expect(await t.query(api.pots.getPublic, { shareId })).toMatchObject({ imageUrls: ["https://photos.example.com/a.jpg"] });
  });

  it("reads an older pot saved before the gift item links existed, with none", async () => {
    const t = await setup();
    // A row written the way the app stored pots before this field, with no imageUrls key at all.
    await t.run(async (ctx) => {
      await ctx.db.insert("pots", {
        shareId,
        editToken,
        title: "Old pot",
        occasion: "farewell",
        note: "",
        paymentUrl: "https://pay.example.com/old",
        createdAt: 1,
        updatedAt: 1,
      });
    });

    const pot = await t.query(api.pots.getPublic, { shareId });
    expect(pot).toMatchObject({ title: "Old pot", paymentUrl: "https://pay.example.com/old" });
    expect(pot).not.toHaveProperty("imageUrls");
    expect(await t.query(api.pots.getForEdit, { shareId, editToken })).not.toHaveProperty("imageUrls");
  });
});
