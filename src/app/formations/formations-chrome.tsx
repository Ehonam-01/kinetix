"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Logo } from "@/app/_components/logo";

// The purchase page (/formations/[slug]/acheter) drops the site's menu and
// footer (explicit user request, 10 December 2026): nothing on the way to
// paying but the logo, the « Retour à la formation » link on the page and
// the offers. Every other page under /formations keeps them.
export function FormationsChrome({
  navbar,
  footer,
  children,
}: {
  navbar: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (pathname.endsWith("/acheter")) {
    return (
      <>
        <header className="border-border border-b">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-4 px-4">
            <Link href="/" className="flex shrink-0 items-center">
              <Logo priority />
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </>
    );
  }
  return (
    <>
      {navbar}
      <main className="flex-1">{children}</main>
      {footer}
    </>
  );
}
