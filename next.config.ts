import type { NextConfig } from "next";

// cacheComponents bleibt bewusst aus: Fast jede Seite zeigt Daten des
// eingeloggten Mitglieds und wird daher pro Anfrage frisch erzeugt.
// Das hält den Code einfach (siehe docs/decisions.md).
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // Service Worker nie aus dem Cache, damit Updates sofort ankommen
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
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
