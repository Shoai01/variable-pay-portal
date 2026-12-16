import React, { useState } from "react";
import { LogOut } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../components/ui/Card.jsx";
import { Button } from "../components/ui/Button.jsx";
import { Alert } from "../components/ui/Alert.jsx";
import { BrandLogo } from "../components/ui/BrandLogo.jsx";
import { AuthShell } from "../components/layout/AuthShell.jsx";
import { LoginForm } from "../features/auth/components/LoginForm.jsx";
import { ManagerSso } from "../features/auth/components/ManagerSso.jsx";
import { useAuth } from "../lib/auth/AuthContext.jsx";
import { PrivacyPolicyPage } from "./PrivacyPolicyPage.jsx";
import { TermsPage } from "./TermsPage.jsx";

export function LoginPage() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [activeView, setActiveView] = useState("login"); // 'login' | 'privacy' | 'terms'
  const [loginSuccessMessage, setLoginSuccessMessage] = useState(false);
  if (activeView === "privacy") {
    return <PrivacyPolicyPage onBack={() => setActiveView("login")} />;
  }

  if (activeView === "terms") {
    return <TermsPage onBack={() => setActiveView("login")} />;
  }

  const legalFooter = (
    <>
      <div className="flex items-center justify-center gap-4 text-xs text-content-muted">
        <button
          type="button"
          onClick={() => setActiveView("privacy")}
          className="hover:text-content-primary hover:underline transition-colors focus-ring rounded"
        >
          Privacy Policy
        </button>
        <span aria-hidden="true">|</span>
        <button
          type="button"
          onClick={() => setActiveView("terms")}
          className="hover:text-content-primary hover:underline transition-colors focus-ring rounded"
        >
          Terms and Conditions
        </button>
      </div>
      <p className="mt-2 text-xs text-content-muted">
        AutomationEdge Variable Pay Portal &bull; Enterprise Compensation System
      </p>
    </>
  );

  return (
    <AuthShell footer={legalFooter}>
      {/* Main card */}
      <Card className="shadow-raised sm:p-8">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto flex justify-center mb-3">
              <div className="p-2 rounded-lg bg-surface-panel border border-line/90 shadow-sm flex items-center justify-center">
                <BrandLogo
                  variant="icon"
                  className="h-9 w-9"
                  alt="AutomationEdge"
                />
              </div>
            </div>
            <CardTitle className="text-2xl font-semibold text-content-primary">
              Variable Pay Portal
            </CardTitle>
            <CardDescription className="text-content-secondary">
              Sign in with your enterprise credentials to access compensation
              workflows.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-2">
            {isLoading ? (
              <div className="py-8 flex flex-col items-center justify-center text-content-muted text-sm gap-2">
                <div className="w-6 h-6 border-2 border-line-strong border-t-brand rounded-full animate-spin" />
                <span>Checking active session...</span>
              </div>
            ) : isAuthenticated && user ? (
              <div className="space-y-4">
                <Alert variant="success" title="Session active">
                  You are currently authenticated as{" "}
                  <strong className="text-content-primary">
                    {user.full_name || user.username}
                  </strong>
                  .
                </Alert>

                <div className="p-3.5 bg-surface-sunken rounded-md border border-line text-xs space-y-1.5 font-mono text-content-secondary">
                  <div className="flex justify-between">
                    <span className="text-content-muted">Username:</span>
                    <span>{user.username}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-content-muted">Role:</span>
                    <span className="font-semibold text-content-primary uppercase">
                      {user.role}
                    </span>
                  </div>
                  {user.email && (
                    <div className="flex justify-between">
                      <span className="text-content-muted">Email:</span>
                      <span>{user.email}</span>
                    </div>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={logout}
                  icon={LogOut}
                >
                  Sign out
                </Button>
              </div>
            ) : (
              <>
                {loginSuccessMessage && (
                  <Alert variant="success" title="Authentication successful">
                    Session created. Preparing portal access...
                  </Alert>
                )}
                <LoginForm
                  onSuccess={() => {
                    setLoginSuccessMessage(true);
                  }}
                />
                <ManagerSso />
              </>
            )}
          </CardContent>
      </Card>

      {/* Security notice */}
      <p className="mt-4 text-center text-xs text-content-muted leading-normal">
        Authorized personnel only. All access attempts and data interactions are
        logged and audited.
      </p>
    </AuthShell>
  );
}
