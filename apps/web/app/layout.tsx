import type { ReactNode } from "react";
import type { Metadata } from "next";
import { Manrope, Syne } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const display = Syne({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
  adjustFontFallback: false,
});

const body = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "Fredi the Pizza Grok",
  description: "Order pizza and run the shop.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
