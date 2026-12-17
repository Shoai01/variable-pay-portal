import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const portalPath = "/variable-pay";

function installPortalRedirects(server) {
  server.middlewares.use((request, response, next) => {
    const url = request.url || "";
    const [pathname] = url.split("?", 1);
    if (pathname !== portalPath && pathname !== "/reset-password") {
      return next();
    }

    const destination =
      pathname === portalPath ? `${portalPath}/` : `${portalPath}${pathname}`;
    response.writeHead(302, {
      Location: destination + url.slice(pathname.length),
    });
    response.end();
  });
}

export default defineConfig({
  base: `${portalPath}/`,
  plugins: [
    react(),
    {
      name: "portal-redirects",
      configureServer: installPortalRedirects,
      configurePreviewServer: installPortalRedirects,
    },
  ],
  server: {
    port: 5173,
    proxy: {
      [`${portalPath}/api/`]: {
        target: "http://localhost:8000",
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.slice(portalPath.length),
      },
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/tests/setup.js",
  },
});
