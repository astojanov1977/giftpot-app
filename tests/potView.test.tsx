// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The public pot page reads one pot. A stand-in returns whatever the test sets.
const store = vi.hoisted(() => ({ pot: null as null | Record<string, unknown> }));

vi.mock("convex/react", () => ({
  useQuery: () => store.pot,
}));

import { PotView } from "../src/pages/PotView";

const shareId = "a".repeat(22);
const base = {
  shareId,
  title: "Maya's 30th",
  occasion: "birthday",
  note: "Chip in for the trip.",
  paymentUrl: "https://pay.example.com/maya",
  updatedAt: 1,
};

describe("PotView gift item links", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(pot: Record<string, unknown>) {
    store.pot = pot;
    return act(async () => {
      root.render(<PotView shareId={shareId} />);
    });
  }

  function itemLinks() {
    return Array.from(container.querySelectorAll<HTMLAnchorElement>("a")).filter((a) =>
      a.textContent?.startsWith("View gift item "),
    );
  }

  it("shows one labeled external link for one item", async () => {
    await render({ ...base, imageUrls: ["https://photos.example.com/maya-gift.jpg"] });

    const links = itemLinks();
    expect(links.map((a) => a.textContent)).toEqual(["View gift item 1"]);
    expect(links[0].getAttribute("href")).toBe("https://photos.example.com/maya-gift.jpg");
    expect(links[0].getAttribute("target")).toBe("_blank");
    expect(links[0].getAttribute("rel")).toContain("noopener");
    expect(container.textContent).toContain("Each link opens an outside web page.");
  });

  it("shows three separate links, each labeled by its item", async () => {
    await render({
      ...base,
      imageUrls: ["https://a.example.com/1.jpg", "https://b.example.com/2.jpg", "https://c.example.com/3.jpg"],
    });

    const links = itemLinks();
    expect(links.map((a) => a.textContent)).toEqual(["View gift item 1", "View gift item 2", "View gift item 3"]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "https://a.example.com/1.jpg",
      "https://b.example.com/2.jpg",
      "https://c.example.com/3.jpg",
    ]);
  });

  it("shows no item link for a pot with none", async () => {
    await render({ ...base, imageUrls: [] });
    expect(itemLinks()).toHaveLength(0);
    expect(container.textContent).not.toContain("View gift item");
  });

  it("shows no item link for an older pot saved before the field existed", async () => {
    await render(base);
    expect(itemLinks()).toHaveLength(0);
    expect(container.querySelector("a.button")!.getAttribute("href")).toBe("https://pay.example.com/maya");
  });

  it("leaves out a stored link that is not https and keeps the others with their item numbers", async () => {
    await render({ ...base, imageUrls: ["http://photos.example.com/a.jpg", "https://photos.example.com/b.jpg"] });
    const links = itemLinks();
    expect(links.map((a) => a.textContent)).toEqual(["View gift item 2"]);
    expect(links[0].getAttribute("href")).toBe("https://photos.example.com/b.jpg");
  });

  it("never embeds a gift picture on the page", async () => {
    await render({ ...base, imageUrls: ["https://photos.example.com/maya-gift.jpg"] });
    // The layout's own logo is an img; no gift picture is drawn.
    expect(container.querySelector('img[src*="photos.example.com"]')).toBeNull();
    expect(container.querySelector("a.button")!.getAttribute("href")).toBe("https://pay.example.com/maya");
  });
});
