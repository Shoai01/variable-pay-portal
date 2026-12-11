import React, { useState, useEffect } from "react";
import { User, Calendar, UserCheck, IdCard } from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { employeeApi } from "../api/employeeApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

export function CreateEmployeeModal({ isOpen, onClose, onSuccess }) {
  const toast = useToast();
  const [eid, setEid] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [managerId, setManagerId] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [managers, setManagers] = useState([]);
  const [isLoadingManagers, setIsLoadingManagers] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadManagers();
    }
  }, [isOpen]);

  const loadManagers = async () => {
    setIsLoadingManagers(true);
    try {
      const data = await employeeApi.getActiveManagers();
      setManagers(Array.isArray(data) ? data : []);
    } catch {
      // Inability to load managers list is non-fatal; manager assignment can be left empty
      setManagers([]);
    } finally {
      setIsLoadingManagers(false);
    }
  };

  const resetForm = () => {
    setEid("");
    setEmployeeName("");
    setJoiningDate("");
    setManagerId("");
    setIsActive(true);
    setFormErrors({});
    setServerError("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const validate = () => {
    const errors = {};
    const trimmedEid = eid.trim();
    const trimmedName = employeeName.trim();

    if (!trimmedEid) {
      errors.eid = "Employee ID (EID) is required.";
    } else if (trimmedEid.length > 50) {
      errors.eid = "EID cannot exceed 50 characters.";
    }

    if (!trimmedName) {
      errors.employeeName = "Employee name is required.";
    } else if (trimmedName.length > 100) {
      errors.employeeName = "Employee name cannot exceed 100 characters.";
    }

    if (!joiningDate) {
      errors.joiningDate = "Joining date is required.";
    } else if (isNaN(new Date(joiningDate).getTime())) {
      errors.joiningDate = "Please enter a valid date.";
    }

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError("");

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setIsSubmitting(true);

    try {
      const payload = {
        eid: eid.trim().toUpperCase(),
        employee_name: employeeName.trim(),
        joining_date: joiningDate,
        manager_id: managerId ? Number(managerId) : null,
        is_active: isActive,
      };

      await employeeApi.createEmployee(payload);

      toast.success(
        `Employee ${payload.eid} (${payload.employee_name}) enrolled successfully.`,
        { title: "Employee Enrolled" },
      );

      handleClose();
      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      setServerError(
        err?.message || "Failed to enroll employee. Please verify details.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Enroll Single Employee"
      description="Add an individual employee directly to the Variable Pay Portal directory."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <Alert variant="error" title="Enrollment Failed">
            {serverError}
          </Alert>
        )}

        {/* EID */}
        <div>
          <label
            htmlFor="enroll-eid"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
          >
            Employee ID (EID) <span className="text-red-500">*</span>
          </label>
          <Input
            id="enroll-eid"
            icon={IdCard}
            placeholder="e.g. AE-1026"
            value={eid}
            onChange={(e) => {
              setEid(e.target.value);
              if (formErrors.eid) {
                setFormErrors((prev) => ({ ...prev, eid: "" }));
              }
            }}
            aria-invalid={!!formErrors.eid}
            aria-describedby={formErrors.eid ? "enroll-eid-err" : undefined}
          />
          {formErrors.eid && (
            <p id="enroll-eid-err" className="text-xs text-red-600 mt-1">
              {formErrors.eid}
            </p>
          )}
        </div>

        {/* Employee Name */}
        <div>
          <label
            htmlFor="enroll-name"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
          >
            Full Name <span className="text-red-500">*</span>
          </label>
          <Input
            id="enroll-name"
            icon={User}
            placeholder="e.g. Rahul Deshmukh"
            value={employeeName}
            onChange={(e) => {
              setEmployeeName(e.target.value);
              if (formErrors.employeeName) {
                setFormErrors((prev) => ({ ...prev, employeeName: "" }));
              }
            }}
            aria-invalid={!!formErrors.employeeName}
            aria-describedby={
              formErrors.employeeName ? "enroll-name-err" : undefined
            }
          />
          {formErrors.employeeName && (
            <p id="enroll-name-err" className="text-xs text-red-600 mt-1">
              {formErrors.employeeName}
            </p>
          )}
        </div>

        {/* Joining Date */}
        <div>
          <label
            htmlFor="enroll-joining-date"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
          >
            Joining Date <span className="text-red-500">*</span>
          </label>
          <Input
            id="enroll-joining-date"
            type="date"
            icon={Calendar}
            value={joiningDate}
            onChange={(e) => {
              setJoiningDate(e.target.value);
              if (formErrors.joiningDate) {
                setFormErrors((prev) => ({ ...prev, joiningDate: "" }));
              }
            }}
            aria-invalid={!!formErrors.joiningDate}
            aria-describedby={
              formErrors.joiningDate ? "enroll-joining-err" : undefined
            }
          />
          {formErrors.joiningDate && (
            <p id="enroll-joining-err" className="text-xs text-red-600 mt-1">
              {formErrors.joiningDate}
            </p>
          )}
        </div>

        {/* Reporting Manager Dropdown */}
        <div>
          <label
            htmlFor="enroll-manager"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1"
          >
            Reporting Manager (Optional)
          </label>
          <select
            id="enroll-manager"
            value={managerId}
            onChange={(e) => setManagerId(e.target.value)}
            disabled={isLoadingManagers}
            className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-panel)] text-sm text-[var(--color-text-primary)] focus-ring"
          >
            <option value="">None (Unassigned / Pending Alignment)</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.email ? `(${m.email})` : ""}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-[var(--color-text-muted)] mt-1">
            Managers evaluate employee performance grades for quarterly payout
            cycles.
          </p>
        </div>

        {/* Active Status Checkbox */}
        <div className="pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              id="enroll-is-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
            />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Active Employee
            </span>
          </label>
          <p className="text-[11px] text-[var(--color-text-muted)] ml-6">
            Inactive employees are excluded from active quarterly grading
            cycles.
          </p>
        </div>

        {/* Modal Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--color-border)]">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            isLoading={isSubmitting}
            icon={UserCheck}
          >
            Enroll Employee
          </Button>
        </div>
      </form>
    </Modal>
  );
}
