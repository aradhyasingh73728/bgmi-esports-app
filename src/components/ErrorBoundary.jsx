import React from "react";
import { AlertTriangle, RefreshCw, LogIn } from "lucide-react";
import "./ErrorBoundary.css";

const CHUNK_RELOAD_KEY = "ca_chunk_reload_once";

const isChunkLoadError = (error) => {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  return (
    name === "ChunkLoadError" ||
    /Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module/i.test(
      message
    )
  );
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected interface error occurred.",
    };
  }

  componentDidCatch(error) {
    if (!isChunkLoadError(error)) return;
    try {
      const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === "1";
      if (!alreadyReloaded) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
        window.location.reload();
      }
    } catch {
      // Ignore storage access errors
    }
  }

  componentDidMount() {
    try {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  handleReload = () => {
    try {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    } catch {
      // Ignore storage access errors
    }
    window.location.reload();
  };

  handleGoLogin = () => {
    this.setState({ hasError: false, errorMessage: "" });
    window.location.assign("/login");
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="ca-error-boundary-wrap" role="alert">
          <div className="ca-error-boundary-card">
            <div className="ca-error-boundary-icon">
              <AlertTriangle size={28} />
            </div>
            <span className="ca-error-boundary-eyebrow">CRIMSON ARENA</span>
            <h2>View Recovery Required</h2>
            <p>
              {this.state.errorMessage ||
                "A temporary script or chunk loading issue occurred. Reload to resume."}
            </p>
            <div className="ca-error-boundary-actions">
              <button
                type="button"
                className="ca-btn-primary"
                onClick={this.handleReload}
              >
                <RefreshCw size={15} />
                <span>Reload Arena</span>
              </button>
              <button
                type="button"
                className="ca-btn-secondary"
                onClick={this.handleGoLogin}
              >
                <LogIn size={15} />
                <span>Back to Sign In</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
