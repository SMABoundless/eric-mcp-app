import { render } from "preact";
import { useState } from "preact/hooks";
import type { ExportOutput, RecordDetailOutput } from "../server/output-types";
import { AppShell, type ShellContext } from "./shared/components/AppShell";
import { CopyButton } from "./shared/components/CopyButton";
import { Descriptors } from "./shared/components/RecordCard";
import { doiUrl, formatSource, libkeyUrl } from "./shared/utils/format";
import "./shared/styles/base.css";
import "./shared/styles/components.css";

const FORMATS = [
  { tool: "eric_export_ris", label: "RIS" },
  { tool: "eric_export_bibtex", label: "BibTeX" },
] as const;

/** Buttons that save this one record as a citation file. */
function ExportButtons({ id, ctx }: { id: string; ctx: ShellContext }) {
  const [state, setState] = useState<{ working: string | null; note: string | null; file: ExportOutput | null }>({ working: null, note: null, file: null });
  const callTool = ctx.callTool;
  if (!callTool) return null;
  const save = async (tool: string, label: string) => {
    setState({ working: label, note: null, file: null });
    const result = await callTool<ExportOutput>(tool, { eric_ids: [id] });
    if (!result.data || result.data.records === 0) {
      setState({ working: null, note: `The export failed: ${result.error ?? "it came back empty."}`, file: null });
      return;
    }
    const file = result.data;
    const saved = await ctx.download({ filename: file.filename, mimeType: file.mime_type, text: file.content });
    setState({ working: null, note: saved ? `Saved as ${file.filename}.` : `The ${label} file could not be saved from here. Copy its text instead.`, file: saved ? null : file });
  };
  return (
    <>
      <div class="button-row">
        {FORMATS.map(({ tool, label }) => (
          <button key={tool} type="button" class="export-button" disabled={state.working !== null} onClick={() => save(tool, label)}>
            {state.working === label ? "Exporting…" : `Export ${label}`}
          </button>
        ))}
      </div>
      {state.note && (
        <p class="muted" role="status">
          {state.note} {state.file && <CopyButton text={state.file.content} label="file text" />}
        </p>
      )}
    </>
  );
}

function Fact({ label, children }: { label: string; children: preact.ComponentChildren }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function RecordDetail({ record, ctx }: { record: RecordDetailOutput; ctx: ShellContext }) {
  const libkey = libkeyUrl(record.doi);
  const source = formatSource(record);
  const otherLanguages = record.languages.filter((l) => l.toLowerCase() !== "english");
  return (
    <div class="detail-container">
      <h1 class="detail-title">
        {record.title}
        {record.year && <span class="detail-year"> ({record.year})</span>}
      </h1>

      <div class="detail-subtitle-row">
        {record.peer_reviewed && <span class="badge badge-green">Peer reviewed</span>}
        {record.wwc_reviewed && <span class="badge badge-gold">What Works Clearinghouse reviewed</span>}
        {record.ies_funded && <span class="badge badge-hybrid">IES funded</span>}
        {record.types.map((t) => <span class="type-badge" key={t}>{t}</span>)}
      </div>
      {source && <p class="results-subtitle">{source}</p>}

      {record.authors.length > 0 && (
        <section class="detail-section">
          <h3>Authors</h3>
          <p>{record.authors.join("; ")}</p>
          {record.author_links.length > 0 && (
            <p class="muted">
              {record.author_links.map((link, i) => (
                <>{i > 0 && " · "}<a key={link} href={link} target="_blank" rel="noopener noreferrer">{link.replace(/^https?:\/\//, "")}</a></>
              ))}
            </p>
          )}
        </section>
      )}

      <section class="detail-section">
        <h3>Abstract</h3>
        {record.abstract ? <p class="abstract-text">{record.abstract}</p> : <p class="muted">ERIC has no abstract for this record.</p>}
      </section>

      {record.descriptors.length > 0 && (
        <section class="detail-section">
          <h3>ERIC descriptors</h3>
          <Descriptors descriptors={record.descriptors} limit={record.descriptors.length} />
        </section>
      )}

      <section class="detail-section">
        <h3>Full text and links</h3>
        <ul class="plain-list">
          {record.pdf_url && (
            <li class="id-row">
              <a href={record.pdf_url} target="_blank" rel="noopener noreferrer" class="external-link">Free full text on ERIC (PDF)</a>
            </li>
          )}
          {record.doi && (
            <li class="id-row">
              <span>DOI <a href={doiUrl(record.doi)} target="_blank" rel="noopener noreferrer" class="external-link">{record.doi}</a></span>
              <CopyButton text={record.doi} label="DOI" />
            </li>
          )}
          {libkey && !record.pdf_url && (
            <li class="id-row">
              <a href={libkey} target="_blank" rel="noopener noreferrer" class="external-link">Full text through your library (LibKey)</a>
            </li>
          )}
          {record.url && !record.doi && (
            <li class="id-row">
              <a href={record.url} target="_blank" rel="noopener noreferrer" class="external-link">{record.url}</a>
            </li>
          )}
          {record.wwc_url && (
            <li class="id-row">
              <a href={record.wwc_url} target="_blank" rel="noopener noreferrer" class="external-link">What Works Clearinghouse review of this study</a>
            </li>
          )}
          <li class="id-row">
            <span>
              ERIC number <code>{record.id}</code> ·{" "}
              <a href={record.eric_url} target="_blank" rel="noopener noreferrer">View on eric.ed.gov</a>
            </span>
            <CopyButton text={record.id} label="ERIC number" />
          </li>
        </ul>
        <ExportButtons id={record.id} ctx={ctx} />
      </section>

      <section class="detail-section">
        <h3>Details</h3>
        <dl class="detail-facts">
          {record.citation && <Fact label="Citation">{record.citation}</Fact>}
          {record.education_levels.length > 0 && <Fact label="Education level">{record.education_levels.join("; ")}</Fact>}
          {record.audience.length > 0 && <Fact label="Audience">{record.audience.join("; ")}</Fact>}
          {record.locations.length > 0 && <Fact label="Location">{record.locations.join("; ")}</Fact>}
          {otherLanguages.length > 0 && <Fact label="Language">{record.languages.join(", ")}</Fact>}
          {record.institutions.length > 0 && <Fact label="Institution">{record.institutions.join("; ")}</Fact>}
          {record.sponsors.length > 0 && <Fact label="Sponsor">{record.sponsors.join("; ")}</Fact>}
          {record.grants.length > 0 && (
            <Fact label="IES grant">
              {record.grants.map((g, i) => (
                <>{i > 0 && ", "}{g.url ? <a key={g.number} href={g.url} target="_blank" rel="noopener noreferrer">{g.number}</a> : g.number}</>
              ))}
            </Fact>
          )}
          {record.laws.length > 0 && <Fact label="Laws">{record.laws.join("; ")}</Fact>}
          {record.tests.length > 0 && <Fact label="Tests and surveys">{record.tests.join("; ")}</Fact>}
          {record.issn.length > 0 && <Fact label="ISSN">{record.issn.join(", ")}</Fact>}
          {record.isbn.length > 0 && <Fact label="ISBN">{record.isbn.join(", ")}</Fact>}
          {record.abstractor && <Fact label="Abstract by">{record.abstractor}</Fact>}
          {record.publisher && <Fact label="Publisher">{record.publisher}</Fact>}
          {record.year_added && <Fact label="Added to ERIC">{record.year_added}</Fact>}
        </dl>
      </section>
    </div>
  );
}

render(
  <AppShell<RecordDetailOutput> toolName="eric_get_record" label="Record">{(data, ctx) => <RecordDetail record={data} ctx={ctx} />}</AppShell>,
  document.getElementById("app")!
);
