// Pure checks shared by the Convex functions and the forms, so a visitor sees the same
// rule the server enforces. The server check is the one that counts.

export const OCCASIONS = ["birthday", "wedding", "farewell", "other"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const OCCASION_LABELS: Record<Occasion, string> = {
  birthday: "Birthday",
  wedding: "Wedding",
  farewell: "Farewell",
  other: "Other occasion",
};

export const LIMITS = {
  titleMax: 80,
  noteMax: 500,
  urlMax: 500,
  imageUrlsMax: 3,
  targetMinCents: 100,
  targetMaxCents: 10_000_000,
} as const;

export type PotFields = {
  title: string;
  occasion: Occasion;
  note: string;
  targetCents?: number;
  paymentUrl: string;
  imageUrls?: string[];
};

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

// A share id is 16 random bytes and an edit token 32, both base64url. Anything else is refused.
export function isShareId(value: string): boolean {
  return /^[A-Za-z0-9_-]{22,64}$/.test(value);
}

// A purchase key is 18 random bytes in base64url, 24 characters. Shape only: whether it is valid is
// checked on the server against the stored digests.
export function isPurchaseKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{24,128}$/.test(value);
}

export function isEditToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43,128}$/.test(value);
}

type LinkWords = {
  // Named at the start of each refusal, e.g. "The image link must start with https://."
  name: string;
  // What to use instead when the address points at a private or local host.
  hostHint: string;
};

const PAYMENT_LINK: LinkWords = { name: "The payment link", hostHint: "Use a payment page with a public web address." };

// Only https links to a public web address. A link is opened by visitors' browsers, so no logins
// in the URL, no spaces or control characters, and no localhost or private hosts.
function checkHttpsLink(raw: string, words: LinkWords): Checked<string> {
  const text = raw.trim();
  if (text.length > LIMITS.urlMax) return { ok: false, error: `${words.name} is longer than ${LIMITS.urlMax} characters.` };
  if (/[\s\u0000-\u001f\u007f]/.test(text)) return { ok: false, error: `${words.name} can't contain spaces.` };

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: `${words.name} isn't a valid web address.` };
  }
  if (url.protocol !== "https:") return { ok: false, error: `${words.name} must start with https://.` };
  if (url.username !== "" || url.password !== "") return { ok: false, error: `${words.name} can't include a login.` };

  const host = url.hostname.toLowerCase();
  const isIpAddress = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[");
  const isPrivateName = host === "localhost" || /\.(localhost|local|internal|lan)\.?$/.test(host);
  if (!host.includes(".") || isIpAddress || isPrivateName) {
    return { ok: false, error: words.hostHint };
  }
  return { ok: true, value: url.toString() };
}

export function checkPaymentUrl(raw: string): Checked<string> {
  if (raw.trim() === "") return { ok: false, error: "Add the payment link you want friends to use." };
  return checkHttpsLink(raw, PAYMENT_LINK);
}

// The organizer's gift item links, one per line in the form. Blank lines are ignored, so an empty
// box means no links. Each link is only ever linked from the pot page, never embedded or uploaded.
export function parseImageUrlLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

// Checks the list the form or a caller sends. Blank entries are dropped, the count is capped, and
// each link is named by its item number so the message says which one to fix. An empty list is
// valid and comes back as undefined, so a pot with no links stores no field at all.
export function checkImageUrls(raw: string[]): Checked<string[] | undefined> {
  const links = raw.map((line) => line.trim()).filter((line) => line !== "");
  if (links.length > LIMITS.imageUrlsMax) {
    return {
      ok: false,
      error: `Add up to ${LIMITS.imageUrlsMax} gift item links, one per line. You have ${links.length}.`,
    };
  }
  if (links.length === 0) return { ok: true, value: undefined };

  const checked: string[] = [];
  for (const [index, link] of links.entries()) {
    const result = checkGiftItemLink(link, index + 1);
    if (!result.ok) return result;
    checked.push(result.value);
  }
  return { ok: true, value: checked };
}

// One gift item link, named by its number in the list. Also used by the pot page, which shows only
// the links that pass.
export function checkGiftItemLink(raw: string, item: number): Checked<string> {
  const name = `Gift item link ${item}`;
  return checkHttpsLink(raw, { name, hostHint: `${name} needs a picture page with a public web address.` });
}

export function checkPotFields(input: {
  title: string;
  occasion: string;
  note: string;
  targetCents?: number;
  paymentUrl: string;
  imageUrls?: string[];
}): Checked<PotFields> {
  const title = input.title.trim();
  if (title === "") return { ok: false, error: "Give the pot a title." };
  if (title.length > LIMITS.titleMax) return { ok: false, error: `The title is longer than ${LIMITS.titleMax} characters.` };

  const occasion = OCCASIONS.find((option) => option === input.occasion);
  if (!occasion) return { ok: false, error: "Pick an occasion." };

  const note = input.note.trim();
  if (note.length > LIMITS.noteMax) return { ok: false, error: `The note is longer than ${LIMITS.noteMax} characters.` };

  let targetCents: number | undefined;
  if (input.targetCents !== undefined) {
    const cents = input.targetCents;
    if (!Number.isInteger(cents) || cents < LIMITS.targetMinCents || cents > LIMITS.targetMaxCents) {
      return { ok: false, error: "The target must be between $1 and $100,000." };
    }
    targetCents = cents;
  }

  const paymentUrl = checkPaymentUrl(input.paymentUrl);
  if (!paymentUrl.ok) return paymentUrl;

  const imageUrls = checkImageUrls(input.imageUrls ?? []);
  if (!imageUrls.ok) return imageUrls;

  return {
    ok: true,
    value: {
      title,
      occasion,
      note,
      paymentUrl: paymentUrl.value,
      ...(targetCents === undefined ? {} : { targetCents }),
      ...(imageUrls.value === undefined ? {} : { imageUrls: imageUrls.value }),
    },
  };
}
