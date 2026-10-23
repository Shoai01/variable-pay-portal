import { useState } from "react";
import { userApi } from "../api/userApi.js";
import { usePaginatedQuery } from "../../../lib/hooks/usePaginatedQuery.js";

const EMPTY_SUMMARY = {
  total: 0,
  admins: 0,
  payroll: 0,
  managers: 0,
  active: 0,
  inactive: 0,
};

/**
 * Custom hook encapsulating user administration data fetching and state.
 */
export function useUsers(initialPageSize = 20) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const isActive =
    statusFilter === "active"
      ? true
      : statusFilter === "inactive"
        ? false
        : null;

  const query = usePaginatedQuery({
    fetchPage: ({ search: term, page, pageSize, role, isActive: active }) =>
      userApi.getUsers({
        search: term,
        role: role || null,
        isActive: active,
        page,
        pageSize,
      }),
    search,
    filters: { role: roleFilter, isActive },
    initialPageSize,
    errorMessage: "Failed to load users.",
  });

  return {
    users: query.items,
    summary: query.data?.summary || EMPTY_SUMMARY,
    isLoading: query.isLoading,
    errorMsg: query.errorMsg,
    search,
    roleFilter,
    statusFilter,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: query.totalPages,
    totalCount: query.total,
    isCreateOpen,
    setIsCreateOpen,
    editingUser,
    setEditingUser,
    setPage: query.setPage,
    setPageSize: query.setPageSize,
    handleSearchChange: setSearch,
    handleRoleFilterChange: setRoleFilter,
    handleStatusFilterChange: setStatusFilter,
    refetch: query.refetch,
  };
}
