import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ResolveDesk",
  description: "IT Helpdesk — Track, resolve, and report on support tickets.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
