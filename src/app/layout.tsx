import type { Metadata, Viewport } from "next";
import { DM_Sans, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});

// Duty IDs, shift codes and rupee amounts line up in columns only in a
// monospace face, and those appear on every roster and payout screen.
const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ShiftDesk",
    template: "%s · ShiftDesk",
  },
  description:
    "Duty rostering, attendance, leave and fee calculation for clinics and hospitals.",
  applicationName: "ShiftDesk",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ShiftDesk",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Doctors mark attendance on a phone, often one-handed at a ward door, so
  // the chrome stays out of the way of the status bar.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1b4f8a" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${dmSans.variable} ${jetBrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
