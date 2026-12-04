// Entry program for the X boost bounty.
//
// The posts themselves live on X; this repository carries their
// addresses in POSTS.json. Running this file checks that list against
// the bounty's shape rules and emits a compact record of what was
// entered, so the grading side can see the entry without guessing.
//
// Location rule: the list is found next to this source file. The
// runner's working directory points elsewhere, so relative lookups
// from the caller would miss the repository entirely.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const listFile = path.join(sourceDir, "POSTS.json");
const targetDir =
  process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUTPUT_DIR ?? "/output";

function fail(message: string): never {
  throw new Error(message);
}

function parseList(text: string): string[] {
  const data: unknown = JSON.parse(text);
  if (typeof data !== "object" || data === null) {
    fail("POSTS.json must contain an object");
  }
  const posts = (data as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail("POSTS.json needs a posts array");
  }
  const unique = new Set<string>();
  for (const item of posts) {
    if (typeof item !== "string") {
      fail("post addresses must be strings");
    }
    const value = item.trim();
    if (value !== "") {
      unique.add(value);
    }
  }
  return [...unique];
}

const STATUS_LINK =
  /^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?$/;

function inspect(addresses: string[]): { owner: string | null } {
  if (addresses.length > 4) {
    fail("the bounty takes at most four posts");
  }
  const ids = new Set<string>();
  let owner: string | null = null;
  for (const address of addresses) {
    const parts = STATUS_LINK.exec(address);
    if (parts === null) {
      fail(`address is not an X status link: ${address}`);
    }
    const who = parts[1].toLowerCase();
    const id = parts[2];
    if (owner === null) {
      owner = who;
    } else if (owner !== who) {
      fail("all entered posts must share one X account");
    }
    if (ids.has(id)) {
      fail(`duplicate status id: ${id}`);
    }
    ids.add(id);
  }
  return { owner };
}

const addresses = parseList(await readFile(listFile, "utf8"));
const { owner } = inspect(addresses);

const record =
  JSON.stringify(
    { count: addresses.length, handle: owner, posts: addresses },
    null,
    2,
  ) + "\n";

await mkdir(targetDir, { recursive: true });
const recordFile = path.join(targetDir, "posts.json");
await writeFile(recordFile, record, "utf8");
const reread = await readFile(recordFile, "utf8");
if (reread !== record) {
  fail("written record does not match what was composed");
}
console.log(`entered posts: ${addresses.length}`);
