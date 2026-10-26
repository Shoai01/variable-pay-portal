import { useState, useEffect, useCallback } from "react";
import { notificationsApi } from "../api/notificationsApi.js";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";
import { useToast } from "../../../components/ui/Toast.jsx";

const ALERT_REFRESH_MS = 60 * 1000;

export function useNotifications() {
  const { user } = useAuth();
  const toast = useToast();
  const [alerts, setAlerts] = useState([]);
  const [pendingManagers, setPendingManagers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendingTarget, setSendingTarget] = useState(null);
  const [recentlyRemindedIds, setRecentlyRemindedIds] = useState(new Set());
  const [error, setError] = useState(null);

  const fetchAlerts = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationsApi.getAlerts();
      setAlerts(data || []);
    } catch (err) {
      // Graceful error handling for notifications
      console.warn("Could not fetch grading alerts:", err.message);
    }
  }, [user]);

  const fetchPendingManagers = useCallback(
    async (quarterId = null) => {
      if (!user || user.role === "Manager") return;
      setIsLoading(true);
      try {
        const data = await notificationsApi.getPendingManagers({ quarterId });
        setPendingManagers(data || []);
      } catch (err) {
        setError(err.message || "Failed to load pending managers.");
      } finally {
        setIsLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    fetchAlerts();
    if (user?.role && user.role !== "Manager") {
      fetchPendingManagers();
    }
  }, [fetchAlerts, fetchPendingManagers, user]);

  // Payroll can open a window at any time, so keep alerts fresh without a reload:
  // poll once a minute and refresh as soon as the tab becomes visible again.
  useEffect(() => {
    if (!user) return undefined;
    const interval = setInterval(fetchAlerts, ALERT_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchAlerts();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchAlerts, user]);

  const dispatchReminder = async ({
    quarterId = null,
    managerId = null,
  } = {}) => {
    setIsSending(true);
    setSendingTarget(managerId ?? "all");
    try {
      const res = await notificationsApi.sendReminders({
        quarterId,
        managerId,
      });
      toast.success(res.message || "Reminder sent successfully.", {
        title: "Reminder sent",
      });
      setRecentlyRemindedIds((prev) => {
        const next = new Set(prev);
        if (managerId != null) {
          next.add(managerId);
        } else {
          pendingManagers.forEach((pm) => next.add(pm.manager_id));
        }
        return next;
      });
      // Refresh pending managers list
      await fetchPendingManagers(quarterId);
      await fetchAlerts();
      return true;
    } catch (err) {
      toast.error(err.message || "Failed to send reminder.", {
        title: "Reminder not sent",
      });
      return false;
    } finally {
      setIsSending(false);
      setSendingTarget(null);
    }
  };

  return {
    alerts,
    pendingManagers,
    isLoading,
    isSending,
    sendingTarget,
    recentlyRemindedIds,
    error,
    fetchAlerts,
    fetchPendingManagers,
    dispatchReminder,
  };
}
