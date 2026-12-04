// Boost entry validator for the make.fun X bounty.
//
// The entry itself is the list of X posts in POSTS.json beside this file.
// This program reads that list, checks it against the bounty's shape
// rules (public X status addresses, one account, at most four posts, no
// repeats), and writes a stable summary to the output directory so the
// grader sees exactly what was entered.
//
// Every path derives from this file's own location. The grader runs the
// program with a working directory that is not the repository, so
// nothing here may lean on process.cwd().

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type PostList = { posts: string[] };

const here: string = dirname(fileURLToPath(import.meta.url));
const listPath: string = join(here, "POSTS.json");
// The grader names the output directory through MAKEFUN_OUTPUT_DIR; a
// local run may name OUTPUT_DIR instead. With neither set, the harness
// path /output is the destination.
const outDir: string =
  process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUTPUT_DIR ?? "/output";

// Read and parse the shipped list. A malformed file fails loudly here
// instead of producing a summary the house would refuse later.
const raw: string = await readFile(listPath, "utf8");
const parsed: PostList = JSON.parse(raw) as PostList;

if (!Array.isArray(parsed.posts)) {
  throw new Error("POSTS.json must hold a posts array");
}

// Normalise: trim each address, drop blanks, keep first occurrence only,
// preserving the order the entrant listed them in.
const cleaned: string[] = [];
for (const entry of parsed.posts) {
  if (typeof entry !== "string") {
    throw new Error("every post address must be a string");
  }
  const trimmed: string = entry.trim();
  if (trimmed.length > 0 && !cleaned.includes(trimmed)) {
    cleaned.push(trimmed);
  }
}

if (cleaned.length > 4) {
  throw new Error("at most four posts may be entered");
}

// Shape rules: each address is an X (or legacy twitter.com) status link,
// every post belongs to the same account, and no status is listed twice.
const statusPattern: RegExp =
  /^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?$/;
let handle: string | null = null;
const seenIds: string[] = [];
for (const address of cleaned) {
  const match: RegExpMatchArray | null = address.match(statusPattern);
  if (match === null) {
    throw new Error(`not an X status address: ${address}`);
  }
  const owner: string = match[1].toLowerCase();
  const statusId: string = match[2];
  if (handle === null) {
    handle = owner;
  } else if (handle !== owner) {
    throw new Error("every post must come from the same X account");
  }
  if (seenIds.includes(statusId)) {
    throw new Error(`status listed twice: ${statusId}`);
  }
  seenIds.push(statusId);
}

// Write the summary as a fresh file (never a copy of a shipped file, so
// the read-only repository mode cannot leak into the output), with fixed
// formatting so two runs on the same list produce identical bytes.
await mkdir(outDir, { recursive: true });
const summary: string =
  JSON.stringify({ posts: cleaned, count: cleaned.length, handle }, null, 2) +
  "\n";
const summaryPath: string = join(outDir, "posts.json");
await writeFile(summaryPath, summary, "utf8");
// Read the file back: the bytes on disk must be exactly the bytes meant
// to be written, never a partial or stale summary.
const onDisk: string = await readFile(summaryPath, "utf8");
if (onDisk !== summary) {
  throw new Error("posts.json on disk does not match the summary");
}
console.log(`posts entered: ${cleaned.length}`);
