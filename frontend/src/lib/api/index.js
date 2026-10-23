/**
 * Centralized API Registry
 * Provides a scalable, single point of access for all REST API clients.
 */

export {
  apiFetch,
  apiDownload,
  triggerBlobDownload,
  ApiError,
  setCsrfToken,
  getCsrfToken,
  authApi,
} from "./client.js";
export { employeeApi } from "../../features/employees/api/employeeApi.js";
export { gradingApi } from "../../features/grading/api/gradingApi.js";
export { dashboardApi } from "../../features/dashboard/api/dashboardApi.js";
export { salaryHistoryApi } from "../../features/salary-history/api/salaryHistoryApi.js";
export { companyPerformanceApi } from "../../features/company-performance/api/companyPerformanceApi.js";
export { notificationsApi } from "../../features/notifications/api/notificationsApi.js";
export { userApi } from "../../features/users/api/userApi.js";
