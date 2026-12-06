import { ConvexError } from "convex/values";

// Server refusals carry a message meant for the visitor; anything else gets a plain fallback.
export function messageFrom(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  return "We couldn't save that. Check your connection and try again.";
}
