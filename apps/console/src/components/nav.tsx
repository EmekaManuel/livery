"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PAGES } from "../lib/pages.ts";

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {PAGES.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
