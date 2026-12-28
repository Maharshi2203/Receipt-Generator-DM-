import { Link, useNavigate } from "react-router";
import { HOME } from "../auth/session";
import { Icon } from "./Icon";

/** Returns to the page they came from, or to the receipts list if this page was opened directly. */
export function BackLink() {
  const navigate = useNavigate();
  return (
    <Link
      to={HOME}
      onClick={(event) => {
        const newTab = event.ctrlKey || event.metaKey || event.shiftKey;
        // The router numbers each page it has shown since the app was opened.
        const visited = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        if (newTab || visited === 0) return;
        event.preventDefault();
        void navigate(-1);
      }}
      className="mb-1 inline-flex min-h-11 touch-manipulation items-center gap-1.5 pr-3 font-semibold text-muted transition-colors hover:text-brand active:text-brand"
    >
      <Icon name="back" />
      Back
    </Link>
  );
}
