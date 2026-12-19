import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Go Dutch",
    short_name: "Go Dutch",
    description: "Split restaurant bills by who ate what.",
    start_url: "/groups",
    display: "standalone",
    background_color: "#FBF7F2",
    theme_color: "#F26B1D",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
