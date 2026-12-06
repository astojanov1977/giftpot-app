import { describe, expect, it } from "vitest";
import {
  checkImageUrls,
  checkPaymentUrl,
  checkPotFields,
  isPurchaseKey,
  parseImageUrlLines,
} from "../convex/validation";

const good = {
  title: "Maya's 30th",
  occasion: "birthday",
  note: "Let's chip in for something she'll love.",
  paymentUrl: "https://pay.example.com/organizer",
};

describe("checkPaymentUrl", () => {
  it("accepts a public https link", () => {
    expect(checkPaymentUrl("https://venmo.com/u/maya")).toEqual({ ok: true, value: "https://venmo.com/u/maya" });
  });

  it("trims spaces around the link", () => {
    expect(checkPaymentUrl("  https://pay.example.com/x  ")).toMatchObject({ ok: true });
  });

  it.each([
    ["", "Add the payment link"],
    ["http://pay.example.com", "https://"],
    ["javascript:alert(1)", "https://"],
    ["ftp://pay.example.com", "https://"],
    ["not a url", "spaces"],
    ["https://user:pass@pay.example.com", "login"],
    ["https://localhost/pay", "public web address"],
    ["https://api.localhost/pay", "public web address"],
    ["https://127.0.0.1/pay", "public web address"],
    ["https://10.0.0.5/pay", "public web address"],
    ["https://[::1]/pay", "public web address"],
    ["https://printer.local/pay", "public web address"],
    ["https://payments.internal/pay", "public web address"],
    ["https://example/pay", "public web address"],
    ["https://pay.example.com/" + "a".repeat(500), "longer"],
    ["https://pay.example.com/\u0007", "spaces"],
  ])("refuses %j", (raw, message) => {
    const result = checkPaymentUrl(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
  });
});

describe("checkPotFields", () => {
  it("accepts a full pot and trims the text", () => {
    const result = checkPotFields({ ...good, title: "  Maya's 30th  ", targetCents: 15000 });
    expect(result).toEqual({
      ok: true,
      value: { ...good, title: "Maya's 30th", targetCents: 15000 },
    });
  });

  it("allows an empty note and no target", () => {
    const result = checkPotFields({ ...good, note: "" });
    expect(result).toMatchObject({ ok: true, value: { note: "" } });
    if (result.ok) expect(result.value).not.toHaveProperty("targetCents");
  });

  it("refuses a blank or long title", () => {
    expect(checkPotFields({ ...good, title: "   " }).ok).toBe(false);
    expect(checkPotFields({ ...good, title: "x".repeat(81) }).ok).toBe(false);
    expect(checkPotFields({ ...good, title: "x".repeat(80) }).ok).toBe(true);
  });

  it("refuses an unknown occasion", () => {
    expect(checkPotFields({ ...good, occasion: "graduation" })).toEqual({ ok: false, error: "Pick an occasion." });
  });

  it("refuses a note over 500 characters", () => {
    expect(checkPotFields({ ...good, note: "x".repeat(501) }).ok).toBe(false);
  });

  it.each([50, 10_000_001, 12.5, Number.NaN])("refuses target %s", (targetCents) => {
    expect(checkPotFields({ ...good, targetCents }).ok).toBe(false);
  });

  it("refuses a bad payment link with its message", () => {
    expect(checkPotFields({ ...good, paymentUrl: "http://pay.example.com" })).toEqual({
      ok: false,
      error: "The payment link must start with https://.",
    });
  });
});

describe("isPurchaseKey", () => {
  it("accepts a 24-character base64url key", () => {
    expect(isPurchaseKey("abcdefghijklmnopqrstuvwx")).toBe(true);
    expect(isPurchaseKey("AbC-_" + "1".repeat(19))).toBe(true);
  });

  it.each(["", "short", "a".repeat(23), "has spaces in it here 1234", "bad+slash/chars=here1234567"])(
    "rejects %j",
    (value) => {
      expect(isPurchaseKey(value)).toBe(false);
    },
  );
});

describe("parseImageUrlLines", () => {
  it("splits on line breaks and ignores blank lines", () => {
    expect(parseImageUrlLines("https://a.example.com/1.jpg\r\n\n  \nhttps://b.example.com/2.jpg  \n")).toEqual([
      "https://a.example.com/1.jpg",
      "https://b.example.com/2.jpg",
    ]);
  });

  it("returns none for a blank box", () => {
    expect(parseImageUrlLines("")).toEqual([]);
    expect(parseImageUrlLines("  \n \n")).toEqual([]);
  });
});

describe("checkImageUrls", () => {
  it.each([
    [[], undefined],
    [["", "   "], undefined],
  ])("treats %j as no links", (raw, value) => {
    expect(checkImageUrls(raw)).toEqual({ ok: true, value });
  });

  it("accepts one link and trims it", () => {
    expect(checkImageUrls(["  https://photos.example.com/gift.jpg "])).toEqual({
      ok: true,
      value: ["https://photos.example.com/gift.jpg"],
    });
  });

  it("accepts three links and drops blank entries", () => {
    expect(
      checkImageUrls(["https://a.example.com/1.jpg", "", "https://b.example.com/2.jpg", "https://c.example.com/3.jpg"]),
    ).toEqual({
      ok: true,
      value: ["https://a.example.com/1.jpg", "https://b.example.com/2.jpg", "https://c.example.com/3.jpg"],
    });
  });

  it("refuses a fourth link and says how many were sent", () => {
    expect(
      checkImageUrls([
        "https://a.example.com/1.jpg",
        "https://a.example.com/2.jpg",
        "https://a.example.com/3.jpg",
        "https://a.example.com/4.jpg",
      ]),
    ).toEqual({ ok: false, error: "Add up to 3 gift item links, one per line. You have 4." });
  });

  it("does not count blank lines toward the limit", () => {
    const result = checkImageUrls(["https://a.example.com/1.jpg", "", "", "https://a.example.com/2.jpg"]);
    expect(result.ok).toBe(true);
  });

  it.each([
    [["http://photos.example.com/gift.jpg"], "Gift item link 1 must start with https://."],
    [["https://a.example.com/1.jpg", "javascript:alert(1)"], "Gift item link 2 must start with https://."],
    [["https://a.example.com/1.jpg", "https://a.example.com/2.jpg", "data:image/png;base64,AAAA"], "Gift item link 3 must start with https://."],
    [["not a url"], "Gift item link 1 can't contain spaces."],
    [["https://a.example.com/1.jpg", "https://user:pass@photos.example.com/gift.jpg"], "Gift item link 2 can't include a login."],
    [["https://localhost/gift.jpg"], "Gift item link 1 needs a picture page with a public web address."],
    [["https://a.example.com/1.jpg", "https://192.168.1.20/gift.jpg"], "Gift item link 2 needs a picture page with a public web address."],
    [["https://nas.local/gift.jpg"], "Gift item link 1 needs a picture page with a public web address."],
    [["https://photos.example.com/" + "a".repeat(500)], "Gift item link 1 is longer than 500 characters."],
    [["photo"], "Gift item link 1 isn't a valid web address."],
  ])("refuses %j with a message naming the item", (raw, message) => {
    const result = checkImageUrls(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(message);
  });
});

describe("checkPotFields gift item links", () => {
  it("keeps valid links on the checked pot", () => {
    const result = checkPotFields({ ...good, imageUrls: ["https://photos.example.com/gift.jpg"] });
    expect(result).toMatchObject({ ok: true, value: { imageUrls: ["https://photos.example.com/gift.jpg"] } });
  });

  it("leaves the field out when there are none", () => {
    const result = checkPotFields({ ...good, imageUrls: [] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).not.toHaveProperty("imageUrls");
  });

  it("refuses a non-https link with its item number", () => {
    expect(checkPotFields({ ...good, imageUrls: ["http://photos.example.com/gift.jpg"] })).toEqual({
      ok: false,
      error: "Gift item link 1 must start with https://.",
    });
  });

  it("refuses more than three links", () => {
    const four = ["a", "b", "c", "d"].map((x) => `https://photos.example.com/${x}.jpg`);
    expect(checkPotFields({ ...good, imageUrls: four })).toEqual({
      ok: false,
      error: "Add up to 3 gift item links, one per line. You have 4.",
    });
  });
});
