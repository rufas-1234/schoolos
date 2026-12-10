import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kamlytics SchoolOS",
    short_name: "SchoolOS",
    description: "A secure school management workspace.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#f6f7f9",
    theme_color: "#7027b8",
    icons: [
      {
        src: "/api/platform/branding/app-icon?size=192&v=4",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/api/platform/branding/app-icon?size=512&v=4",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/api/platform/branding/app-icon?size=512&purpose=maskable&v=4",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
