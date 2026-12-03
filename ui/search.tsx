import { render } from "preact";
import type { SearchOutput } from "../server/output-types";
import { AppShell, type ShellContext } from "./shared/components/AppShell";
import { RecordList } from "./shared/components/RecordList";
import { ResultsHeader } from "./shared/components/ResultsHeader";
import "./shared/styles/base.css";
import "./shared/styles/components.css";

function SearchView({ data, ctx }: { data: SearchOutput; ctx: ShellContext }) {
  const navigate = ctx.navigate;
  return (
    <div class="results-container">
      <ResultsHeader data={data} toggles={["peer_reviewed", "full_text_only"]} onNavigate={navigate} busy={ctx.busy} />
      <RecordList
        data={data}
        ctx={ctx}
        onNavigate={navigate}
        // A descriptor replaces the query; the filters in force stay
        onDescriptor={navigate ? (d) => navigate({ query: d, search_type: "subject", start: 0 }) : undefined}
        busy={ctx.busy}
        emptyMessage={data.page.total > 0 ? "No results on this page." : "No results found."}
      />
    </div>
  );
}

render(
  <AppShell<SearchOutput> toolName="eric_search" label="Records">{(data, ctx) => <SearchView data={data} ctx={ctx} />}</AppShell>,
  document.getElementById("app")!
);
