import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "./Button.jsx";
import { BrandLogo } from "./BrandLogo.jsx";

/**
 * Accessible Error Boundary component.
 * Catches JavaScript errors anywhere in child component trees, logs them,
 * and renders an accessible fallback UI.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // In production, send to structured telemetry / logging endpoint
    console.error("ErrorBoundary caught an unhandled error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface-sunken flex items-center justify-center p-6 text-content-primary">
          <div className="max-w-md w-full bg-surface-panel rounded-xl border border-line p-8 shadow-sm text-center space-y-6">
            <div className="flex justify-center">
              <BrandLogo variant="full" />
            </div>

            <div className="w-12 h-12 rounded-full bg-status-error/10 text-status-error-fg mx-auto flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight">
                An unexpected error occurred
              </h2>
              <p className="text-xs text-content-secondary leading-relaxed">
                The application encountered an issue while rendering this view.
                Your session is preserved. Please try resetting the interface.
              </p>
            </div>

            {process.env.NODE_ENV !== "production" && this.state.error && (
              <div className="text-left bg-surface-sunken border border-line rounded-md p-3 max-h-32 overflow-y-auto text-xs font-mono text-status-error-fg">
                {this.state.error.toString()}
              </div>
            )}

            <Button
              variant="primary"
              size="md"
              onClick={this.handleReset}
              icon={RotateCcw}
              className="w-full"
            >
              Reload Application
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
