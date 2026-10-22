import React, { useState } from "react";
import { AuthProvider, useAuth } from "../lib/auth/AuthContext.jsx";
import { LoginPage } from "../routes/LoginPage.jsx";
import { AppLayout } from "../components/layout/AppLayout.jsx";
import { DashboardView } from "../features/dashboard/components/DashboardView.jsx";
import { EmployeeListView } from "../features/employees/components/EmployeeListView.jsx";
import { UserListView } from "../features/users/components/UserListView.jsx";
import { PrivacyPolicyPage } from "../routes/PrivacyPolicyPage.jsx";
import { TermsPage } from "../routes/TermsPage.jsx";

function AppContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const [currentView, setCurrentView] = useState("dashboard");

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-app)] flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-[#F26522] rounded-full animate-spin" />
        <span className="text-sm font-medium">Initializing portal...</span>
      </div>
    );
  }

  // Unauthenticated routing
  if (!isAuthenticated) {
    if (currentView === "privacy") {
      return <PrivacyPolicyPage onBack={() => setCurrentView("dashboard")} />;
    }
    if (currentView === "terms") {
      return <TermsPage onBack={() => setCurrentView("dashboard")} />;
    }
    return <LoginPage />;
  }

  // Authenticated application shell
  return (
    <AppLayout activeTab={currentView} onNavigate={setCurrentView}>
      {currentView === "dashboard" && (
        <DashboardView onNavigate={setCurrentView} />
      )}
      {currentView === "employees" && <EmployeeListView />}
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
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
