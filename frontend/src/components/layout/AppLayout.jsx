import React, { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Users,
  Award,
  TrendingUp,
  FileText,
  Calculator,
  FileBarChart,
  UserCheck,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Bell,
  ChevronDown,
  Shield,
} from "lucide-react";
import { BrandLogo } from "../ui/BrandLogo.jsx";
import { useAuth } from "../../lib/auth/AuthContext.jsx";

export function AppLayout({ children, activeTab = "dashboard", onNavigate }) {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState(
    () => localStorage.getItem("vp_theme") || "dark",
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("vp_theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Menu items matching Screen 1 of Variable Pay Portal UI Wireframes
  const navItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      active: true,
    },
    {
      id: "employees",
      label: "Employee Management",
      icon: Users,
      active: true,
    },
    {
      id: "grading",
      label: "Quarterly Grading",
      icon: Award,
      disabled: true,
      stage: "Stage 3",
    },
    {
      id: "salary",
      label: "Salary Increment",
      icon: TrendingUp,
      disabled: true,
      stage: "Stage 4",
    },
    {
      id: "policies",
      label: "Policy Management",
      icon: FileText,
      disabled: true,
      stage: "Stage 5",
    },
    {
      id: "calculations",
      label: "Calculations",
      icon: Calculator,
      disabled: true,
      stage: "Stage 5",
    },
    {
      id: "reports",
      label: "Reports",
      icon: FileBarChart,
      disabled: true,
      stage: "Stage 6",
    },
    {
      id: "users",
      label: "Users & Roles",
      icon: UserCheck,
      active: true,
    },
  ];

  const handleNavClick = (id) => {
    if (onNavigate) {
      onNavigate(id);
    }
    setIsMobileOpen(false);
  };

  const userInitial = (user?.full_name ||
    user?.username ||
    "U")[0].toUpperCase();

  return (
    <div className="h-screen w-full overflow-hidden flex bg-[var(--color-bg-app)] text-[var(--color-text-primary)]">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden backdrop-blur-sm"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Vertical Sidebar / Side Panel (Matching Wireframe Screen 1) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 h-full border-r border-[var(--color-border)] bg-[var(--color-bg-panel)] flex flex-col justify-between transition-transform duration-200 ease-in-out overflow-y-auto lg:static lg:translate-x-0 ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col">
          {/* Sidebar Header with Brand */}
          <div className="h-16 flex items-center justify-between px-5 border-b border-[var(--color-border)]">
            <div className="flex items-center gap-2.5">
              <BrandLogo
                variant="full"
                className="h-6 w-auto"
                alt="AutomationEdge"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-2.5 border-b border-[var(--color-border)]/50 bg-[var(--color-bg-app)]/30 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[var(--color-brand-orange)]" />
            <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--color-text-muted)]">
              Variable Pay Portal
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              if (item.disabled) {
                return (
                  <div
                    key={item.id}
                    title={`${item.label} (${item.stage})`}
                    className="flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-medium text-[var(--color-text-muted)] opacity-50 cursor-not-allowed select-none"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-border)] text-[var(--color-text-muted)]">
                      {item.stage}
                    </span>
                  </div>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-semibold relative transition-colors focus-ring ${
                    isActive
                      ? "bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)] shadow-sm"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>

                  {isActive && (
                    <div
                      className="absolute right-0 top-1.5 bottom-1.5 w-[3px] rounded-l-full bg-[var(--color-brand-orange)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer with Logout & Compliance Links (Pinned, Non-scrolling) */}
        <div className="p-3 border-t border-[var(--color-border)] space-y-2">
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-status-error)] hover:bg-[var(--color-status-error-bg)] transition-colors focus-ring"
          >
            <LogOut className="w-4 h-4" />
            <span>{isLoggingOut ? "Signing out..." : "Logout"}</span>
          </button>

          <div className="pt-2 border-t border-[var(--color-border)]/50 flex items-center justify-center gap-2 text-[10px] text-[var(--color-text-muted)]">
            <button
              type="button"
              onClick={() => onNavigate && onNavigate("privacy")}
              className="hover:underline hover:text-[var(--color-text-secondary)] focus-ring"
            >
              Privacy Policy
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onNavigate && onNavigate("terms")}
              className="hover:underline hover:text-[var(--color-text-secondary)] focus-ring"
            >
              Terms
            </button>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header Bar (Fixed / Non-scrolling at Top of Main Viewport) */}
        <header className="h-16 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-bg-panel)] px-4 sm:px-6 lg:px-8 flex items-center justify-between z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-semibold text-sm tracking-tight text-[var(--color-text-primary)] hidden sm:inline">
              Compensation Operations
            </span>
          </div>

          {/* Top Right User Profile & Controls */}
          <div className="flex items-center gap-3.5">
            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-brand-orange)] focus-ring transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Notification Bell Icon */}
            <button
              type="button"
              className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring transition-colors relative"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--color-brand-orange)]" />
            </button>

            {/* User Avatar Circle & Dropdown Header */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 p-1.5 rounded-md hover:bg-[var(--color-bg-app)] border border-transparent hover:border-[var(--color-border)] transition-colors focus-ring"
              >
                <div className="w-8 h-8 rounded-full bg-[#0A66C2] text-white font-bold text-xs flex items-center justify-center shadow-sm">
                  {userInitial}
                </div>
                <div className="text-left hidden md:block">
                  <p className="text-xs font-semibold leading-tight text-[var(--color-text-primary)]">
                    {user?.full_name || user?.username}
                  </p>
                  <p className="text-[10px] text-[var(--color-text-muted)] font-medium">
                    {user?.role}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-muted)] hidden md:block" />
              </button>

              {/* User Dropdown */}
              {isUserMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-lg py-1.5 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-[var(--color-border)]">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {user?.full_name || user?.username}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                      {user?.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onNavigate && onNavigate("privacy");
                    }}
                    className="w-full text-left px-3 py-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] flex items-center gap-2"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Privacy Policy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onNavigate && onNavigate("terms");
                    }}
                    className="w-full text-left px-3 py-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)] flex items-center gap-2 border-b border-[var(--color-border)]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Terms and Conditions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      handleLogout();
                    }}
                    className="w-full text-left px-3 py-2 text-[var(--color-status-error)] hover:bg-[var(--color-status-error-bg)] flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Dashboard Viewport: ONLY the dashboard content scrolls */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl w-full mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
