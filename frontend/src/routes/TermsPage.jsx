import React from "react";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "../components/ui/Button.jsx";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../components/ui/Card.jsx";
import { BrandLogo } from "../components/ui/BrandLogo.jsx";

export function TermsPage({ onBack }) {
  return (
    <div className="min-h-screen bg-surface-app py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            icon={ArrowLeft}
            iconPosition="left"
          >
            Back to Login
          </Button>
          <BrandLogo
            variant="full"
            className="h-6 w-auto"
            alt="AutomationEdge"
          />
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5 text-content-primary">
              <FileText className="w-6 h-6 text-brand-fg" />
              <CardTitle>Terms and Conditions</CardTitle>
            </div>
            <p className="text-xs text-content-muted">
              Effective Date: October 2026
            </p>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-content-secondary leading-relaxed">
            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                1. Acceptable Use
              </h3>
              <p>
                This system is reserved exclusively for authorized business
                operations. Any unauthorized attempt to access, extract, or
                tamper with compensation or employee data is strictly prohibited
                and subject to disciplinary and legal action.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                2. Confidentiality
              </h3>
              <p>
                All salary bands, payout formulas, grading evaluations, and
                individual compensation figures accessible within this portal
                are confidential corporate assets. Users must protect login
                credentials and never share account sessions.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                3. Audit and Monitoring
              </h3>
              <p>
                All sessions, administrative approvals, Excel imports, and
                calculation triggers are continuously monitored and audited to
                maintain institutional integrity.
              </p>
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
