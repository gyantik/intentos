import type { Metadata } from "next";
import { DM_Sans, Playfair_Display } from "next/font/google";
import { DemoRoleProvider } from "@/components/DemoRoleProvider";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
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
            className={`${dmSans.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DemoRoleProvider>{children}</DemoRoleProvider>
      </body>
    </html>
  );
}
