import { useState, useEffect, useCallback, useRef } from "react";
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
  const reminderRequests = useRef(new Map());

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
      if (user?.role !== "Payroll") return;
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
    if (user?.role === "Payroll") {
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
    const scope = JSON.stringify([user?.id, quarterId, managerId]);
    setIsSending(true);
    setSendingTarget(managerId ?? "all");
    try {
      const requestId =
        reminderRequests.current.get(scope) ?? crypto.randomUUID();
      reminderRequests.current.set(scope, requestId);
      const res = await notificationsApi.sendReminders({
        quarterId,
        managerId,
        requestId,
      });
      reminderRequests.current.delete(scope);
      if (res.emails_failed > 0) {
        toast.warning(res.message, { title: "Email delivery incomplete" });
      } else if (res.reminders_sent === 0) {
        toast.info("There are no pending managers to remind.");
      } else {
        toast.success(res.message, { title: "Reminders recorded" });
      }
      setRecentlyRemindedIds(
        (prev) => new Set([...prev, ...res.recipient_ids]),
      );
      // Refresh pending managers list
      await fetchPendingManagers(quarterId);
      await fetchAlerts();
      return true;
    } catch (err) {
      toast.error(err.message || "Failed to send reminder.", {
        title: "Reminder request failed",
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
