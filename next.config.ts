import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security/headers";

// Aplicația de iPhone: fișiere statice în `out/`, doar din paginile `*.mobile.tsx`. Antetele le pune serverul, iar aici nu e server.
const mobile = process.env.NEXT_PUBLIC_MOBILE === "1";

const nextConfig: NextConfig = {
  ...(mobile ? { output: "export" as const, pageExtensions: ["mobile.tsx"] } : {}),
  poweredByHeader: false,
  headers: mobile ? undefined : async () => {
    const headers = securityHeaders({ dev: process.env.NODE_ENV !== "production", supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL });
    return [{ source: "/:path*", headers }];
  },
  // Dev: permite telefonul din aceeași rețea Wi-Fi (http://<ip-laptop>:3000).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
