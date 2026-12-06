// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A tiny stand-in for Convex: the pot lives in a store, the query reads it, and the update
// writes it back with a new updatedAt, the way the server does after a save.
const store = vi.hoisted(() => ({
  pot: null as null | Record<string, unknown>,
  listeners: new Set<() => void>(),
  notify() {
    for (const listener of store.listeners) listener();
  },
}));

vi.mock("convex/react", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useQuery: () =>
      useSyncExternalStore(
        (listener: () => void) => {
          store.listeners.add(listener);
          return () => store.listeners.delete(listener);
        },
        () => store.pot,
      ),
    useMutation: () => async (args: Record<string, unknown>) => {
      const before = store.pot!;
      store.pot = { ...before, ...args, updatedAt: (before.updatedAt as number) + 1 };
      store.notify();
      return { shareId: args.shareId };
    },
  };
});

import { EditPot } from "../src/pages/EditPot";

const shareId = "a".repeat(22);
const editToken = "b".repeat(43);

function setInput(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("EditPot save confirmation", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.history.replaceState(null, "", `/pot/${shareId}/edit#key=${editToken}`);
    store.pot = {
      shareId,
      title: "Maya's 30th",
      occasion: "birthday",
      note: "Chip in for the trip.",
      targetCents: 20000,
      paymentUrl: "https://pay.example.com/maya",
      updatedAt: 1,
    };
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    store.listeners.clear();
  });

  it("loads the gift item links, one per line, and saves a changed list", async () => {
    store.pot = { ...store.pot!, imageUrls: ["https://photos.example.com/a.jpg", "https://photos.example.com/c.jpg"] };
    await act(async () => {
      root.render(<EditPot shareId={shareId} />);
    });

    const imageInput = Array.from(container.querySelectorAll("label")).find((l) =>
      l.textContent?.startsWith("Gift item links"),
    )!.querySelector<HTMLTextAreaElement>("textarea")!;
    expect(imageInput.value).toBe("https://photos.example.com/a.jpg\nhttps://photos.example.com/c.jpg");

    await act(async () => {
      setInput(imageInput, "https://photos.example.com/b.jpg");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("form button[type=submit]")!.click();
    });

    expect(store.pot!.imageUrls).toEqual(["https://photos.example.com/b.jpg"]);
    expect(container.textContent).toContain("Saved. Friends see the change at the same link.");
  });

  it("keeps the saved message on screen after the pot updates", async () => {
    await act(async () => {
      root.render(<EditPot shareId={shareId} />);
    });

    const titleInput = container.querySelector<HTMLInputElement>("form input")!;
    await act(async () => {
      setInput(titleInput, "Maya's 31st");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("form button[type=submit]")!.click();
    });

    expect(store.pot!.title).toBe("Maya's 31st");
    expect(container.textContent).toContain("Saved. Friends see the change at the same link.");
  });
});
