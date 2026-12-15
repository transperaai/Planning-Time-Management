import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page here is personal and request-time (it reads the session), so we
  // skip Cache Components for now. See docs/adr/0001-app-foundations.md.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // The embedded database migrates itself at runtime, so ship the SQL with every function.
  outputFileTracingIncludes: { "/**": ["./drizzle/**"] },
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
