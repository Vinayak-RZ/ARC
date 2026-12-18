import { PageHeader } from "../components/PageHeader.jsx";
import { MascotState } from "../components/MascotState.jsx";

export function WorkspacesPage({ onNavigate }) {
  return (
    <div className="page-column workspaces-page">
      <PageHeader title="Workspaces" lede="Group problems, studio sessions and notes into one project." />
      <MascotState
        kind="empty"
        title="Nothing to group yet"
        message="No workspaces yet. Projects will live here; until then, your runs are under Problems and your canvases under Studios."
        actionLabel="Open Problems"
        onAction={() => onNavigate?.({ view: "problems" })}
      />
    </div>
  );
}
