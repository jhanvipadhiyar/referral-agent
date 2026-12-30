import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Happpy Agent — Job Search & Project Sales",
  description: "Dual-mode AI workspace for personal job searches, referrals, and B2B project sales.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
