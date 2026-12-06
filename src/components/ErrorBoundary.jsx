import React from "react";
import { AlertTriangle, RefreshCw, LogIn } from "lucide-react";
import "./ErrorBoundary.css";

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

  componentDidCatch() {
    // Error state is rendered gracefully by ErrorBoundary UI
  }

  handleReload = () => {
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
