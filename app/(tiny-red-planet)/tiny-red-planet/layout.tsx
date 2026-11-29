import type { Metadata, Viewport } from "next";
import "@/games/tiny-red-planet/styles.css";

// Tiny Red Planet's own root layout: its own <html>, metadata and styles, nothing shared with other games.
export const metadata: Metadata = {
  title: "Tiny Red Planet",
  description: "A two-player game of terraforming Mars.",
  manifest: "/manifests/tiny-red-planet.webmanifest",
  appleWebApp: { capable: true, title: "Tiny Red Planet", statusBarStyle: "black-translucent" },
};

// One fixed screen: no pinch-zoom, and fill the whole screen under the iPhone notch.
export const viewport: Viewport = {
  themeColor: "#0c0b10",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function TinyRedPlanetLayout({ children }: LayoutProps<"/tiny-red-planet">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
