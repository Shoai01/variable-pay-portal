import React, { useState, useEffect, useMemo } from "react";
import {
  LayoutDashboard,
  Users,
  Award,
  UserCheck,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  ChevronDown,
  Shield,
  FileText,
  CalendarRange,
} from "lucide-react";
import { BrandLogo } from "../ui/BrandLogo.jsx";
import { useAuth } from "../../lib/auth/AuthContext.jsx";
import { apiFetch } from "../../lib/api/client.js";
import { formatDate } from "../../lib/formatters.js";
import { useNotifications } from "../../features/notifications/hooks/useNotifications.js";
import { useSeenAlerts } from "../../features/notifications/hooks/useSeenAlerts.js";
import { PageHeaderSlotsContext } from "./PageHeader.jsx";

export function AppLayout({ children, activeTab = "dashboard", onNavigate }) {
  const { user, logout } = useAuth();
  const { alerts } = useNotifications();
  const { unseenCount, markAllSeen } = useSeenAlerts(alerts, user?.id);
  const [theme, setTheme] = useState(
    () => localStorage.getItem("vp_theme") || "dark",
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  // Desktop only: hides the side panel so the content can use the full width.
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("vp_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isBackendHealthy, setIsBackendHealthy] = useState(true);
  // Top-bar slots the active screen fills with its title, status and actions.
  const [titleSlot, setTitleSlot] = useState(null);
  const [actionsSlot, setActionsSlot] = useState(null);
  const [hasPageHeader, setHasPageHeader] = useState(false);
  const headerSlots = useMemo(
    () => ({ titleSlot, actionsSlot, registerHeader: setHasPageHeader }),
    [titleSlot, actionsSlot],
  );

  useEffect(() => {
    let isMounted = true;
    const checkHealth = async () => {
      try {
        const res = await apiFetch("/api/v1/health");
        if (isMounted) setIsBackendHealthy(res?.status === "ok");
      } catch {
        if (isMounted) setIsBackendHealthy(false);
      }
    };
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Looking at the bell counts as reading it, including alerts that arrive
  // while it is open.
  useEffect(() => {
    if (isNotificationOpen) markAllSeen();
  }, [isNotificationOpen, markAllSeen]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("vp_theme", theme);
  }, [theme]);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vp_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // Persistence is a convenience only.
      }
      return next;
    });
  };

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

  const navItems = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      active: true,
      roles: ["Payroll", "Manager"],
    },
    {
      id: "employees",
      label: "Employee Management",
      icon: Users,
      active: true,
      roles: ["Payroll", "Manager"],
    },
    {
      id: "grading-windows",
      label: "Grading Windows",
      icon: CalendarRange,
      active: true,
      roles: ["Payroll"],
    },
    {
      id: "grading",
      label: "Quarterly Grading",
      icon: Award,
      active: true,
      roles: ["Payroll", "Manager"],
    },
    {
      id: "users",
      label: "User Management",
      icon: UserCheck,
      active: true,
      roles: ["Admin"],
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
    <div className="h-full w-full overflow-hidden flex bg-[var(--color-bg-app)] text-[var(--color-text-primary)]">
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
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 h-full border-r border-[var(--color-border)] bg-[var(--color-bg-panel)] flex flex-col justify-between transition-[transform,width] duration-300 ease-in-out motion-reduce:transition-none overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:static lg:translate-x-0 ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${isSidebarCollapsed ? "lg:w-16" : ""}`}
      >
        <div className="flex flex-col w-full min-w-0">
          {/* Sidebar Header with Brand */}
          <div
            className={`h-16 flex items-center justify-between px-5 border-b border-[var(--color-border)] ${
              isSidebarCollapsed ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <div className="flex items-center gap-2.5">
              <BrandLogo
                variant="full"
                className={`h-6 w-auto ${isSidebarCollapsed ? "lg:hidden" : ""}`}
                alt="AutomationEdge"
              />
              {isSidebarCollapsed && (
                <BrandLogo
                  variant="icon"
                  className="hidden lg:block h-8 w-8"
                  alt="AutomationEdge"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              className={`hidden lg:inline-flex p-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] hover:text-[var(--color-brand-orange)] hover:border-[var(--color-brand-orange)] focus-ring transition-colors ${
                isSidebarCollapsed ? "lg:hidden" : ""
              }`}
              aria-label="Collapse side panel"
              title="Collapse side panel"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop only: expand control shown while the panel is a narrow icon rail */}
          {isSidebarCollapsed && (
            <div className="hidden lg:flex justify-center py-2.5 border-b border-[var(--color-border)]/50">
              <button
                type="button"
                onClick={toggleSidebar}
                className="p-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] hover:text-[var(--color-brand-orange)] hover:border-[var(--color-brand-orange)] focus-ring transition-colors"
                aria-label="Expand side panel"
                title="Expand side panel"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          <div
            className={`px-5 py-2.5 border-b border-[var(--color-border)]/50 bg-[var(--color-bg-app)]/30 flex items-center gap-2 ${
              isSidebarCollapsed ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <div
              className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                isBackendHealthy
                  ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]"
                  : "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.5)]"
              }`}
              title={
                isBackendHealthy
                  ? "Engine Active (Backend Connected)"
                  : "Backend Disconnected"
              }
              aria-label={
                isBackendHealthy ? "Engine Active" : "Backend Disconnected"
              }
            />
            <span
              className={`text-[11px] font-semibold tracking-wide uppercase text-[var(--color-text-muted)] whitespace-nowrap ${
                isSidebarCollapsed ? "lg:hidden" : ""
              }`}
            >
              Variable Pay Portal
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {navItems
              .filter((item) => !item.roles || item.roles.includes(user?.role))
              .map((item) => {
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
                    title={item.label}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-semibold whitespace-nowrap overflow-hidden relative transition-colors focus-ring ${
                      isActive
                        ? "bg-[var(--color-brand-orange-tint)] text-[var(--color-brand-orange)] shadow-sm"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-app)]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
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
        <div className="p-3 border-t border-[var(--color-border)] space-y-2 w-full min-w-0">
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            title="Logout"
            aria-label="Logout"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium whitespace-nowrap overflow-hidden text-[var(--color-text-secondary)] hover:text-[var(--color-status-error)] hover:bg-[var(--color-status-error-bg)] transition-colors focus-ring"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{isLoggingOut ? "Signing out..." : "Logout"}</span>
          </button>

          <div
            className={`pt-2 border-t border-[var(--color-border)]/50 flex items-center justify-center gap-2 text-[10px] text-[var(--color-text-muted)] whitespace-nowrap ${
              isSidebarCollapsed ? "lg:hidden" : ""
            }`}
          >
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
        <header className="min-h-16 py-2 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-bg-panel)] px-4 sm:px-6 lg:px-8 flex items-center justify-between z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            {/* The active screen's title and status chip land here. Until a
                screen has loaded, show its navigation label instead. */}
            {!hasPageHeader && (
              <span className="font-semibold text-sm tracking-tight text-[var(--color-text-primary)] truncate">
                {navItems.find((item) => item.id === activeTab)?.label ||
                  "Compensation Operations"}
              </span>
            )}
            <div
              ref={setTitleSlot}
              className="flex items-center gap-2.5 min-w-0"
            />
          </div>

          {/* The active screen's action buttons (refresh, import, selectors) */}
          <div
            ref={setActionsSlot}
            className="flex-1 min-w-0 flex flex-wrap items-center justify-end gap-2 px-4"
          />

          {/* Top Right User Profile & Controls */}
          <div className="flex items-center gap-3.5 shrink-0">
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

            {/* Notification Bell Icon & Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsNotificationOpen((prev) => !prev);
                  setIsUserMenuOpen(false);
                }}
                className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-app)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-ring transition-colors relative"
                aria-label="Notifications"
                title={
                  unseenCount > 0
                    ? `${unseenCount} new grading ${unseenCount === 1 ? "alert" : "alerts"}`
                    : alerts.length > 0
                      ? `${alerts.length} active grading ${alerts.length === 1 ? "alert" : "alerts"}`
                      : "No pending alerts"
                }
              >
                <Bell className="w-4 h-4" />
                {unseenCount > 0 && (
                  <span
                    data-testid="notification-badge"
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
                  >
                    {unseenCount}
                  </span>
                )}
              </button>

              {/* Notification Popover Dropdown */}
              {isNotificationOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-panel)] shadow-xl z-50 overflow-hidden text-xs animate-in fade-in duration-150"
                  role="region"
                  aria-label="Grading Notifications"
                >
                  <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
                    <span className="font-bold text-[var(--color-text-primary)]">
                      Grading Window Alerts
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] font-medium">
                      {alerts.length} active
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--color-border)]/60 max-h-72 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <div className="p-6 text-center text-[var(--color-text-muted)]">
                        No pending grading alerts.
                      </div>
                    ) : (
                      alerts.map((alert) => (
                        <div
                          key={alert.quarter_id}
                          className="p-3.5 hover:bg-[var(--color-bg-panel-hover)] transition-colors cursor-pointer"
                          onClick={() => {
                            setIsNotificationOpen(false);
                            if (onNavigate)
                              onNavigate(alert.action_url.replace("/", ""));
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--color-text-primary)]">
                              {alert.financial_year} {alert.quarter}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                alert.is_urgent
                                  ? "bg-rose-500/20 text-rose-600 dark:text-rose-400"
                                  : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {alert.window_status === "Scheduled"
                                ? `Opens ${formatDate(alert.grading_start_date)}`
                                : `${alert.days_remaining} ${alert.days_remaining === 1 ? "day" : "days"} left`}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--color-text-secondary)] mt-1">
                            {alert.message}
                          </p>
                          <div className="mt-2 text-[11px] font-semibold text-[#F26522] hover:underline">
                            {user?.role === "Manager"
                              ? "Open grading sheet →"
                              : "View progress →"}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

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
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <PageHeaderSlotsContext.Provider value={headerSlots}>
            <div className="w-full min-w-0">{children}</div>
          </PageHeaderSlotsContext.Provider>
        </main>
      </div>
    </div>
  );
}
