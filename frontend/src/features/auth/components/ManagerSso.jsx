import React, { useEffect, useState } from "react";
import { Button } from "../../../components/ui/Button.jsx";
import { apiFetch } from "../../../lib/api/client.js";

export function ManagerSso() {
  const [providers, setProviders] = useState({});
  const [invitation, setInvitation] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(
    new URLSearchParams(window.location.search).get("sso") === "failed",
  );
  useEffect(() => {
    let active = true;
    apiFetch("/api/v1/auth/sso/providers")
      .then((result) => {
        if (active) setProviders(result || {});
      })
      .catch(() => {
        if (active) setProviders(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signIn(provider) {
    setBusy(true);
    setFailed(false);
    try {
      const result = await apiFetch(`/api/v1/auth/sso/${provider}/start`, {
        method: "POST",
        body: JSON.stringify({ invitation: invitation.trim() || null }),
      });
      window.location.assign(result.authorization_url);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 border-t border-slate-200 pt-4">
      {failed && (
        <p role="alert">
          Manager sign-in could not be completed. Contact your portal
          administrator.
        </p>
      )}
      {providers === null && (
        <p role="status">Work account sign-in is unavailable.</p>
      )}
      {(providers?.google || providers?.microsoft) && (
        <details>
          <summary className="cursor-pointer text-sm">
            Link a work account for the first time
          </summary>
          <label className="block text-sm my-2">
            Invitation code
            <input
              type="password"
              autoComplete="off"
              maxLength={128}
              value={invitation}
              onChange={(event) => setInvitation(event.target.value)}
              className="block w-full rounded border border-slate-300 px-3 py-2"
            />
          </label>
        </details>
      )}
      {["Google", "Microsoft"].map((label) => (
        <Button
          key={label}
          variant="outline"
          className="w-full"
          disabled={busy || providers?.[label.toLowerCase()] !== true}
          onClick={() => signIn(label.toLowerCase())}
        >
          Continue with {label}
        </Button>
      ))}
    </div>
  );
}
