import React from "react";
import { ArrowLeft, Shield } from "lucide-react";
import { Button } from "../components/ui/Button.jsx";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../components/ui/Card.jsx";
import { BrandLogo } from "../components/ui/BrandLogo.jsx";

export function PrivacyPolicyPage({ onBack }) {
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
              <Shield className="w-6 h-6 text-brand-fg" />
              <CardTitle>Privacy Policy</CardTitle>
            </div>
            <p className="text-xs text-content-muted">
              Effective Date: October 2026
            </p>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-content-secondary leading-relaxed">
            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                1. Scope and Purpose
              </h3>
              <p>
                The Variable Pay Portal is an internal enterprise application
                used exclusively to administer performance grading, eligibility
                evaluation, and variable compensation calculations for
                authorized employees.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                2. Data We Collect
              </h3>
              <p>
                To calculate variable compensation accurately, the portal
                processes employee identification numbers, department
                assignments, performance evaluation grades, salary history
                records, and system authentication logs.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                3. Access Control and Security
              </h3>
              <p>
                Access is restricted strictly on a need-to-know basis via
                role-based access controls. All user actions, data imports, and
                calculation runs are recorded in tamper-evident audit logs.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold text-content-primary">
                4. Retention and Contact
              </h3>
              <p>
                Compensation records are retained in compliance with statutory
                financial retention regulations. For questions concerning your
                compensation data, contact your HR business partner or internal
                compliance office.
              </p>
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
