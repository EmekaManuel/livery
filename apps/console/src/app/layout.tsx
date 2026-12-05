import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-serif/600.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Livery Console", description: "Every agent answers to someone." };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <picture>
            <source srcSet="/livery-lockup-reversed.svg" media="(prefers-color-scheme: dark)" />
            <img src="/livery-lockup.svg" alt="Livery" height={32} />
          </picture>
          <nav>
            <Link href="/">My agents</Link>
            <Link href="/seller">Selling</Link>
          </nav>
          <span className="muted">testnet</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
