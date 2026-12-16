import React from "react";
import { CalendarCheck2, ShieldCheck, Calculator } from "lucide-react";
import { BrandLogo } from "../ui/BrandLogo.jsx";

const HIGHLIGHTS = [
  {
    icon: CalendarCheck2,
    title: "Quarterly grading windows",
    text: "Open, track and close every grading cycle from one place.",
  },
  {
    icon: ShieldCheck,
    title: "Audited by design",
    text: "Every grade and payout change is logged and attributable.",
  },
  {
    icon: Calculator,
    title: "Transparent payouts",
    text: "Policy-driven calculations managers and payroll can trust.",
  },
];

/**
 * Split-screen frame for sign-in style pages: a brand panel on large screens
 * and the form on the right. The brand panel is always dark so the logo and
 * copy stay legible in both themes.
 */
export function AuthShell({ footer, children }) {
  return (
    <div className="min-h-screen bg-surface-app lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0a1628] px-12 py-12 text-white">
        <div
          className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-brand/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#38bdf8]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative">
          <BrandLogo variant="full" className="h-8 w-auto" />
        </div>

        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-4xl font-bold leading-tight tracking-tight">
              Reward performance.
              <br />
              <span className="text-brand">Pay it fairly.</span>
            </p>
            <p className="text-base text-slate-300 leading-relaxed">
              One workspace for grading, approvals and variable compensation.
            </p>
          </div>

          <ul className="space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                  <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-sm text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          &copy; {new Date().getFullYear()} AutomationEdge
        </p>
      </aside>

      {/* Form panel */}
      <div className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:min-h-0">
        <header className="mx-auto flex w-full max-w-md items-center">
          <BrandLogo variant="full" className="h-6 w-auto lg:invisible" />
        </header>

        <main className="mx-auto my-auto w-full max-w-md py-8 animate-slide-up">
          {children}
        </main>

        <footer className="mx-auto w-full max-w-md border-t border-line pt-4 text-center">
          {footer}
        </footer>
      </div>
    </div>
  );
}
