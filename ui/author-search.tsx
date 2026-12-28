import { render } from "preact";
import type { SearchOutput } from "../server/output-types";
import { AppShell, type ShellContext } from "./shared/components/AppShell";
import { RecordList } from "./shared/components/RecordList";
import { ResultsHeader } from "./shared/components/ResultsHeader";
import "./shared/styles/base.css";
import "./shared/styles/components.css";

function AuthorView({ data, ctx }: { data: SearchOutput; ctx: ShellContext }) {
  const navigate = ctx.navigate;
  return (
    <div class="results-container">
      <ResultsHeader data={data} title={data.label} toggles={["peer_reviewed"]} onNavigate={navigate} busy={ctx.busy} />
      <RecordList
        data={data}
        ctx={ctx}
        onNavigate={navigate}
        // A descriptor narrows this author's works to that subject
        onDescriptor={navigate ? (d) => navigate({ query: `subject:"${d.replace(/"/g, '\\"')}"`, start: 0 }) : undefined}
        busy={ctx.busy}
        emptyMessage="No records found for this author. Try the surname alone, or the first name spelled out: an initial does not match it."
      />
    </div>
  );
}

render(
  <AppShell<SearchOutput> toolName="eric_author_search">{(data, ctx) => <AuthorView data={data} ctx={ctx} />}</AppShell>,
  document.getElementById("app")!
);
