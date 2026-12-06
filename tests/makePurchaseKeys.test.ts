import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isPurchaseKey } from "../convex/validation";

const appDir = fileURLToPath(new URL("../", import.meta.url));
const script = join(appDir, "scripts", "make-purchase-keys.mjs");

let scratch: string;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "purchase-keys-"));
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function run(outDir: string, count = "2") {
  return spawnSync(process.execPath, [script, count, outDir], { cwd: appDir, encoding: "utf8" });
}

// A folder inside the repo that the generator must refuse. Nothing is created there, so the test
// checks that it does not exist afterwards.
const insideRepo = join(appDir, "tests", "keys-probe-should-not-exist");

describe("make-purchase-keys", () => {
  it("writes keys and matching digests to an empty private folder outside the repo", () => {
    const outDir = join(scratch, "batch");
    const result = run(outDir, "3");
    expect(result.status).toBe(0);

    const keys = readFileSync(join(outDir, "keys.txt"), "utf8").trim().split("\n");
    const { hashes } = JSON.parse(readFileSync(join(outDir, "hashes.json"), "utf8"));
    expect(keys).toHaveLength(3);
    expect(hashes).toEqual(keys.map((key) => createHash("sha256").update(key).digest("hex")));
    expect(keys.every(isPurchaseKey)).toBe(true);
    expect(statSync(join(outDir, "keys.txt")).mode & 0o077).toBe(0);
    expect(statSync(join(outDir, "hashes.json")).mode & 0o077).toBe(0);
  });

  it("refuses a folder inside the repo and writes nothing there", () => {
    const result = run(insideRepo);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("inside the repo");
    expect(existsSync(insideRepo)).toBe(false);
  });

  it("refuses a link outside the repo that points into it, and writes nothing in the repo", () => {
    const link = join(scratch, "link");
    symlinkSync(join(appDir, "tests"), link);
    const result = run(join(link, "keys-probe-should-not-exist"));
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("inside the repo");
    expect(existsSync(insideRepo)).toBe(false);
  });

  it("refuses a folder that already holds keys, and leaves them as they were", () => {
    const outDir = join(scratch, "batch");
    mkdirSync(outDir, { mode: 0o700 });
    writeFileSync(join(outDir, "keys.txt"), "old-keys\n", { mode: 0o600 });
    const result = run(outDir);
    expect(result.status).not.toBe(0);
    expect(readFileSync(join(outDir, "keys.txt"), "utf8")).toBe("old-keys\n");
    expect(existsSync(join(outDir, "hashes.json"))).toBe(false);
  });

  it("refuses a key file that is a link into the repo, and writes through it to nothing", () => {
    const outDir = join(scratch, "batch");
    mkdirSync(outDir, { mode: 0o700 });
    const target = join(appDir, "tests", "keys-probe-should-not-exist.txt");
    symlinkSync(target, join(outDir, "keys.txt"));
    const result = run(outDir);
    expect(result.status).not.toBe(0);
    expect(existsSync(target)).toBe(false);
  });

  it("refuses an existing folder that other users can open", () => {
    const outDir = join(scratch, "open");
    mkdirSync(outDir);
    chmodSync(outDir, 0o755);
    const result = run(outDir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("other users");
    expect(existsSync(join(outDir, "keys.txt"))).toBe(false);
  });

  it("rejects a count outside 1 to 1000", () => {
    expect(run(join(scratch, "a"), "0").status).toBe(1);
    expect(run(join(scratch, "b"), "1001").status).toBe(1);
  });
});
