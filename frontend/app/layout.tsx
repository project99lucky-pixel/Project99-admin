import type { Metadata } from "next";
import {
  Instrument_Sans,
  Spline_Sans_Mono,
  Wix_Madefor_Display,
} from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const wixDisplay = Wix_Madefor_Display({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-wix-display",
  display: "swap",
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument-sans",
  display: "swap",
});

const splineMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-spline-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LuckyZone247 Admin | Operations Suite",
  description:
    "LuckyZone247 Operations Suite — Admin portal for lucky draw schedules, prize pools, and payout audits.",
  icons: {
    icon: "/luckyzone247secondarylogo.jpeg",
    apple: "/luckyzone247mainlogo.jpeg",
  },
  openGraph: {
    title: "LuckyZone247 Admin | Operations Suite",
    description:
      "LuckyZone247 Operations Suite — Admin portal for lucky draw schedules, prize pools, and payout audits.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("LuckyZone247_theme");var t=s==="light"||s==="dark"?s:"dark";var r=document.documentElement;r.classList.remove("light","dark");r.classList.add(t);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${wixDisplay.variable} ${instrumentSans.variable} ${splineMono.variable} dark`}
    >
      <body className="bg-surface text-on-surface font-body antialiased relative overflow-x-hidden min-h-screen transition-colors duration-200">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
