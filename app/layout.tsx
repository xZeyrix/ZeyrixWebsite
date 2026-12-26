import type { Metadata } from "next";
import { Inter, Anton_SC, Oswald } from "next/font/google";
import "./[locale]/globals.css";
import ThemeKeeper from "@/src/components/ThemeKeeper";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-inter",
  display: "swap",
});

const antonSC = Anton_SC({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const oswald = Oswald({
  weight: "700",
  subsets: ["cyrillic"],
  variable: "--font-oswald",
  display: "swap",
});

// Runs while the HTML is parsed, before the first paint, so a saved (or system) theme never flashes the other one.
// Keep the storage key and the values in step with src/lib/theme.ts.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="dark"}`;

export const metadata: Metadata = {
  title: "Zeyrix",
  description: "AI Software, Built for Real Business",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${antonSC.variable} ${oswald.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          // React warns about <script> in the tree on the client; the copy it rebuilds there is inert anyway.
          type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
        />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <ThemeKeeper />
        {children}
      </body>
    </html>
  );
}
