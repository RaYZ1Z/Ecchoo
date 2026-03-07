import { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError && this.state.error) {
      return (
        <div
          style={{
            minHeight: "100dvh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem",
            background: "var(--echo-bg-deep)",
            color: "var(--echo-text)",
            fontFamily: "system-ui, sans-serif",
            textAlign: "center"
          }}
        >
          {/* Broken wave icon */}
          <div style={{ marginBottom: "1.5rem", opacity: 0.6 }}>
            <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
              <circle cx="40" cy="40" r="36" stroke="var(--echo-error)" strokeWidth="2" strokeDasharray="6 4" opacity="0.4" />
              <circle cx="40" cy="40" r="24" stroke="var(--echo-error)" strokeWidth="1.5" strokeDasharray="4 6" opacity="0.25" />
              <path d="M28 42 C32 36, 36 48, 40 42 C44 36, 48 48, 52 42" stroke="var(--echo-error)" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.7" />
              <line x1="24" y1="24" x2="56" y2="56" stroke="var(--echo-error)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
            </svg>
          </div>
          <h2 style={{ margin: "0 0 0.5rem", color: "var(--echo-error)", fontSize: "1.4rem", fontWeight: 700 }}>
            Сигнал потерян
          </h2>
          <p style={{ margin: "0 0 1.5rem", color: "var(--echo-text-secondary)", maxWidth: 360 }}>
            Произошла ошибка. Попробуйте обновить страницу.
          </p>
          <pre
            style={{
              padding: "0.85rem 1.25rem",
              background: "var(--echo-error-dim)",
              border: "1px solid rgba(248, 113, 113, 0.15)",
              borderRadius: "var(--echo-radius)",
              fontSize: "0.82rem",
              overflow: "auto",
              maxWidth: "100%",
              color: "var(--echo-error)",
              marginBottom: "1.5rem",
              backdropFilter: "blur(12px)"
            }}
          >
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "0.8rem 2rem",
              borderRadius: "var(--echo-radius)",
              border: "1px solid var(--echo-border-accent)",
              background: "var(--echo-accent-dim)",
              color: "var(--echo-accent)",
              fontWeight: 600,
              cursor: "pointer",
              fontSize: "0.95rem",
              backdropFilter: "blur(12px)",
              transition: "all var(--echo-transition)"
            }}
          >
            Обновить страницу
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
