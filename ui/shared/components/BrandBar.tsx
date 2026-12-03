/** The kinds of record the family style colour-codes. Records take the app's accent. */
export type Category = "works" | "authors" | "institutions" | "sources" | "topics" | "funders";

/**
 * The strip at the top of every view: the kind of thing shown, and where the
 * data comes from. It deliberately carries no logo or symbol, and no ERIC or
 * Department of Education wordmark, so the app is not mistaken for theirs.
 */
export function BrandBar({ label }: { label: string }) {
  return (
    <header class="brand-bar">
      <span class="brand-cat">{label}</span>
      <span class="brand-note">
        Unofficial app · data from{" "}
        <a href="https://eric.ed.gov" target="_blank" rel="noopener noreferrer">ERIC</a>
      </span>
    </header>
  );
}
