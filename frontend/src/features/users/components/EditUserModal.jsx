import React, { useState, useEffect } from "react";
import { User, Mail, Shield, KeyRound, AlertTriangle } from "lucide-react";
import { Modal } from "../../../components/ui/Modal.jsx";
import { Input } from "../../../components/ui/Input.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { userApi } from "../api/userApi.js";

export function EditUserModal({ isOpen, onClose, user, onSuccess }) {
  const [activeTab, setActiveTab] = useState("profile"); // 'profile' | 'password'
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Manager");
  const [isActive, setIsActive] = useState(true);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      setRole(user.role || "Manager");
      setIsActive(user.is_active ?? true);
      setNewPassword("");
      setConfirmPassword("");
      setErrorMsg("");
      setSuccessMsg("");
      setActiveTab("profile");
    }
  }, [user]);

  if (!user) return null;

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!fullName.trim()) {
      setErrorMsg("Full name is required.");
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      await userApi.updateUser(user.id, {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        is_active: isActive,
      });

      setSuccessMsg("User profile updated successfully.");
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMsg(err.message || "Failed to update user profile.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      await userApi.resetPassword(user.id, newPassword);
      setSuccessMsg(
        "Password reset successfully. User sessions have been revoked.",
      );
      setNewPassword("");
      setConfirmPassword("");
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMsg(err.message || "Failed to reset password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Manage User: ${user.username}`}
      description="Update user account profile, permissions, or reset login credentials."
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200">
          <button
            type="button"
            onClick={() => {
              setActiveTab("profile");
              setErrorMsg("");
              setSuccessMsg("");
            }}
            className={`pb-2.5 px-4 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "profile"
                ? "border-[var(--color-brand-orange)] text-[var(--color-brand-orange)]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Profile & Permissions
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("password");
              setErrorMsg("");
              setSuccessMsg("");
            }}
            className={`pb-2.5 px-4 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "password"
                ? "border-[var(--color-brand-orange)] text-[var(--color-brand-orange)]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Reset Password
          </button>
        </div>

        {errorMsg && (
          <Alert variant="error" title="Action Failed">
            {errorMsg}
          </Alert>
        )}

        {successMsg && (
          <Alert variant="success" title="Success">
            {successMsg}
          </Alert>
        )}

        {/* TAB 1: Profile & Permissions */}
        {activeTab === "profile" && (
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <Input
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={isSubmitting}
            />

            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={Mail}
              disabled={isSubmitting}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="edit-role"
                className="block text-sm font-medium text-slate-800"
              >
                Role
              </label>
              <select
                id="edit-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={isSubmitting}
                className="block w-full h-11 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-ring"
              >
                <option value="Manager">Manager (Quarterly Grading)</option>
                <option value="Payroll">
                  Payroll / HR (Master & Calculations)
                </option>
                <option value="Admin">Admin (Full System Access)</option>
              </select>
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  disabled={isSubmitting}
                  className="w-4 h-4 rounded text-[var(--color-brand-orange)] border-slate-300 focus:ring-[var(--color-brand-orange)]"
                />
                <div>
                  <span className="text-sm font-medium text-slate-900">
                    Account Active
                  </span>
                  <p className="text-xs text-slate-500">
                    Deactivating revokes all active sessions immediately and
                    prevents future logins.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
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
                Save Changes
              </Button>
            </div>
          </form>
        )}

        {/* TAB 2: Reset Password */}
        {activeTab === "password" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="p-3 bg-amber-50 rounded-md border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Resetting the password will immediately revoke all current
                sessions for this user.
              </span>
            </div>

            <Input
              label="New Password"
              type="password"
              placeholder="Enter new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={isSubmitting}
            />

            <Input
              label="Confirm New Password"
              type="password"
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isSubmitting}
            />

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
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
                Set Password
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
