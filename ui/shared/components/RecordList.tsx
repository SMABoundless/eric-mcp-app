import { useState } from "preact/hooks";
import type { SearchOutput } from "../../../server/output-types";
import type { ShellContext } from "./AppShell";
import { RecordCard } from "./RecordCard";
import { Pager } from "./Pager";
import { SelectionBar } from "./SelectionBar";
import { MAX_SELECTED, toggleSelected } from "../utils/selection";

interface RecordListProps {
  data: SearchOutput;
  ctx: ShellContext;
  /** Fetches another page of this list. Undefined when the host does not let the view call tools. */
  onNavigate?: (changes: Record<string, unknown>) => void;
  /** Starts a subject search for a descriptor */
  onDescriptor?: (descriptor: string) => void;
  busy: boolean;
  emptyMessage: string;
}

/**
 * A page of record cards with the pager. Shared by every view that lists
 * records. Each card has a checkbox; ticked records stay ticked while paging
 * and can be exported together from the bar above the list.
 */
export function RecordList({ data, ctx, onNavigate, onDescriptor, busy, emptyMessage }: RecordListProps) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set<string>());
  const { records, page } = data;

  if (records.length === 0) {
    return (
      <div class="empty-state">
        <p>{emptyMessage}</p>
      </div>
    );
  }
  const full = selected.size >= MAX_SELECTED;
  return (
    <>
      <SelectionBar records={records} selected={selected} onChange={setSelected} ctx={ctx} />
      <ol class="results-list numbered-list" start={page.start + 1}>
        {records.map((record) => (
          <li key={record.id || record.title} class="numbered-item">
            <RecordCard
              record={record}
              selected={selected.has(record.id)}
              onToggle={record.id ? () => setSelected((s) => toggleSelected(s, record.id)) : undefined}
              selectionFull={full}
              onDescriptor={onDescriptor}
              busy={busy}
            />
          </li>
        ))}
      </ol>
      <Pager page={page} onNavigate={onNavigate} busy={busy} />
    </>
  );
}
