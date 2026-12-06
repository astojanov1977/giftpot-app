// A purchase key is random and single-use, and the database keeps only its SHA-256 digest, so a
// copy of the table can't be used to make a pot. The key is random enough that no salt is needed.
export async function hashPurchaseKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
