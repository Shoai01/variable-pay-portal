import React, { useState } from "react";
import { User, Lock, Eye, EyeOff } from "lucide-react";
import { Input } from "../../../components/ui/Input.jsx";
import { Button } from "../../../components/ui/Button.jsx";
import { Alert } from "../../../components/ui/Alert.jsx";
import { useAuth } from "../../../lib/auth/AuthContext.jsx";

export function LoginForm({ onSuccess }) {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState("");

  const validate = () => {
    const errors = {};
    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      errors.username = "Username is required.";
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
      const response = await login(username.trim(), password);
      if (onSuccess) {
        onSuccess(response);
      }
    } catch (err) {
      setServerError(
        err.message ||
          "Invalid credentials. Please verify your username and password.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {serverError && (
        <Alert variant="error" title="Authentication failed">
          {serverError}
        </Alert>
      )}

      <Input
        label="Username"
        name="username"
        autoComplete="username"
        autoFocus
        required
        placeholder="Enter your username"
        value={username}
        onChange={(e) => {
          setUsername(e.target.value);
          if (formErrors.username) {
            setFormErrors((prev) => ({ ...prev, username: "" }));
          }
        }}
        error={formErrors.username}
        leftIcon={User}
        disabled={isSubmitting}
      />

      <Input
        label="Password"
        name="password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Enter your password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (formErrors.password) {
            setFormErrors((prev) => ({ ...prev, password: "" }));
          }
        }}
        error={formErrors.password}
        leftIcon={Lock}
        disabled={isSubmitting}
        rightElement={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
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

      <div className="pt-2">
        <Button
          type="submit"
          variant="primary"
          size="md"
          className="w-full"
          isLoading={isSubmitting}
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </div>
    </form>
  );
}
