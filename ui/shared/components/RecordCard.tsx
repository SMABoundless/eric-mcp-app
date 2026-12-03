import type { RecordOutput } from "../../../server/output-types";
import { formatAuthors, formatSource, libkeyUrl, shortType } from "../utils/format";

interface RecordCardProps {
  record: RecordOutput;
  /** Whether the record is ticked for export. The checkbox shows only when onToggle is given. */
  selected?: boolean;
  onToggle?: () => void;
  /** True when the selection is full, so an unticked record cannot be added */
  selectionFull?: boolean;
  /** Starts a subject search for a descriptor. Without it the descriptors are plain chips. */
  onDescriptor?: (descriptor: string) => void;
  busy?: boolean;
}

/** Descriptors shown before "more" */
const DESCRIPTORS_SHOWN = 8;

export function RecordCard({ record, selected, onToggle, selectionFull, onDescriptor, busy }: RecordCardProps) {
  const source = formatSource(record);
  const libkey = record.pdf_url ? null : libkeyUrl(record.doi);
  return (
    <div class={`card${onToggle ? " card-selectable" : ""}${selected ? " card-selected" : ""}`}>
      {onToggle && (
        <input
          type="checkbox"
          class="card-check"
          checked={Boolean(selected)}
          disabled={!selected && selectionFull}
          onChange={onToggle}
          aria-label={`Select for export: ${record.title}`}
        />
      )}
      <div class="card-title">
        <a href={record.eric_url} target="_blank" rel="noopener noreferrer" title="This record on eric.ed.gov">
          {record.title}
        </a>
      </div>
      <div class="card-meta">
        {formatAuthors(record)}
        {record.year && <> &middot; {record.year}</>}
        {source && <> &middot; {source}</>}
      </div>
      <div class="metric-row">
        {record.peer_reviewed && <span class="badge badge-green">Peer reviewed</span>}
        {record.types.slice(0, 2).map((t) => <span class="type-badge" key={t} title={t}>{shortType(t)}</span>)}
        <span class="muted"><code>{record.id}</code></span>
        {record.pdf_url && (
          <a class="text-link" href={record.pdf_url} target="_blank" rel="noopener noreferrer" title="Free full text on eric.ed.gov">
            Full text (PDF)
          </a>
        )}
        {libkey && (
          <a class="text-link" href={libkey} target="_blank" rel="noopener noreferrer" title="Full text through your library, via LibKey">
            Find full text
          </a>
        )}
        {record.url && (
          <a class="text-link" href={record.url} target="_blank" rel="noopener noreferrer" title="The publisher's page for this record">
            Publisher
          </a>
        )}
      </div>
      {(record.abstract || record.descriptors.length > 0) && (
        <details class="expandable">
          <summary>{record.abstract ? "Abstract and descriptors" : "Descriptors"}</summary>
          {record.abstract && <p class="card-abstract">{record.abstract}</p>}
          {record.education_levels.length > 0 && (
            <p class="muted card-footnote">Education level: {record.education_levels.join("; ")}</p>
          )}
          {record.descriptors.length > 0 && (
            <>
              <span class="tags-label">ERIC descriptors{onDescriptor ? " · press one to search by it" : ""}</span>
              <Descriptors descriptors={record.descriptors} onDescriptor={onDescriptor} busy={busy} />
            </>
          )}
        </details>
      )}
    </div>
  );
}

/** A record's descriptors as chips. With onDescriptor each is a button that starts a subject search. */
export function Descriptors({ descriptors, onDescriptor, busy, limit = DESCRIPTORS_SHOWN }: {
  descriptors: string[];
  onDescriptor?: (descriptor: string) => void;
  busy?: boolean;
  limit?: number;
}) {
  const shown = descriptors.slice(0, limit);
  const rest = descriptors.length - shown.length;
  return (
    <div class="tags-container">
      {shown.map((d) =>
        onDescriptor ? (
          <button type="button" class="tag" key={d} disabled={busy} onClick={() => onDescriptor(d)} title={`Search ERIC for the descriptor "${d}"`}>
            {d}
          </button>
        ) : (
          <span class="tag" key={d}>{d}</span>
        )
      )}
      {rest > 0 && <span class="muted"> and {rest} more</span>}
    </div>
  );
}
