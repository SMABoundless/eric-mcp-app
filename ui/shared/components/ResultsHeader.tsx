import type { SearchOutput } from "../../../server/output-types";
import { formatNumber } from "../utils/format";

interface ResultsHeaderProps {
  data: SearchOutput;
  /** Heading in place of "N results", e.g. an author's name */
  title?: string;
  /** Filters this list's tool accepts, shown as switches. Others in force are listed as text. */
  toggles: ("peer_reviewed" | "full_text_only")[];
  onNavigate?: (changes: Record<string, unknown>) => void;
  busy: boolean;
}

const TOGGLE_LABEL = { peer_reviewed: "Peer reviewed only", full_text_only: "Full text on ERIC only" } as const;

/** The head of a list of records: how many, the query as sent, and the filters. */
export function ResultsHeader({ data, title, toggles, onNavigate, busy }: ResultsHeaderProps) {
  const { filters, page } = data;
  const count = `${formatNumber(page.total)} result${page.total === 1 ? "" : "s"}`;
  const notes: string[] = [];
  if (filters.year_from || filters.year_to) {
    notes.push(filters.year_from === filters.year_to ? `Published ${filters.year_from}` : `Published ${filters.year_from ?? "1966"}–${filters.year_to ?? "now"}`);
  }
  if (filters.education_level) notes.push(filters.education_level);
  for (const key of ["peer_reviewed", "full_text_only"] as const) {
    if (filters[key] && !(onNavigate && toggles.includes(key))) notes.push(TOGGLE_LABEL[key]);
  }
  notes.push("ERIC's relevance order");
  return (
    <>
      <header class="results-header">
        <h2>{title ?? count}</h2>
        <p class="results-subtitle">{title ? `${count} · ` : ""}{notes.join(" · ")}</p>
        <code class="query-echo">{data.query}</code>
      </header>
      {onNavigate && toggles.length > 0 && (
        <div class="sort-row" role="group" aria-label="Filters">
          <span class="sort-label">Filter</span>
          {toggles.map((key) => (
            <button
              key={key}
              type="button"
              class={`copy-button${filters[key] ? " is-active" : ""}`}
              aria-pressed={filters[key]}
              disabled={busy}
              onClick={() => onNavigate({ [key]: !filters[key], start: 0 })}
            >
              {TOGGLE_LABEL[key]}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
