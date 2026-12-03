import { render } from "preact";
import { useState } from "preact/hooks";
import type { DescriptorsOutput, SearchOutput } from "../server/output-types";
import { AppShell, type ShellContext } from "./shared/components/AppShell";
import { CopyButton } from "./shared/components/CopyButton";
import { RecordList } from "./shared/components/RecordList";
import { ResultsHeader } from "./shared/components/ResultsHeader";
import { formatNumber } from "./shared/utils/format";
import "./shared/styles/base.css";
import "./shared/styles/components.css";

function DescriptorsView({ data, ctx }: { data: DescriptorsOutput; ctx: ShellContext }) {
  const [results, setResults] = useState<{ descriptor: string; args: Record<string, unknown>; data: SearchOutput } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const callTool = ctx.callTool;

  // A descriptor's records open in place, fetched only when asked for
  const load = async (descriptor: string, changes: Record<string, unknown> = {}) => {
    if (!callTool || loading) return;
    setLoading(descriptor);
    setFailure(null);
    const kept = results?.descriptor === descriptor ? results.args : {};
    const args = { ...kept, query: descriptor, search_type: "subject", start: 0, ...changes };
    const result = await callTool<SearchOutput>("eric_search", args);
    if (result.data) {
      setResults({ descriptor, args, data: result.data });
      window.scrollTo({ top: 0 });
    } else {
      setFailure(result.error ?? "The request failed.");
    }
    setLoading(null);
  };

  if (results) {
    const { descriptor, data: list } = results;
    return (
      <div class="results-container">
        <p class="back-row">
          <button type="button" class="link-button" onClick={() => setResults(null)}>← Back to descriptors for “{data.term}”</button>
        </p>
        {failure && <div class="notice" role="alert">That could not be loaded: {failure}</div>}
        <ResultsHeader
          data={list}
          title={descriptor}
          toggles={["peer_reviewed", "full_text_only"]}
          onNavigate={(changes) => load(descriptor, changes)}
          busy={loading !== null}
        />
        <RecordList
          data={list}
          ctx={ctx}
          onNavigate={(changes) => load(descriptor, changes)}
          onDescriptor={(d) => load(d)}
          busy={loading !== null}
          emptyMessage="No records carry this descriptor with these filters."
        />
      </div>
    );
  }

  if (data.descriptors.length === 0) {
    return (
      <div class="empty-state">
        <p>No records found for “{data.term}”, so there are no descriptors to count.</p>
      </div>
    );
  }

  const top = data.descriptors[0].count;
  return (
    <div class="results-container">
      <header class="results-header">
        <h2>Descriptors for “{data.term}”</h2>
        <p class="results-subtitle">
          Counted in the {formatNumber(data.sampled)} most relevant of {formatNumber(data.total)} matching records.
          {callTool && " Press a descriptor to list the records that carry it."}
        </p>
      </header>
      {failure && <div class="notice" role="alert">The records could not be loaded: {failure}</div>}
      <ol class="descriptor-list">
        {data.descriptors.map(({ descriptor, count }) => (
          <li class="hbar-row" key={descriptor}>
            {callTool ? (
              <button type="button" class="link-button" disabled={loading !== null} onClick={() => load(descriptor)} title={`List records with the descriptor "${descriptor}"`}>
                {loading === descriptor ? "Loading…" : descriptor}
              </button>
            ) : (
              <span class="hbar-label">{descriptor}</span>
            )}
            <span class="hbar-track" role="img" aria-label={`${count} of ${data.sampled} sampled records`}>
              <span class="hbar-fill" style={{ width: `${(count / top) * 100}%` }} />
            </span>
            <span class="hbar-value">{formatNumber(count)}</span>
          </li>
        ))}
      </ol>
      <div class="button-row">
        <CopyButton text={data.descriptors.map((d) => d.descriptor).join("\n")} label="descriptors" />
      </div>
      <p class="muted table-note">
        ERIC's API has no thesaurus lookup, so these are the descriptors assigned to a sample of matching records, not
        the thesaurus entry for the term. A larger sample gives steadier counts.
      </p>
    </div>
  );
}

render(
  <AppShell<DescriptorsOutput> toolName="eric_thesaurus_search" label="Descriptors" category="topics">
    {(data, ctx) => <DescriptorsView data={data} ctx={ctx} />}
  </AppShell>,
  document.getElementById("app")!
);
