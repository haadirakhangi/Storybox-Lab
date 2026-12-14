import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { LectureProvider } from "@/components/ui/LectureMode";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "StoryBox Lab", template: "%s · StoryBox Lab" },
  description: "Interactive explorations for the notebooks of the lab course Machine Learning and Systems at FAU Erlangen-Nürnberg.",
};

// Runs before the first paint: the stored theme and lecture mode, so that the page does not flash.
const bootScript = `try{var t=localStorage.getItem("sbl:theme");if(t)document.documentElement.dataset.theme=t;
if(new URLSearchParams(location.search).has("present"))document.documentElement.dataset.present="true";}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="min-h-screen">
        <LectureProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </LectureProvider>
      </body>
    </html>
  );
}
