import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // BUG-31: every remaining <img> draws one of our own small SVG logos.
  // next/image's default loader passes SVGs through unoptimised, so it
  // would add a wrapper and no LCP or bandwidth gain. A raster image
  // anywhere else still gets the warning.
  {
    files: [
      "src/components/brand/**",
      "src/components/site/mocks/**",
      "src/app/(site)/sign-in/page.tsx",
    ],
    rules: { "@next/next/no-img-element": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
