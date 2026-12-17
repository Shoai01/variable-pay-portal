import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("portal API base path", () => {
  let fetchMock;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "");
    fetchMock = vi.fn().mockResolvedValue(
      new Response("{}", {
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses the portal path for session requests and downloads", async () => {
    const { authApi, apiDownload } = await import("../lib/api/client.js");

    await authApi.getSession();
    fetchMock.mockResolvedValueOnce(new Response("file contents"));
    await apiDownload("/api/v1/users/import-managers/template");

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/variable-pay/api/v1/auth/session",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/variable-pay/api/v1/users/import-managers/template",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("uses the portal path and CSRF token for employee uploads", async () => {
    const { setCsrfToken } = await import("../lib/api/client.js");
    const { employeeApi } =
      await import("../features/employees/api/employeeApi.js");
    setCsrfToken("test-csrf");
    const file = new File(["example"], "employees.csv");

    await employeeApi.previewImport(file);

    const [[url, options]] = fetchMock.mock.calls;
    expect(url).toBe("/variable-pay/api/v1/imports/preview");
    expect(options.method).toBe("POST");
    expect(options.credentials).toBe("include");
    expect(options.headers.get("X-CSRF-Token")).toBe("test-csrf");
    expect(options.headers.has("Content-Type")).toBe(false);
    expect(options.body.get("file")).toEqual(file);
  });

  it("honors an explicit API base URL", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
    const { authApi } = await import("../lib/api/client.js");

    await authApi.getSession();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/v1/auth/session",
      expect.any(Object),
    );
  });
});
