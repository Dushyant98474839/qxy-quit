import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "oxy. — 2027 smoke-free companion",
  description:
    "A calm, tactile quit-smoking companion with a living lung mascot, meaningful recovery science, daily rituals, progress calendar, and friend circle.",
};

export const viewport: Viewport = {
  themeColor: "#FAF6F4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen overflow-x-hidden antialiased selection:bg-[#FFD6E2] selection:text-[#3B2B31]">
        {children}
      </body>
    </html>
  );
}
