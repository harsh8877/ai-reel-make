import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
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
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable} dark`}>
      <body className="min-h-screen bg-rc-bg font-sans text-rc-text antialiased selection:bg-[#FF3D77]/35 selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
