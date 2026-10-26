import { useState, useEffect, useCallback } from "react";
import { policyApi } from "../api/policyApi.js";
import { useToast } from "../../../components/ui/Toast.jsx";

export function usePolicy() {
  const [policies, setPolicies] = useState([]);
  const [activePolicy, setActivePolicy] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();

  const fetchPolicies = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await policyApi.listPolicies();
      setPolicies(data.items || []);
      setActivePolicy(data.active_policy || null);
    } catch (err) {
      setError(err?.message || "Failed to load variable pay policies.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const createPolicy = async (policyData) => {
    setIsSaving(true);
    try {
      const created = await policyApi.createPolicy(policyData);
      toast.success(
        `Draft policy ${created.version} created successfully.`,
        { title: "Policy Drafted" },
      );
      await fetchPolicies();
      return created;
    } catch (err) {
      toast.error(err?.message || "Failed to create policy.", {
        title: "Creation Error",
      });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const updatePolicy = async (id, policyData) => {
    setIsSaving(true);
    try {
      const updated = await policyApi.updatePolicy(id, policyData);
      toast.success(
        `Policy ${updated.version} updated successfully.`,
        { title: "Policy Updated" },
      );
      await fetchPolicies();
      return updated;
    } catch (err) {
      toast.error(err?.message || "Failed to update policy.", {
        title: "Update Error",
      });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const activatePolicy = async (id) => {
    setIsSaving(true);
    try {
      const activated = await policyApi.activatePolicy(id);
      toast.success(
        `Policy ${activated.version} is now Active and governing payouts.`,
        { title: "Policy Activated" },
      );
      await fetchPolicies();
      return activated;
    } catch (err) {
      toast.error(err?.message || "Failed to activate policy.", {
        title: "Activation Error",
      });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  return {
    policies,
    activePolicy,
    isLoading,
    isSaving,
    error,
    createPolicy,
    updatePolicy,
    activatePolicy,
    refetch: fetchPolicies,
  };
}
