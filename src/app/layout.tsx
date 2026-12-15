import type { Metadata, Viewport } from "next";
import { Nunito, Ubuntu } from "next/font/google";

import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

const ubuntu = Ubuntu({
  variable: "--font-ubuntu",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dose Care — Admin",
  description: "User and plan operations for Dose Care.",
  // The whole app is an operator tool. There is no page here that should
  // ever appear in a search result.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#faf8ff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${nunito.variable} ${ubuntu.variable}`}>
      <body className="flex min-h-svh flex-col bg-bg text-ink">
        {children}
      </body>
    </html>
  );
}
