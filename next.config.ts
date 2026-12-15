import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 本机 .next/trace 偶发被安全软件锁死，改用独立构建目录；
  // 但 Vercel 只认默认的 .next 产物，云端必须用默认值。
  ...(process.env.VERCEL ? {} : { distDir: ".build" }),
  typedRoutes: false,
  devIndicators: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
      // 云端走反向代理，Origin 是公网域名，需显式放行，否则 Server Action 会 403
      allowedOrigins: ["cunjin-04135.app.workbuddy.host", "*.app.workbuddy.host"],
    },
  },
};

export default nextConfig;
