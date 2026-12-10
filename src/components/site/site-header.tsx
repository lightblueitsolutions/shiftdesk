"use client";

import { ArrowRight, ChevronDown, LogIn, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { MODULES } from "@/lib/site/content";
import { cn } from "@/lib/utils";

import { ModuleIcon } from "./module-icon";

const LINKS = [
  { label: "Home", href: "/" },
  { label: "Features", href: "/features" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Pricing", href: "/pricing" },
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/contact" },
];

const isActive = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/**
 * Features opens on hover into a two-pane menu: modules on the left, and the
 * hovered module's features on the right. Each feature links to its section
 * on the module's page.
 */
function FeaturesMenu({ active }: { active: boolean }) {
  const [current, setCurrent] = useState(MODULES[0].slug);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const mod = MODULES.find((m) => m.slug === current) ?? MODULES[0];

  // Following a link closes the panel even though the pointer is still over it.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  return (
    <div className="relative flex h-full items-center" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <Link
        href="/features"
        aria-haspopup="true"
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        className={cn(
          "relative flex h-full items-center gap-1 px-1 text-[15px] font-medium transition-colors hover:text-[var(--navy)]",
          active ? "text-[var(--navy)]" : "text-[var(--ink)]",
        )}
      >
        Features
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        {active ? <span className="absolute inset-x-1 bottom-5 h-[2px] rounded-full bg-[var(--teal)]" /> : null}
      </Link>

      <div
        className={cn(
          "fixed left-1/2 top-20 w-[min(1080px,calc(100vw-48px))] -translate-x-1/2 pt-2 transition-[opacity,transform,visibility] duration-200",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0",
        )}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <div className="grid grid-cols-[340px_1fr] overflow-hidden rounded-[24px] border border-[var(--line)] bg-white shadow-[0_30px_70px_-20px_rgba(20,40,80,0.28)]">
          <ul className="flex flex-col gap-1 border-r border-[var(--line)] bg-[var(--surface-sunken)] p-3">
            {MODULES.map((m) => (
              <li key={m.slug}>
                <Link
                  href={`/features/${m.slug}`}
                  onMouseEnter={() => setCurrent(m.slug)}
                  onFocus={() => setCurrent(m.slug)}
                  className={cn(
                    "group flex items-center gap-3 rounded-[14px] px-3 py-2.5 transition-all",
                    m.slug === current ? "bg-white shadow-[0_6px_18px_-8px_rgba(20,40,80,0.25)] ring-1 ring-[var(--line)]" : "hover:bg-white/70",
                  )}
                >
                  <ModuleIcon icon={m.icon} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[14px] font-semibold text-[var(--ink)]">{m.name}</span>
                    <span className="block truncate text-[12px] text-[var(--ink-soft)]">{m.features.length} features</span>
                  </span>
                  <ArrowRight className={cn("size-4 text-[var(--teal)] transition-all", m.slug === current ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0")} />
                </Link>
              </li>
            ))}
          </ul>
          <div key={mod.slug} className="flex flex-col p-7 animate-in fade-in slide-in-from-left-2 duration-200">
            <div className="flex items-start gap-4">
              <ModuleIcon icon={mod.icon} size="lg" />
              <div>
                <div className="font-heading text-[20px] font-bold text-[var(--ink)]">{mod.name}</div>
                <p className="mt-1 max-w-[52ch] text-[14px] leading-relaxed text-[var(--ink-soft)]">{mod.description}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              {mod.features.map((f) => (
                <Link
                  key={f.slug}
                  href={`/features/${mod.slug}#${f.slug}`}
                  className="group rounded-[14px] border border-transparent p-3 transition-all hover:border-[var(--line)] hover:bg-[var(--surface-sunken)]"
                >
                  <span className="flex items-center gap-1.5 font-heading text-[14px] font-semibold text-[var(--ink)] group-hover:text-[var(--navy)]">
                    {f.name}
                    <ArrowRight className="size-3.5 -translate-x-1 text-[var(--teal)] opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[var(--ink-soft)]">{f.summary}</span>
                </Link>
              ))}
            </div>
            <Link href={`/features/${mod.slug}`} className="mt-auto inline-flex items-center gap-1.5 self-start pt-5 text-[14px] font-semibold text-[var(--navy)] hover:gap-2.5">
              See how {mod.name} works <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // No point offering a Login button on the page that already is the login.
  const onSignIn = pathname === "/sign-in";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  return (
    <header className={cn("sticky top-0 z-50 border-b transition-colors", scrolled || mobileOpen ? "border-[var(--line)] bg-white/90 backdrop-blur-xl" : "border-transparent bg-white/70 backdrop-blur")}>
      <div className="mx-auto flex h-20 max-w-[1240px] items-center justify-between gap-6 px-5 sm:px-8">
        <Link href="/" aria-label="ShiftDesk home" className="shrink-0">
          <ShiftDeskWordmark />
        </Link>

        <nav aria-label="Main" className="hidden h-full items-center gap-8 lg:flex">
          {LINKS.map((l) =>
            l.label === "Features" ? (
              <FeaturesMenu key={l.href} active={isActive(l.href, pathname)} />
            ) : (
              <Link
                key={l.href}
                href={l.href}
                aria-current={isActive(l.href, pathname) ? "page" : undefined}
                className={cn(
                  "relative flex h-full items-center px-1 text-[15px] font-medium transition-colors hover:text-[var(--navy)]",
                  isActive(l.href, pathname) ? "text-[var(--navy)]" : "text-[var(--ink)]",
                )}
              >
                {l.label}
                {isActive(l.href, pathname) ? <span className="absolute inset-x-1 bottom-5 h-[2px] rounded-full bg-[var(--teal)]" /> : null}
              </Link>
            ),
          )}
        </nav>

        <div className="flex items-center gap-2">
          {onSignIn ? null : (
            <Link
              href="/sign-in"
              className="hidden h-11 items-center gap-2 rounded-full border-2 border-[var(--teal)] px-5 text-[15px] font-semibold text-[var(--navy)] transition-all hover:bg-[var(--teal-bg)] hover:shadow-[0_8px_20px_-8px_rgba(25,169,157,0.6)] sm:flex"
            >
              <LogIn className="size-4 text-[var(--teal)]" /> Login
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex size-11 items-center justify-center rounded-full border border-[var(--line)] text-[var(--ink)] lg:hidden"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="max-h-[calc(100dvh-80px)] overflow-y-auto border-t border-[var(--line)] bg-white px-5 pb-8 pt-4 lg:hidden">
          <ul className="flex flex-col gap-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                {l.label === "Features" ? (
                  <details className="group rounded-[14px]">
                    <summary className="flex cursor-pointer list-none items-center justify-between rounded-[14px] px-4 py-3 text-[16px] font-semibold text-[var(--ink)]">
                      Features <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <ul className="grid gap-1 px-2 pb-2">
                      {MODULES.map((m) => (
                        <li key={m.slug}>
                          <Link href={`/features/${m.slug}`} className="flex items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-[var(--surface-sunken)]">
                            <ModuleIcon icon={m.icon} size="sm" />
                            <span className="text-[15px] font-medium">{m.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <Link
                    href={l.href}
                    className={cn("block rounded-[14px] px-4 py-3 text-[16px] font-semibold", isActive(l.href, pathname) ? "bg-[var(--teal-bg)] text-[var(--navy)]" : "text-[var(--ink)]")}
                  >
                    {l.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {onSignIn ? null : (
            <Link href="/sign-in" className="mt-4 flex h-12 items-center justify-center gap-2 rounded-full border-2 border-[var(--teal)] text-[16px] font-semibold text-[var(--navy)]">
              <LogIn className="size-4" /> Login
            </Link>
          )}
        </div>
      ) : null}
    </header>
  );
}
