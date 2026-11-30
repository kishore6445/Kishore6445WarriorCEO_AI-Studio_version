import React from 'react';
import { Alert, Button, ErrorState } from './ui';

interface ErrorBoundaryState {
  hasError: boolean;
  confirmReset: boolean;
}

const WORKSPACE_STORAGE_KEYS = [
  'warrior_ceo_command_v2',
  'ceo_board_new_task_draft_v1',
];

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, confirmReset: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true, confirmReset: false };
  }

  componentDidCatch(): void {
    // Intentionally omit exposing raw stack traces or technical internals in the UI.
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetWorkspace = () => {
    try {
      WORKSPACE_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {
      // Ignore storage access restrictions during recovery
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-background text-on-surface flex items-center justify-center p-6">
        <ErrorState
          className="w-full max-w-lg"
          statusLabel="Workspace Recovery"
          title="Something interrupted this view"
          description="CEO Board paused to prevent your workspace from getting stuck. This usually happens after an interrupted browser update or an unreadable saved entry."
          guidance={
            <>
              <strong>What to do next:</strong> Reload the workspace first — your saved data is kept
              intact. If the issue happens again after reloading, reset the saved browser copy to
              start clean with default sample data.
            </>
          }
          primaryAction={{ label: 'Reload Workspace', onClick: this.handleReload }}
          secondaryAction={
            this.state.confirmReset
              ? undefined
              : {
                  label: 'Reset Saved Workspace',
                  onClick: () => this.setState({ confirmReset: true }),
                }
          }
        >
          {this.state.confirmReset && (
            <Alert
              tone="error"
              title="Resetting clears your browser-saved tasks, notes, and goals and restores sample data. Continue?"
              actions={
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => this.setState({ confirmReset: false })}
                  >
                    Cancel
                  </Button>
                  <Button variant="danger" size="sm" onClick={this.handleResetWorkspace}>
                    Confirm Reset &amp; Reload
                  </Button>
                </>
              }
            />
          )}
        </ErrorState>
      </div>
    );
  }
}
