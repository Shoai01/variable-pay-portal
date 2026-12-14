import { useCallback, useMemo, useState } from "react";

const STORAGE_PREFIX = "vp_seen_grading_alerts";

/**
 * Identity of an alert for "have I seen this?" purposes. The countdown and the
 * pending count change every day, so they are left out; a window that is
 * re-dated, switches from scheduled to active, or turns urgent is new again.
 */
export function alertSeenKey(alert) {
  return [
    alert.quarter_id,
    alert.window_status ?? "",
    alert.grading_start_date ?? "",
    alert.grading_end_date ?? "",
    alert.is_urgent ? "urgent" : "",
  ].join("|");
}

function read(storageKey) {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

function write(storageKey, keys) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(keys));
  } catch {
    // Persistence is a convenience only.
  }
}

/**
 * Tracks which grading alerts the signed-in user has already looked at, so the
 * bell badge counts only new ones. Remembered per user in localStorage.
 */
export function useSeenAlerts(alerts, userId) {
  const storageKey = `${STORAGE_PREFIX}:${userId ?? "anon"}`;
  const [seen, setSeen] = useState(() => new Set(read(storageKey)));

  // A string, not the array, so a fresh-but-identical alerts list is ignored.
  const currentKeys = (alerts || []).map(alertSeenKey).join("\n");

  const unseenCount = useMemo(
    () =>
      currentKeys
        ? currentKeys.split("\n").filter((key) => !seen.has(key)).length
        : 0,
    [currentKeys, seen],
  );

  const markAllSeen = useCallback(() => {
    const keys = currentKeys ? currentKeys.split("\n") : [];
    setSeen((prev) => {
      if (keys.every((key) => prev.has(key))) return prev;
      // Keep only keys that still exist, so the stored list cannot grow forever.
      const next = new Set(keys);
      write(storageKey, [...next]);
      return next;
    });
  }, [currentKeys, storageKey]);

  return { unseenCount, markAllSeen };
}
