import type { NextConfig } from "next";
import path from "path";

// The Cetus SDKs (limit-sdk, dca-sdk, aggregator-sdk, clmm-sdk) depend on
// @mysten/sui v1.x and @mysten/bcs v1.x but our project uses v2.x of both.
// The aggregator-sdk bundles both v1 packages as nested deps.
const CETUS_V1_DEPS = path.resolve(
  __dirname,
  "node_modules/@cetusprotocol/aggregator-sdk/node_modules/@mysten"
);
const MYSTEN_SUI_V1 = path.join(CETUS_V1_DEPS, "sui");
const MYSTEN_BCS_V1 = path.join(CETUS_V1_DEPS, "bcs");

const nextConfig: NextConfig = {
  webpack: (config, { isServer }) => {
    // Ensure @cetusprotocol packages resolve @mysten/sui to v1.x
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...config.resolve.alias,
      // The @cetusprotocol/common-sdk imports from @mysten/sui/utils, /client, /transactions
      // which changed between v1 and v2. Point these to the bundled v1.45.2.
    };

    // Use a NormalModuleReplacementPlugin approach via resolve.modules
    // This tells webpack: when resolving @mysten/sui from within @cetusprotocol,
    // prefer the nested v1.x installation.
    const cetusPath = path.resolve(__dirname, "node_modules/@cetusprotocol");
    config.resolve.modules = config.resolve.modules || ["node_modules"];

    // Add a webpack rule to redirect @mysten/sui imports from Cetus SDK packages
    const originalResolvePlugins = config.resolve.plugins || [];
    config.resolve.plugins = [
      ...originalResolvePlugins,
      {
        apply(resolver: any) {
          const target = resolver.ensureHook("resolve");
          resolver
            .getHook("before-resolve")
            .tapAsync("CetusMystenVersionFix", (request: any, resolveContext: any, callback: any) => {
              // Only intercept @mysten/{sui,bcs} imports from @cetusprotocol packages
              if (
                request.request &&
                request.context?.issuer &&
                request.context.issuer.includes("@cetusprotocol")
              ) {
                let v1Base: string | null = null;
                let pkg = "";
                if (request.request.startsWith("@mysten/sui")) {
                  v1Base = MYSTEN_SUI_V1;
                  pkg = "@mysten/sui";
                } else if (request.request.startsWith("@mysten/bcs")) {
                  v1Base = MYSTEN_BCS_V1;
                  pkg = "@mysten/bcs";
                }
                if (v1Base) {
                  const subPath = request.request.replace(pkg, "");
                  const newRequest = path.join(v1Base, subPath);
                  return resolver.doResolve(
                    target,
                    { ...request, request: newRequest },
                    `CetusMystenVersionFix: ${request.request} → v1`,
                    resolveContext,
                    callback
                  );
                }
              }
              return callback();
            });
        },
      },
    ];

    return config;
  },
};

export default nextConfig;
