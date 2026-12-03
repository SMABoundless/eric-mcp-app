import type { RecordOutput } from "../../../server/output-types";

export function formatNumber(n: number | null | undefined): string {
  return (n ?? 0).toLocaleString("en-US");
}

/** The authors line of a record: the first few names, then "et al." */
export function formatAuthors(record: Pick<RecordOutput, "authors">, max: number = 3): string {
  if (record.authors.length === 0) return "No author listed";
  const names = record.authors.slice(0, max);
  return record.authors.length > names.length ? `${names.join("; ")}; et al.` : names.join("; ");
}

/** "Journal of Things, 12(3), 100-110" for an article; the source alone for other documents. */
export function formatSource(r: Pick<RecordOutput, "source" | "volume" | "issue" | "pages">): string {
  const parts: string[] = [];
  if (r.source) parts.push(r.source);
  if (r.volume) parts.push(r.issue ? `${r.volume}(${r.issue})` : r.volume);
  if (r.pages) parts.push(r.pages);
  return parts.join(", ");
}

export function doiUrl(doi: string): string {
  return doi.startsWith("http") ? doi : `https://doi.org/${doi}`;
}

/**
 * A LibKey link for a DOI: full text through the reader's own library, or an
 * open copy. Null without a usable DOI. The link carries no library ID, so
 * each reader gets their own.
 */
export function libkeyUrl(doi: string | null | undefined): string | null {
  const bare = (doi ?? "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  return /^10\.\d{4,9}\/\S+$/.test(bare) ? `https://libkey.io/${bare}` : null;
}

/** ERIC's publication types name a family and a kind: "Reports - Research" is shown as "Research report". */
export function shortType(type: string): string {
  const [family, kind] = type.split(" - ");
  if (!kind) return type === "Journal Articles" ? "Journal article" : type;
  if (family === "Reports") return `${kind} report`;
  return kind;
}
