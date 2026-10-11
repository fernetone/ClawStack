import type { Metadata } from "next";
import type { CSSProperties } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Claw3D",
  description: "Focused operator studio for the OpenClaw gateway.",
};

const fontVariables = {
  "--font-display":
    '"Bahnschrift Condensed", "Arial Narrow", "Segoe UI", Arial, sans-serif',
  "--font-sans": '"Segoe UI", Arial, sans-serif',
  "--font-mono": 'Consolas, "Courier New", monospace',
} as CSSProperties;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('theme');var m=window.matchMedia('(prefers-color-scheme: dark)').matches;var d=t?t==='dark':m;document.documentElement.classList.toggle('dark',d);}catch(e){}})();",
          }}
        />
      </head>
      <body style={fontVariables} className="antialiased">
        <main className="h-screen w-screen overflow-hidden bg-background">
          {children}
        </main>
      </body>
    </html>
  );
}
