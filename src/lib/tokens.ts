// Random ids for pots, made in the browser so the secret never has to be sent in a URL to
// the server before it is needed: 16 bytes for the share id, 32 for the private edit token.
export function randomToken(bytes: number): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function potPath(shareId: string): string {
  return `/pot/${shareId}`;
}

// The edit token sits after #, which a browser never sends to the server or writes to a log.
export function editPath(shareId: string, editToken: string): string {
  return `/pot/${shareId}/edit#key=${editToken}`;
}

export function editTokenFromHash(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, "")).get("key");
}
