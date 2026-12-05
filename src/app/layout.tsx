import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DemoRoleProvider } from "@/components/DemoRoleProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IntentOS",
  description: "Intent-based navigation for payments: type a goal and the app operates itself.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DemoRoleProvider>{children}</DemoRoleProvider>
      </body>
    </html>
  );
}
