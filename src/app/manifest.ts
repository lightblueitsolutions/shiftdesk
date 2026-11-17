import type { MetadataRoute } from "next";

/**
 * Spec §10/§15: installable PWA. Icons are generated from the same mark as
 * `ShiftDeskMark` (components/brand/shiftdesk-logo.tsx) — that component
 * uses Tailwind CSS vars so it can't be rasterized directly; see
 * public/icons/README for how these PNGs were produced.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ShiftDesk",
    short_name: "ShiftDesk",
    description:
      "Duty rostering, attendance, leave and fee calculation for clinics and hospitals.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1b4f8a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
