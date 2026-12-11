import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { notificationsApi } from "../features/notifications/api/notificationsApi.js";
import { useNotifications } from "../features/notifications/hooks/useNotifications.js";

const toast = vi.hoisted(() => ({
  error: vi.fn(),
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("../components/ui/Toast.jsx", () => ({ useToast: () => toast }));
vi.mock("../lib/auth/AuthContext.jsx", () => {
  const user = { id: 1, role: "Payroll" };
  return { useAuth: () => ({ user }) };
});
vi.mock("../features/notifications/api/notificationsApi.js", () => ({
  notificationsApi: {
    getAlerts: vi.fn().mockResolvedValue([]),
    getPendingManagers: vi.fn().mockResolvedValue([]),
    sendReminders: vi.fn(),
  },
}));

it("retries the same request and reports unconfirmed email delivery", async () => {
  notificationsApi.sendReminders
    .mockRejectedValueOnce(new TypeError("Network unavailable"))
    .mockResolvedValue({
      reminders_sent: 1,
      recipient_ids: [4],
      email_enabled: true,
      emails_accepted: 0,
      emails_failed: 1,
      message: "The email relay accepted 0 of 1 emails.",
    });

  const { result } = renderHook(() => useNotifications());
  await act(async () => {});
  const target = { quarterId: 2, managerId: 4 };
  await act(async () => {
    expect(await result.current.dispatchReminder(target)).toBe(false);
  });
  await act(async () => {
    expect(await result.current.dispatchReminder(target)).toBe(true);
  });

  const [first, retry] = notificationsApi.sendReminders.mock.calls;
  expect(first[0].requestId).toEqual(expect.any(String));
  expect(retry[0]).toEqual(first[0]);
  expect(toast.error).toHaveBeenCalledWith("Network unavailable", {
    title: "Reminder request failed",
  });
  expect(toast.warning).toHaveBeenCalledWith(
    "The email relay accepted 0 of 1 emails.",
    { title: "Email delivery incomplete" },
  );
  expect(toast.success).not.toHaveBeenCalled();
  expect(result.current.recentlyRemindedIds).toEqual(new Set([4]));
});
