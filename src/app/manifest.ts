import type { MetadataRoute } from "next";

/** Makes LifeOS installable ("Add to Home Screen" / "Install app"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LifeOS — Your personal life manager",
    short_name: "LifeOS",
    description: "Tasks, calendar, money, goals, documents and career in one place, with Nova, a voice AI assistant.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#081012",
    theme_color: "#081012",
    categories: ["productivity", "lifestyle", "finance"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Talk to Nova", short_name: "Nova", url: "/?nova=listen" },
      { name: "Add a task", short_name: "Add task", url: "/?action=task" },
    ],
  };
}
