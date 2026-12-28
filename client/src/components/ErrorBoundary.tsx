import { Component, type ReactNode } from "react";
import { EntryPage } from "./Shell";
import { Button } from "./ui";

/** Shown instead of a blank screen if a page fails unexpectedly. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <EntryPage title="This page could not open" intro="Check your connection, then load it again. Nothing has been changed.">
        <Button className="w-full" onClick={() => window.location.reload()}>
          Load again
        </Button>
      </EntryPage>
    );
  }
}
