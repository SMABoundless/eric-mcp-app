import type { PageInfo } from "../../../server/output-types";
import { formatNumber } from "../utils/format";

interface PagerProps {
  page: PageInfo;
  /** Re-runs the query with changed arguments. When omitted (host cannot run tools from the app), only the position is shown. */
  onNavigate?: (changes: Record<string, unknown>) => void;
  busy?: boolean;
}

/** ERIC pages by offset: Prev and Next move `start` by one page. */
export function Pager({ page, onNavigate, busy }: PagerProps) {
  const { total, start, count, perPage, nextStart } = page;
  if (count === 0 || (start === 0 && nextStart === null)) return null;
  return (
    <div class="pagination">
      {onNavigate && (
        <button disabled={busy || start <= 0} onClick={() => onNavigate({ start: Math.max(0, start - perPage) })}>
          Prev
        </button>
      )}
      <span class="page-info">
        {busy ? "Loading…" : `${formatNumber(start + 1)}–${formatNumber(start + count)} of ${formatNumber(total)}`}
      </span>
      {onNavigate && (
        <button disabled={busy || nextStart === null} onClick={() => onNavigate({ start: nextStart })}>
          Next
        </button>
      )}
    </div>
  );
}
