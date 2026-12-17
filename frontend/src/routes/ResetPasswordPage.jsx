import React, { useState, useEffect } from "react";
import {
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../components/ui/Card.jsx";
import { Button } from "../components/ui/Button.jsx";
import { Input } from "../components/ui/Input.jsx";
import { Alert } from "../components/ui/Alert.jsx";
import { AuthShell } from "../components/layout/AuthShell.jsx";
import { authApi } from "../lib/api/index.js";

export function ResetPasswordPage({ initialToken, onDone }) {
  const [token, setToken] = useState(initialToken || "");
  const [isVerifying, setIsVerifying] = useState(true);
  const [tokenDetails, setTokenDetails] = useState(null);
  const [verifyError, setVerifyError] = useState(null);

  // Form inputs
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    let activeToken = token;
    if (!activeToken) {
      const params = new URLSearchParams(window.location.search);
      activeToken = params.get("token") || "";
      setToken(activeToken);
    }

    if (!activeToken) {
      setIsVerifying(false);
      setVerifyError("No activation token was provided in the link.");
      return;
    }

    let isMounted = true;
    authApi
      .verifyResetToken(activeToken)
      .then((res) => {
        if (!isMounted) return;
        if (res.valid) {
          setTokenDetails(res);
          setVerifyError(null);
        } else {
          setVerifyError(
            res.message || "This activation link is invalid or has expired.",
          );
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setVerifyError(err.message || "Failed to verify activation link.");
      })
      .finally(() => {
        if (isMounted) setIsVerifying(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleReturnToLogin = () => {
    if (onDone) {
      onDone();
    } else {
      window.location.href = import.meta.env.BASE_URL;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    if (newPassword.length < 8) {
      setSubmitError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setSubmitError("Passwords do not match. Please re-enter.");
      return;
    }

    try {
      setIsSubmitting(true);
      await authApi.resetPassword(token, newPassword);
      setIsSuccess(true);
    } catch (err) {
      setSubmitError(
        err.message || "Failed to update password. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const footer = (
    <p className="text-xs text-content-muted">
      &copy; {new Date().getFullYear()} AutomationEdge. Variable Pay Portal.
    </p>
  );

  return (
    <AuthShell footer={footer}>
      {/* Main Card */}
      <Card className="shadow-raised sm:p-8">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto flex justify-center mb-3">
              <div className="p-2.5 rounded-xl bg-surface-panel text-white shadow-sm flex items-center justify-center">
                <KeyRound className="h-7 w-7 text-status-success-fg" />
              </div>
            </div>
            <CardTitle className="text-xl font-semibold text-content-primary">
              {isSuccess
                ? "Password Updated"
                : tokenDetails?.purpose === "activation"
                  ? "Activate Your Account"
                  : "Set New Password"}
            </CardTitle>
            <CardDescription className="text-content-secondary text-xs">
              {isSuccess
                ? "Your credentials have been securely registered"
                : "Create a secure password to access your portal account"}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-3">
            {/* Loading / Verifying State */}
            {isVerifying && (
              <div className="py-8 flex flex-col items-center justify-center gap-3 text-content-muted">
                <RefreshCw className="w-6 h-6 animate-spin text-content-muted" />
                <p className="text-xs font-medium">
                  Verifying activation token...
                </p>
              </div>
            )}

            {/* Invalid or Expired Token */}
            {!isVerifying && verifyError && (
              <div className="space-y-4">
                <Alert variant="danger" title="Activation Link Invalid">
                  {verifyError}
                </Alert>
                <p className="text-xs text-content-muted text-center">
                  This link may have expired or already been used. Please
                  contact your system administrator to receive a new activation
                  link.
                </p>
                <Button
                  variant="primary"
                  className="w-full"
                  onClick={handleReturnToLogin}
                >
                  Return to Sign In
                </Button>
              </div>
            )}

            {/* Success State */}
            {!isVerifying && isSuccess && (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-status-success/10 border border-status-success/30 rounded-lg space-y-2">
                  <div className="flex items-center justify-center gap-2 text-status-success-fg font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-status-success-fg" />
                    Account Ready
                  </div>
                  <p className="text-xs text-status-success-fg">
                    Your password has been successfully configured. You can now
                    sign in with your username and new password.
                  </p>
                </div>

                {tokenDetails?.username && (
                  <div className="p-3 bg-surface-sunken rounded-lg text-left text-xs font-mono text-content-secondary space-y-1">
                    <div>
                      <span className="text-content-muted font-sans">
                        Username:
                      </span>{" "}
                      <span className="font-semibold text-content-primary">
                        {tokenDetails.username}
                      </span>
                    </div>
                  </div>
                )}

                <Button
                  variant="primary"
                  className="w-full"
                  onClick={handleReturnToLogin}
                  icon={ArrowRight}
                >
                  Proceed to Sign In
                </Button>
              </div>
            )}

            {/* Active Password Form */}
            {!isVerifying && !verifyError && !isSuccess && tokenDetails && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* User Greeting Card */}
                <div className="p-3 bg-surface-sunken border border-line rounded-lg text-xs space-y-1 text-content-secondary">
                  <div className="font-medium text-content-primary flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-status-success-fg" />
                    {tokenDetails.full_name}
                  </div>
                  <div className="font-mono text-content-muted">
                    Username:{" "}
                    <span className="text-content-primary font-semibold">
                      {tokenDetails.username}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <Alert variant="danger" title="Validation Error">
                    {submitError}
                  </Alert>
                )}

                {/* New Password */}
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-medium text-content-secondary mb-1"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      required
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary p-1"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-xs font-medium text-content-secondary mb-1"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      required
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary p-1"
                      aria-label={
                        showConfirmPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Password Criteria Checklist */}
                <div className="space-y-1 pt-1 text-xs text-content-muted">
                  <div
                    className={`flex items-center gap-1.5 ${
                      newPassword.length >= 8
                        ? "text-status-success-fg font-medium"
                        : ""
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    At least 8 characters
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      confirmPassword && newPassword === confirmPassword
                        ? "text-status-success-fg font-medium"
                        : ""
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Passwords match
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full mt-2"
                  disabled={
                    isSubmitting ||
                    newPassword.length < 8 ||
                    newPassword !== confirmPassword
                  }
                  icon={isSubmitting ? RefreshCw : CheckCircle2}
                >
                  {isSubmitting
                    ? "Setting Password..."
                    : "Save Password & Activate"}
                </Button>
              </form>
            )}
          </CardContent>
      </Card>
    </AuthShell>
  );
}
