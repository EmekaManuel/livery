import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-serif/400-italic.css";
import "@fontsource/ibm-plex-serif/600.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "../components/nav.tsx";
import { ThemeToggle } from "../components/theme.tsx";
import { PAGES } from "../lib/pages.ts";
import { THEME_SCRIPT } from "../lib/theme-script.ts";

export const metadata: Metadata = {
  title: { default: "Livery Console", template: "%s · Livery" },
  description: "Every agent answers to someone.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="brand">
              <img className="on-light" src="/livery-lockup.svg" alt="Livery" />
              <img className="on-dark" src="/livery-lockup-reversed.svg" alt="Livery" />
            </Link>
            <Nav />
            <span className="pill">
              <span className="dot pass-text" /> <span className="long">Concordium</span> testnet
            </span>
            <ThemeToggle />
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer>
          <div className="wrap row spread">
            <span>Livery · Every agent answers to someone.</span>
            <span className="row">
              {PAGES.map(([href, label]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </span>
            <span className="mono">testnet only</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
