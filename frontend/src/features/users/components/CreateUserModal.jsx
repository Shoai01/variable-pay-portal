import React, { useState } from "react";
import { User, Mail, Shield, Lock, Eye, EyeOff, KeyRound } from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { userApi } from "../api/userApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

function generateSecurePassword() {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  let pass = "";
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export function CreateUserModal({
  isOpen,
  onClose,
  onSuccess,
  onCreated,
}) {
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Manager");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setUsername("");
    setFullName("");
    setEmail("");
    setRole("Manager");
    setPassword("");
    setFormErrors({});
    setServerError("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const validate = () => {
    const errors = {};
    if (!username.trim()) {
      errors.username = "Username is required.";
    } else if (!/^[a-zA-Z0-9_.-]+$/.test(username.trim())) {
      errors.username =
        "Only letters, numbers, hyphens, and underscores are allowed.";
    } else if (username.trim().length < 3) {
      errors.username = "Username must be at least 3 characters.";
    }

    if (!fullName.trim()) {
      errors.fullName = "Full name is required.";
    }

    if (!email.trim()) {
      errors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Please enter a valid email address.";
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
      await userApi.createUser({
        username: username.trim(),
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        password,
      });

      toast.success(`Account ${username.trim()} was created.`, {
        title: "User created",
      });
      handleClose();
      const notify = onSuccess || onCreated;
      if (notify) notify();
    } catch (err) {
      setServerError(err.message || "Failed to create user account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Create User Account"
      description="Add a new authorized portal user and assign their access role."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && (
          <Alert variant="error" title="Creation Failed">
            {serverError}
          </Alert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Username"
            required
            placeholder="e.g. jdoe"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (formErrors.username)
                setFormErrors((p) => ({ ...p, username: "" }));
            }}
            error={formErrors.username}
            leftIcon={User}
            disabled={isSubmitting}
          />

          <Input
            label="Full Name"
            required
            placeholder="e.g. John Doe"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (formErrors.fullName)
                setFormErrors((p) => ({ ...p, fullName: "" }));
            }}
            error={formErrors.fullName}
            disabled={isSubmitting}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="e.g. john@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (formErrors.email) setFormErrors((p) => ({ ...p, email: "" }));
            }}
            error={formErrors.email}
            leftIcon={Mail}
            disabled={isSubmitting}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="user-role"
              className="block text-sm font-medium text-content-primary"
            >
              Role Assignment <span className="text-status-error-fg">*</span>
            </label>
            <div className="relative rounded-md shadow-sm">
              <select
                id="user-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={isSubmitting}
                className="block w-full h-11 rounded-md border border-line-strong bg-surface-panel px-3 text-sm text-content-primary focus-ring"
              >
                <option value="Manager">Manager (Grades Assigned Team)</option>
                <option value="Payroll">
                  Payroll / HR (Employees & Grading)
                </option>
                <option value="Admin">Admin (Full System Access)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <label className="block text-sm font-medium text-content-primary">
              Initial Password
            </label>
            <button
              type="button"
              onClick={() => {
                const generated = generateSecurePassword();
                setPassword(generated);
                setShowPassword(true);
                if (formErrors.password)
                  setFormErrors((p) => ({ ...p, password: "" }));
              }}
              className="text-xs text-brand-fg hover:underline flex items-center gap-1 font-medium"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Generate Secure Password</span>
            </button>
          </div>

          <Input
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (formErrors.password)
                setFormErrors((p) => ({ ...p, password: "" }));
            }}
            error={formErrors.password}
            leftIcon={Lock}
            disabled={isSubmitting}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="p-1 text-content-muted hover:text-content-primary focus:outline-none focus-ring rounded"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            isLoading={isSubmitting}
          >
            Create User
          </Button>
        </div>
      </form>
    </Modal>
  );
}
