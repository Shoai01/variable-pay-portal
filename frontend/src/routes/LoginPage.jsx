import React, { useState, useEffect } from "react";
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
import { LoginForm } from "../features/auth/components/LoginForm.jsx";
import { ManagerSso } from "../features/auth/components/ManagerSso.jsx";
import { useAuth } from "../lib/auth/AuthContext.jsx";
import { apiFetch } from "../lib/api/client.js";
import { PrivacyPolicyPage } from "./PrivacyPolicyPage.jsx";
import { TermsPage } from "./TermsPage.jsx";

export function LoginPage() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [activeView, setActiveView] = useState("login"); // 'login' | 'privacy' | 'terms'
  const [loginSuccessMessage, setLoginSuccessMessage] = useState(false);
  const [isEngineActive, setIsEngineActive] = useState(true);

  useEffect(() => {
    let isMounted = true;
    apiFetch("/api/v1/health")
      .then((res) => {
        if (isMounted) setIsEngineActive(res?.status === "ok");
      })
      .catch(() => {
        if (isMounted) setIsEngineActive(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  if (activeView === "privacy") {
    return <PrivacyPolicyPage onBack={() => setActiveView("login")} />;
  }

  if (activeView === "terms") {
    return <TermsPage onBack={() => setActiveView("login")} />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between px-4 sm:px-6 lg:px-8 py-8">
      {/* Top header with full AutomationEdge branding */}
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandLogo
            variant="full"
            className="h-6 w-auto"
            alt="AutomationEdge"
          />
          <div
            className="h-4 w-px bg-slate-300 hidden sm:block"
            aria-hidden="true"
          />
          <span className="font-semibold text-slate-800 tracking-tight text-xs hidden sm:inline">
            Variable Pay Portal
          </span>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-mono font-medium tracking-wider transition-colors ${
            isEngineActive
              ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600"
              : "border-rose-500/30 bg-rose-500/5 text-rose-600"
          }`}
          title={
            isEngineActive
              ? "Backend Engine Connected and Running"
              : "Backend Engine Disconnected"
          }
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isEngineActive
                ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]"
                : "bg-rose-500"
            }`}
            aria-hidden="true"
          />
          <span>{isEngineActive ? "Engine Active" : "Backend Offline"}</span>
        </div>
      </header>

      {/* Main card */}
      <main className="w-full max-w-md mx-auto my-auto py-8">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto flex justify-center mb-3">
              <div className="p-2 rounded-lg bg-white border border-slate-200/90 shadow-sm flex items-center justify-center">
                <BrandLogo
                  variant="icon"
                  className="h-9 w-9"
                  alt="AutomationEdge"
                />
              </div>
            </div>
            <CardTitle className="text-2xl font-semibold text-slate-900">
              Variable Pay Portal
            </CardTitle>
            <CardDescription className="text-slate-600">
              Sign in with your enterprise credentials to access compensation
              workflows.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-2">
            {isLoading ? (
              <div className="py-8 flex flex-col items-center justify-center text-slate-500 text-sm gap-2">
                <div className="w-6 h-6 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
                <span>Checking active session...</span>
              </div>
            ) : isAuthenticated && user ? (
              <div className="space-y-4">
                <Alert variant="success" title="Session active">
                  You are currently authenticated as{" "}
                  <strong className="text-slate-900">
                    {user.full_name || user.username}
                  </strong>
                  .
                </Alert>

                <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200 text-xs space-y-1.5 font-mono text-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Username:</span>
                    <span>{user.username}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Role:</span>
                    <span className="font-semibold text-[#0A1628] uppercase">
                      {user.role}
                    </span>
                  </div>
                  {user.email && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Email:</span>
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
        <p className="mt-4 text-center text-xs text-slate-500 leading-normal">
          Authorized personnel only. All access attempts and data interactions
          are logged and audited.
        </p>
      </main>

      {/* Footer with required legal links */}
      <footer className="w-full max-w-md mx-auto text-center pt-4 border-t border-slate-200">
        <div className="flex items-center justify-center gap-4 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => setActiveView("privacy")}
            className="hover:text-slate-800 hover:underline transition-colors"
          >
            Privacy Policy
          </button>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            onClick={() => setActiveView("terms")}
            className="hover:text-slate-800 hover:underline transition-colors"
          >
            Terms and Conditions
          </button>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          AutomationEdge Variable Pay Portal &bull; Enterprise Compensation
          System
        </p>
      </footer>
    </div>
  );
}
