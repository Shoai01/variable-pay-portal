import { useState, useEffect, useCallback } from "react";
import { notificationsApi } from "../api/notificationsApi.js";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";

export function useNotifications() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [pendingManagers, setPendingManagers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState(null);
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

  const dispatchReminder = async ({
    quarterId = null,
    managerId = null,
  } = {}) => {
    setIsSending(true);
    setFeedbackMessage(null);
    setError(null);
    try {
      const res = await notificationsApi.sendReminders({
        quarterId,
        managerId,
      });
      setFeedbackMessage(res.message || "Reminder sent successfully.");
      // Refresh pending managers list
      await fetchPendingManagers(quarterId);
      await fetchAlerts();
      return true;
    } catch (err) {
      setError(err.message || "Failed to send reminder.");
      return false;
    } finally {
      setIsSending(false);
    }
  };

  const clearFeedback = () => {
    setFeedbackMessage(null);
    setError(null);
  };

  return {
    alerts,
    pendingManagers,
    isLoading,
    isSending,
    feedbackMessage,
    error,
    fetchAlerts,
    fetchPendingManagers,
    dispatchReminder,
    clearFeedback,
  };
}
