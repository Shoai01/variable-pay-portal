import React, { useState } from "react";
import { AuthProvider, useAuth } from "../lib/auth/AuthContext.jsx";
import { ErrorBoundary } from "../components/ui/ErrorBoundary.jsx";
import { ToastProvider } from "../components/ui/Toast.jsx";
import { LoginPage } from "../routes/LoginPage.jsx";
import { AppLayout } from "../components/layout/AppLayout.jsx";
import { DashboardView } from "../features/dashboard/components/DashboardView.jsx";
import { EmployeeListView } from "../features/employees/components/EmployeeListView.jsx";
import { GradingView } from "../features/grading/components/GradingView.jsx";
import { GradingWindowsView } from "../features/grading-windows/components/GradingWindowsView.jsx";
import { UserListView } from "../features/users/components/UserListView.jsx";
import { PrivacyPolicyPage } from "../routes/PrivacyPolicyPage.jsx";
import { TermsPage } from "../routes/TermsPage.jsx";
import { ResetPasswordPage } from "../routes/ResetPasswordPage.jsx";

function AppContent() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const [requestedView, setCurrentView] = useState("dashboard");
  // Admin has no dashboard: it starts on, and is kept to, account management.
  const currentView =
    user?.role === "Admin" && requestedView === "dashboard"
      ? "users"
      : requestedView;

  // Check if browser is on password reset / activation route or has token param
  const searchParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : null;
  const resetTokenFromUrl = searchParams?.get("token");
  const isResetPath =
    typeof window !== "undefined" &&
    (window.location.pathname === `${import.meta.env.BASE_URL}reset-password` ||
      Boolean(resetTokenFromUrl));

  if (isResetPath) {
    return (
      <div className="h-full w-full overflow-y-auto overflow-x-hidden">
        <ResetPasswordPage
          initialToken={resetTokenFromUrl}
          onDone={() => {
            window.location.href = import.meta.env.BASE_URL;
          }}
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-full w-full bg-surface-sunken flex flex-col items-center justify-center gap-3 text-content-muted">
        <div className="w-8 h-8 border-2 border-line-strong border-t-brand rounded-full animate-spin" />
        <span className="text-sm font-medium">Initializing portal...</span>
      </div>
    );
  }

  // Unauthenticated routing
  if (!isAuthenticated) {
    return (
      <div className="h-full w-full overflow-y-auto overflow-x-hidden">
        {currentView === "privacy" && (
          <PrivacyPolicyPage onBack={() => setCurrentView("dashboard")} />
        )}
        {currentView === "terms" && (
          <TermsPage onBack={() => setCurrentView("dashboard")} />
        )}
        {currentView !== "privacy" && currentView !== "terms" && <LoginPage />}
      </div>
    );
  }

  // Authenticated application shell
  return (
    <AppLayout activeTab={currentView} onNavigate={setCurrentView}>
      {currentView === "dashboard" && (
        <DashboardView onNavigate={setCurrentView} />
      )}
      {currentView === "employees" && <EmployeeListView />}
      {currentView === "grading" && <GradingView />}
      {currentView === "grading-windows" && <GradingWindowsView />}
      {currentView === "users" && <UserListView />}
      {currentView === "privacy" && (
        <PrivacyPolicyPage onBack={() => setCurrentView("dashboard")} />
      )}
      {currentView === "terms" && (
        <TermsPage onBack={() => setCurrentView("dashboard")} />
      )}
    </AppLayout>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
