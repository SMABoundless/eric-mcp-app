/** The kinds of record the family style colour-codes. Records take the app's accent. */
export type Category = "works" | "authors" | "institutions" | "sources" | "topics" | "funders";

const CATEGORY_OF_TOOL: Record<string, { category: Category; label: string }> = {
  eric_search: { category: "works", label: "Records" },
  eric_author_search: { category: "works", label: "Records" },
  eric_get_record: { category: "works", label: "Record" },
  eric_thesaurus_search: { category: "topics", label: "Descriptors" },
  eric_export_ris: { category: "works", label: "Export" },
  eric_export_bibtex: { category: "works", label: "Export" },
};

/** The kind of thing a tool's view shows, and its colour group. */
export function categoryOf(toolName: string): { category: Category; label: string } {
  return CATEGORY_OF_TOOL[toolName] ?? { category: "works", label: "Records" };
}

/**
 * Where the data comes from, at the top of an open view. The kind of record
 * shown is on the fold strip above it. It deliberately carries no logo or
 * symbol, and no ERIC or Department of Education wordmark, so the app is not
 * mistaken for theirs.
 */
export function BrandNote() {
  return (
    <p class="brand-note">
      Unofficial app · data from{" "}
      <a href="https://eric.ed.gov" target="_blank" rel="noopener noreferrer">ERIC</a>
    </p>
  );
}
