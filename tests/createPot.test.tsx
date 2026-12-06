// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Records what the create form sends to the server, and lets a test say whether the write was refused.
const calls = vi.hoisted(() => ({ args: [] as Record<string, unknown>[] }));

vi.mock("convex/react", () => ({
  useMutation: () => async (args: Record<string, unknown>) => {
    calls.args.push(args);
    return { shareId: args.shareId };
  },
}));

import { CreatePot } from "../src/pages/CreatePot";

function setInput(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function field(container: HTMLElement, label: string) {
  const span = Array.from(container.querySelectorAll("label > span")).find((s) => s.textContent?.startsWith(label));
  return span!.parentElement!.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")!;
}

describe("CreatePot gift item links", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    calls.args = [];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function fill(imageUrls: string) {
    await act(async () => {
      root.render(<CreatePot />);
    });
    await act(async () => {
      setInput(field(container, "Title"), "Maya's 30th");
      setInput(field(container, "Gift item links"), imageUrls);
      setInput(field(container, "Your payment link"), "https://pay.example.com/maya");
      setInput(field(container, "Purchase key"), "K".repeat(24));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("form button[type=submit]")!.click();
    });
  }

  it("sends one link, one per line, as a list", async () => {
    await fill("https://photos.example.com/maya-gift.jpg");
    expect(calls.args).toHaveLength(1);
    expect(calls.args[0]).toMatchObject({ imageUrls: ["https://photos.example.com/maya-gift.jpg"] });
  });

  it("sends three links in order, ignoring blank lines", async () => {
    await fill("https://a.example.com/1.jpg\n\nhttps://b.example.com/2.jpg\nhttps://c.example.com/3.jpg\n");
    expect(calls.args).toHaveLength(1);
    expect(calls.args[0]).toMatchObject({
      imageUrls: ["https://a.example.com/1.jpg", "https://b.example.com/2.jpg", "https://c.example.com/3.jpg"],
    });
  });

  it("sends no links when the box is left blank", async () => {
    await fill("");
    expect(calls.args).toHaveLength(1);
    expect(calls.args[0]).not.toHaveProperty("imageUrls");
  });

  it("refuses a fourth link with the count and sends nothing", async () => {
    await fill("https://a.example.com/1.jpg\nhttps://a.example.com/2.jpg\nhttps://a.example.com/3.jpg\nhttps://a.example.com/4.jpg");
    expect(calls.args).toHaveLength(0);
    expect(container.textContent).toContain("Add up to 3 gift item links, one per line. You have 4.");
  });

  it("names the item with a non-https link and sends nothing", async () => {
    await fill("https://a.example.com/1.jpg\nhttp://photos.example.com/maya-gift.jpg");
    expect(calls.args).toHaveLength(0);
    expect(container.textContent).toContain("Gift item link 2 must start with https://.");
  });
});
