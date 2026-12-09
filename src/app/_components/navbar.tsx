"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Logo } from "./logo";
import { quoteHref } from "@/config/services";
import { ESSENTIAL_LINKS, SERVICE_GROUPS, serviceHref } from "./services-menu";

// « IA », « Communauté » and « Ambassadeurs » left the bar; Services lists
// what Kinetix sells to organisations (explicit user decisions,
// 9 December 2026).
const LEADING_LINKS = [
  { href: "/", label: "Accueil" },
  { href: "/a-propos", label: "À propos" },
];
const TRAILING_LINKS = [
  { href: "/formations", label: "Formations" },
  { href: "/#tarif", label: "Tarif" },
];

const linkClass =
  "text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg px-3 py-2 text-sm font-medium transition-colors";

// The Services panel: the essentials, the services by kind, a quote card,
// and the way to the training side.
function ServicesPanel({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="border-border bg-card text-card-foreground mx-auto max-w-7xl rounded-3xl border p-8 shadow-2xl">
      <div className="grid gap-8 lg:grid-cols-[1fr_1fr_1fr_1fr_1.1fr]">
        <div>
          <p className="text-muted-foreground mb-4 text-xs font-semibold tracking-wide uppercase">
            L&apos;essentiel
          </p>
          <ul className="space-y-3">
            {ESSENTIAL_LINKS.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  onClick={onNavigate}
                  className="hover:text-brand-accent text-lg font-bold transition-colors"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        {SERVICE_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="text-muted-foreground mb-4 text-xs font-semibold tracking-wide uppercase">
              {group.title}
            </p>
            <ul className="space-y-4">
              {group.services.map((service) => (
                <li key={service.slug}>
                  <Link
                    href={serviceHref(service.slug)}
                    onClick={onNavigate}
                    className="group block"
                  >
                    <span className="group-hover:text-brand-accent block text-sm font-semibold transition-colors">
                      {service.label}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {service.short}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Link
          href={quoteHref()}
          onClick={onNavigate}
          className="border-brand-accent/30 bg-brand-accent/10 hover:bg-brand-accent/15 flex flex-col justify-between gap-6 rounded-2xl border p-5 transition-colors"
        >
          <span>
            <span className="block text-lg leading-snug font-bold">
              Un projet en tête ?
            </span>
            <span className="text-muted-foreground mt-2 block text-sm">
              Décris-le en quelques lignes : on te répond sur WhatsApp avec une
              proposition.
            </span>
          </span>
          <span className="text-brand-accent flex items-center gap-2 text-sm font-semibold">
            <span className="bg-background flex size-8 items-center justify-center rounded-full">
              <ArrowRight className="size-4" />
            </span>
            Demander un devis
          </span>
        </Link>
      </div>
      <div className="border-border text-muted-foreground mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-5 text-sm">
        <span>Tu veux plutôt apprendre ?</span>
        <Link
          href="/formations"
          onClick={onNavigate}
          className="text-foreground font-semibold hover:underline"
        >
          Voir les formations
        </Link>
        <Link
          href="/register"
          onClick={onNavigate}
          className="text-foreground font-semibold hover:underline"
        >
          Nous rejoindre
        </Link>
      </div>
    </div>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // The Services panel closes on Escape and on a click anywhere else.
  useEffect(() => {
    if (!servicesOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setServicesOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [servicesOpen]);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 8);
    }
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      ref={headerRef}
      className={cn(
        "bg-background/80 sticky top-0 z-50 backdrop-blur-md transition-shadow duration-300",
        scrolled
          ? "border-border border-b shadow-sm"
          : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center">
          <Logo priority />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {LEADING_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass}>
              {link.label}
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={servicesOpen}
            aria-controls="services-panel"
            onClick={() => setServicesOpen((v) => !v)}
            className={cn(
              linkClass,
              "flex items-center gap-1",
              servicesOpen && "bg-muted text-foreground",
            )}
          >
            Services
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                servicesOpen && "rotate-180",
              )}
            />
          </button>
          {TRAILING_LINKS.map((link) => (
            <a key={link.href} href={link.href} className={linkClass}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "ghost", size: "lg" }))}
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className={cn(
              buttonVariants({ size: "lg" }),
              "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90",
            )}
          >
            Nous rejoindre
          </Link>
          <ThemeToggle />
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </div>

      {servicesOpen && (
        <div
          id="services-panel"
          className="absolute inset-x-0 top-full hidden px-4 pt-2 sm:px-6 lg:block lg:px-8"
        >
          <ServicesPanel onNavigate={() => setServicesOpen(false)} />
        </div>
      )}

      {menuOpen && (
        <div className="border-border bg-background border-t px-4 py-4 lg:hidden">
          <nav className="flex max-h-[70vh] flex-col gap-1 overflow-y-auto">
            {LEADING_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="text-foreground hover:bg-muted rounded-lg px-3 py-2.5 text-sm font-medium"
              >
                {link.label}
              </Link>
            ))}
            <button
              type="button"
              aria-expanded={mobileServicesOpen}
              onClick={() => setMobileServicesOpen((v) => !v)}
              className="text-foreground hover:bg-muted flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium"
            >
              Services
              <ChevronDown
                className={cn(
                  "size-4 transition-transform",
                  mobileServicesOpen && "rotate-180",
                )}
              />
            </button>
            {mobileServicesOpen && (
              <div className="space-y-4 py-2 pl-3">
                {SERVICE_GROUPS.map((group) => (
                  <div key={group.title}>
                    <p className="text-muted-foreground px-3 pb-1 text-xs font-semibold tracking-wide uppercase">
                      {group.title}
                    </p>
                    {group.services.map((service) => (
                      <Link
                        key={service.slug}
                        href={serviceHref(service.slug)}
                        onClick={() => setMenuOpen(false)}
                        className="hover:bg-muted block rounded-lg px-3 py-2"
                      >
                        <span className="block text-sm font-medium">
                          {service.label}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {service.short}
                        </span>
                      </Link>
                    ))}
                  </div>
                ))}
                <div className="flex flex-col gap-1 px-3">
                  <Link
                    href="/services"
                    onClick={() => setMenuOpen(false)}
                    className="text-sm font-semibold"
                  >
                    Tous nos services
                  </Link>
                  <Link
                    href={quoteHref()}
                    onClick={() => setMenuOpen(false)}
                    className="text-brand-accent text-sm font-semibold"
                  >
                    Un projet en tête ? Demander un devis
                  </Link>
                </div>
              </div>
            )}
            {TRAILING_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="text-foreground hover:bg-muted rounded-lg px-3 py-2.5 text-sm font-medium"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2">
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "outline" }), "w-full")}
              onClick={() => setMenuOpen(false)}
            >
              Se connecter
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants(),
                "bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 w-full",
              )}
              onClick={() => setMenuOpen(false)}
            >
              Nous rejoindre
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
