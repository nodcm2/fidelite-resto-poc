import type { Metadata, Viewport } from "next";
import { Fraunces, Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Fidélité Restaurant — POC",
  description:
    "Programme de fidélité restaurant : scan QR, carte Wallet, tampons et récompense repas 15 €.",
  applicationName: "Fidélité Restaurant — POC",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#4d1c1a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={`${outfit.variable} ${fraunces.variable} antialiased`}>{children}</body>
    </html>
  );
}
