import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ToastProvider, useToast } from "../components/ui/Toast.jsx";

function Trigger({ onReady }) {
  const toast = useToast();
  onReady(toast);
  return null;
}

function setup() {
  let api;
  render(
    <ToastProvider>
      <Trigger onReady={(t) => (api = t)} />
    </ToastProvider>,
  );
  return () => api;
}

describe("Toast notifications", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a success toast with a title and message, then dismisses it by itself", () => {
    const toasts = setup();
    act(() =>
      toasts().success("Grades submitted for FY27 Q3.", { title: "Saved" }),
    );

    const toast = screen.getByRole("status");
    expect(toast).toHaveTextContent("Saved");
    expect(toast).toHaveTextContent("Grades submitted for FY27 Q3.");

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("announces errors as alerts and keeps them longer than successes", () => {
    const toasts = setup();
    act(() => toasts().error("The window is closed."));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The window is closed.",
    );
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("can be closed with the dismiss button", () => {
    const toasts = setup();
    act(() => toasts().info("Heads up."));

    fireEvent.click(
      screen.getByRole("button", { name: /dismiss notification/i }),
    );

    expect(screen.queryByText("Heads up.")).not.toBeInTheDocument();
  });

  it("stays while the pointer is over it", () => {
    const toasts = setup();
    act(() => toasts().success("Saved."));
    const toast = screen.getByRole("status");

    fireEvent.mouseEnter(toast);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(screen.getByText("Saved.")).toBeInTheDocument();

    fireEvent.mouseLeave(toast);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText("Saved.")).not.toBeInTheDocument();
  });

  it("shows an identical message only once and caps the stack at four", () => {
    const toasts = setup();
    act(() => {
      toasts().success("Same.");
      toasts().success("Same.");
    });
    expect(screen.getAllByText("Same.")).toHaveLength(1);

    act(() => {
      for (let i = 1; i <= 6; i += 1) toasts().info(`Message ${i}`);
    });
    expect(screen.getAllByRole("status")).toHaveLength(4);
    expect(screen.queryByText("Message 1")).not.toBeInTheDocument();
    expect(screen.getByText("Message 6")).toBeInTheDocument();
  });

  it("does nothing, and does not crash, outside a provider", () => {
    let api;
    render(<Trigger onReady={(t) => (api = t)} />);
    expect(() => api.success("ignored")).not.toThrow();
  });
});
