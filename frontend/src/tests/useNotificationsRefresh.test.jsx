import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useNotifications } from "../features/notifications/hooks/useNotifications.js";
import { notificationsApi } from "../features/notifications/api/notificationsApi.js";

vi.mock("../features/notifications/api/notificationsApi.js", () => ({
  notificationsApi: {
    getAlerts: vi.fn(),
    getPendingManagers: vi.fn(),
    sendReminders: vi.fn(),
  },
}));

vi.mock("../lib/auth/AuthContext.jsx", () => {
  const user = { id: 1, role: "Manager" };
  return { useAuth: () => ({ user }) };
});

describe("useNotifications refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    notificationsApi.getAlerts.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("picks up a newly opened window without a page reload", async () => {
    renderHook(() => useNotifications());
    await act(async () => {});
    expect(notificationsApi.getAlerts).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 1000);
    });
    expect(notificationsApi.getAlerts).toHaveBeenCalledTimes(2);
  });

  it("refreshes when the tab becomes visible again", async () => {
    renderHook(() => useNotifications());
    await act(async () => {});

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(notificationsApi.getAlerts).toHaveBeenCalledTimes(2);
  });
});
