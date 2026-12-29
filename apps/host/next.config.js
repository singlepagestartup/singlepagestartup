import { fileURLToPath } from "node:url";
import bundleAnalyzer from "@next/bundle-analyzer";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_SERVER,
} from "next/constants.js";

const API_SERVICE_URL = process.env.API_SERVICE_URL || "http://localhost:4000";
const HOST_SERVICE_URL =
  process.env.HOST_SERVICE_URL || "http://localhost:3000";
const NEXT_PUBLIC_API_SERVICE_URL =
  process.env.NEXT_PUBLIC_API_SERVICE_URL || "http://localhost:4000";
const NEXT_PUBLIC_HOST_SERVICE_URL =
  process.env.NEXT_PUBLIC_HOST_SERVICE_URL || "http://localhost:3000";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.BUNDLE_ANALYZER === "true",
});

export default function makeConfig(phase) {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) {
    const secret = process.env.HOST_SERVICE_REVALIDATION_SECRET;
    if (!secret || /\s|^X{64}$/.test(secret)) {
      throw new Error(
        "Set HOST_SERVICE_REVALIDATION_SECRET to the same nonempty value without whitespace on API and Host.",
      );
    }
  }
  const stripProtocol = (url) =>
    url.replace("https://", "").replace("http://", "");

  const apiServiceHost = stripProtocol(API_SERVICE_URL);
  const hostServiceHost = stripProtocol(HOST_SERVICE_URL);
  const nextPublicApiServiceHost = stripProtocol(NEXT_PUBLIC_API_SERVICE_URL);
  const nextPublicHostServiceHost = stripProtocol(NEXT_PUBLIC_HOST_SERVICE_URL);

  return withBundleAnalyzer({
    reactStrictMode: true,
    ...(process.env.SPS_HOST_STATIC_EXPORT === "true"
      ? { output: "export" }
      : {}),
    // Shared agent guidance is maintained in the root AGENTS.md.
    agentRules: false,
    distDir: process.env.SPS_HOST_DIST_DIR || ".next",
    experimental: {
      globalNotFound: true,
      webpackMemoryOptimizations: true,
      ...(process.env.SPS_HOST_BUILD_CPUS
        ? { cpus: Number(process.env.SPS_HOST_BUILD_CPUS) }
        : {}),

      // Release each compiler's heap before the next build stage.
      webpackBuildWorker: true,
    },
    // Preserve the public origin in locale redirects, including loopback hosts.
    skipProxyUrlNormalize: true,
    // Keep canonical, robots and social metadata in the initial head for all
    // crawlers; metadata/page absence must be settled before streaming HTML.
    htmlLimitedBots: /.*/,
    deploymentId: process.env.NEXT_DEPLOYMENT_ID || undefined,
    // Let the first visit after a day start a background refresh.
    // A Consistency tag expiry still requires a fresh render immediately.
    expireTime: 24 * 60 * 60 + 5 * 60,
    staticPageGenerationTimeout: 6000,
    images: {
      unoptimized: true,
      remotePatterns: [
        { protocol: "http", hostname: "localhost" },
        { protocol: "https", hostname: "localhost" },
        { protocol: "http", hostname: "127.0.0.1" },
        { protocol: "https", hostname: "127.0.0.1" },
        { protocol: "http", hostname: apiServiceHost },
        { protocol: "https", hostname: apiServiceHost },
        { protocol: "http", hostname: hostServiceHost },
        { protocol: "https", hostname: hostServiceHost },
        { protocol: "http", hostname: nextPublicApiServiceHost },
        { protocol: "https", hostname: nextPublicApiServiceHost },
        { protocol: "http", hostname: nextPublicHostServiceHost },
        { protocol: "https", hostname: nextPublicHostServiceHost },
        { protocol: "https", hostname: "**.singlepagestartup.com" },
        { protocol: "https", hostname: "**.vercel.app" },
        { protocol: "https", hostname: "**.amazonaws.com" },
        { protocol: "https", hostname: "**.telebit.io" },
        { protocol: "https", hostname: "**.vercel-storage.com" },
      ],
    },
    async headers() {
      return [
        {
          source: "/api/:path*",
          headers: [
            { key: "Access-Control-Allow-Credentials", value: "true" },
            {
              key: "Access-Control-Allow-Origin",
              value: NEXT_PUBLIC_API_SERVICE_URL,
            },
            {
              key: "Access-Control-Allow-Methods",
              value: "GET,OPTIONS,PATCH,DELETE,POST,PUT",
            },
            {
              key: "Access-Control-Allow-Headers",
              value:
                "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, X-Set-Cookie",
            },
            // Applied here so every future route under app/api inherits it
            // without restating it in the handler.
            { key: "X-Content-Type-Options", value: "nosniff" },
          ],
        },
      ];
    },
    trailingSlash: false,
    webpack(config) {
      config.module.rules.unshift({
        test: /[\\/]frontend[\\/]component[\\/]src[\\/]lib[\\/]singlepage[\\/](?:variants\.ts|.+[\\/](?:client|ClientComponent)\.tsx)$/,
        enforce: "pre",
        loader: fileURLToPath(
          new URL(
            "../../tools/runtime/host-variant-loader.mjs",
            import.meta.url,
          ),
        ),
      });
      if (process.env.SPS_HOST_WEBPACK_CACHE === "false") config.cache = false;
      config.module.rules.push({
        test: /\.svg$/i,
        issuer: /\.[jt]sx?$/,
        use: [
          {
            loader: "@svgr/webpack",
            options: {
              svgo: true,
              svgoConfig: {
                plugins: [
                  {
                    name: "preset-default",
                    params: {
                      overrides: {
                        removeViewBox: false,
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      });

      config.module.rules.push(
        { test: /\.d\.ts$/, use: "ignore-loader" },
        { test: /\.map$/, use: "ignore-loader" },
      );

      config.externals.push("pino-pretty", "lokijs", "encoding");

      return config;
    },
    logging: false,
  });
}
