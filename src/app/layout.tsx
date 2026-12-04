import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/install-app";

export const metadata: Metadata = {
  title: "LifeOS | Your Personal Life Manager",
  description:
    "Organise your tasks, calendar, finances, goals, documents and career in one workspace, with Nova, a voice AI assistant.",
  applicationName: "LifeOS",
  appleWebApp: {
    capable: true,
    title: "LifeOS",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#081012",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
