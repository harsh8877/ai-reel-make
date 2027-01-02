import type { Metadata } from "next";
import {
  Bebas_Neue,
  Instrument_Serif,
  Inter,
  Montserrat,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Oswald,
  Playfair_Display,
  Poppins,
  Space_Grotesk,
} from "next/font/google";
import { Providers } from "@/components/layout/providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

const bebasNeue = Bebas_Neue({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-bebas-neue",
  display: "swap",
});

const oswald = Oswald({
  subsets: ["latin"],
  variable: "--font-oswald",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair-display",
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-noto-sans-gujarati",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-noto-sans-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ReelCraft — Long Video to Viral 9:16 Reels",
  description:
    "Upload long videos, automatically extract vertical 9:16 reels with AI hook detection, and refine captions, framing, and pacing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${instrumentSerif.variable} ${poppins.variable} ${montserrat.variable} ${bebasNeue.variable} ${oswald.variable} ${playfairDisplay.variable} ${notoGujarati.variable} ${notoDevanagari.variable} dark`}
    >
      <body className="min-h-screen bg-rc-bg font-sans text-rc-text antialiased selection:bg-rc-accent-end/35 selection:text-white">
        {/* Ultra-subtle tactile studio film grain overlay */}
        <div
          aria-hidden="true"
          className="rc-noise pointer-events-none fixed inset-0 z-[100] opacity-[0.028]"
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-[10px] focus:bg-rc-gradient focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-rc-glow rc-focus-ring"
        >
          Skip to main content
        </a>
        <div id="main-content">
          <Providers>{children}</Providers>
        </div>
      </body>
    </html>
  );
}
