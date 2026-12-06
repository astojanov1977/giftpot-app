// Makes single-use purchase keys for GiftPot's $3.99 pots. Writes two files to a folder outside the
// repo: keys.txt, the plain keys to give MadeThis with set_fulfillment (keys), and hashes.json, the
// SHA-256 digests to import with the internal keys:importKeyHashes function. Plain keys are never
// stored in the repo or in Convex.
//
// Usage: node scripts/make-purchase-keys.mjs <count> <folder outside the repo>
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const [countText, outArg] = process.argv.slice(2);
const count = Number(countText);
if (!Number.isInteger(count) || count < 1 || count > 1000 || !outArg) {
  console.error("Usage: node scripts/make-purchase-keys.mjs <count, 1 to 1000> <folder outside the repo>");
  process.exit(1);
}

function refuse(reason) {
  console.error(`Refusing: ${reason}`);
  process.exit(1);
}

// Whether a path exists, as itself: a dangling symlink counts, so it is never written through.
function exists(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

// The real location of a folder, with every symlink followed. A folder that does not exist yet is
// resolved through its nearest existing ancestor, so a link anywhere on the way is seen.
function realLocation(path) {
  const missing = [];
  let current = resolve(path);
  while (!exists(current)) {
    missing.unshift(basename(current));
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return resolve(realpathSync(current), ...missing);
}

// The repos to keep keys out of: the checkout this script sits in (found from its own folder, so it
// works even when git refuses to answer), and the git top level of the folder it runs from.
function repoRoots() {
  const roots = [];
  let current = dirname(fileURLToPath(import.meta.url));
  while (!exists(resolve(current, ".git"))) {
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  if (exists(resolve(current, ".git"))) roots.push(realpathSync(current));
  try {
    roots.push(realpathSync(execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()));
  } catch {
    // Git refused or is missing: the checkout above found from the script's folder still applies.
  }
  return roots;
}

const outDir = realLocation(outArg);
const roots = repoRoots();
if (roots.length === 0) refuse("could not find the repo to check the folder against.");
for (const root of roots) {
  const inside = relative(root, outDir);
  if (inside === "" || (inside !== ".." && !inside.startsWith(".." + sep) && !isAbsolute(inside))) {
    refuse("the folder is inside the repo. Keys must never be written there.");
  }
}

// Keys go only to a folder that only its owner can open, and only into files that do not exist yet.
if (exists(outDir)) {
  if (!statSync(outDir).isDirectory()) refuse(`${outArg} is not a folder.`);
  if ((statSync(outDir).mode & 0o077) !== 0) refuse(`${outArg} can be opened by other users. Use a folder only you can open (chmod 700).`);
}
for (const name of ["keys.txt", "hashes.json"]) {
  if (exists(resolve(outDir, name))) refuse(`${name} already exists in ${outArg}. Use an empty folder, so no keys are overwritten.`);
}

// 18 random bytes in base64url is 24 characters, 144 bits: the shape isPurchaseKey accepts.
const keys = Array.from({ length: count }, () => randomBytes(18).toString("base64url"));
const hashes = keys.map((key) => createHash("sha256").update(key).digest("hex"));

mkdirSync(outDir, { recursive: true, mode: 0o700 });
// flag "wx" fails if a file appears in the meantime, and never follows a symlink at that name.
try {
  writeFileSync(resolve(outDir, "keys.txt"), keys.join("\n") + "\n", { mode: 0o600, flag: "wx" });
  writeFileSync(resolve(outDir, "hashes.json"), JSON.stringify({ hashes }, null, 2) + "\n", { mode: 0o600, flag: "wx" });
} catch (error) {
  refuse(`could not write the key files (${error.code ?? error.message}). Use an empty folder.`);
}
console.log(`Wrote ${count} keys to ${outDir} (keys.txt for MadeThis, hashes.json for Convex).`);
