import type { MetadataRoute } from "next";

// Manifestul PWA pentru aplicația de teren: se poate adăuga pe ecranul telefonului.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FESTIVAL OS · Teren",
    short_name: "FESTIVAL OS",
    description: "Sarcinile echipei și raportarea incidentelor la festival",
    start_url: "/field",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0e1320",
    theme_color: "#0e1320",
    lang: "ro",
    icons: [{ src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
