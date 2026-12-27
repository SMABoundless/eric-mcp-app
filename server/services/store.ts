// The records this process has shown, kept so they can be exported.
//
// Two things are remembered, in memory only, and gone when the server stops:
// - the most recent page of results, which the export tools use when no IDs
//   are given ("export those results"); a search that fails empties it;
// - a bounded set of records by ERIC ID, so a view can export records ticked
//   on several pages without asking ERIC for them again.
// Nothing is written to disk.
import { SEEN_MAX_RECORDS } from "../constants.js";
import type { EricDoc } from "./client.js";
import { search, text } from "./records.js";

let lastResults: EricDoc[] = [];
const seen = new Map<string, EricDoc>();

function keep(docs: EricDoc[]): void {
  for (const doc of docs) {
    const id = text(doc.id);
    if (!id) continue;
    seen.delete(id); // re-inserting moves it to the newest end
    seen.set(id, doc);
  }
  // The map runs oldest to newest
  for (const id of seen.keys()) {
    if (seen.size <= SEEN_MAX_RECORDS) break;
    seen.delete(id);
  }
}

/** Records a page of results as the most recent one. */
export function remember(docs: EricDoc[]): void {
  lastResults = docs;
  keep(docs);
}

/**
 * Forgets the most recent page of results, after a search or a record request
 * that failed: "export those" then has nothing to hand over, where it would
 * have handed over an earlier search's records. The records stay known by ID.
 */
export function forgetList(): void {
  lastResults = [];
}

export function lastSearchResults(): EricDoc[] {
  return lastResults;
}

/** How many records are held. For the tests. */
export function keptCount(): number {
  return seen.size;
}

/** Forgets everything. For the tests. */
export function clearStore(): void {
  lastResults = [];
  seen.clear();
}

/** ERIC IDs fetched in one request */
const BATCH = 50;

/** The records with these IDs, in the order given. Ones not in memory are fetched from ERIC. */
export async function recordsById(ids: string[]): Promise<{ docs: EricDoc[]; notFound: string[] }> {
  const wanted = [...new Set(ids)];
  const found = new Map<string, EricDoc>();
  for (const id of wanted) {
    const kept = seen.get(id);
    if (kept) found.set(id, kept);
  }
  const missing = wanted.filter(id => !found.has(id));
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const { response } = await search(`id:(${batch.join(" OR ")})`, batch.length);
    for (const doc of response.docs) found.set(text(doc.id), doc);
    keep(response.docs);
  }
  const docs: EricDoc[] = [];
  const notFound: string[] = [];
  for (const id of wanted) {
    const doc = found.get(id);
    if (doc) docs.push(doc);
    else notFound.push(id);
  }
  return { docs, notFound };
}
