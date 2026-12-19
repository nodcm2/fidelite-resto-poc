import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "@aws-sdk/client-s3"],
  outputFileTracingIncludes: {
    "/*": ["./migrations/**/*"],
  },
};

export default nextConfig;
