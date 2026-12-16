"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Coffee,
  Inbox,
  LayoutDashboard,
  Menu,
  Plus,
  Receipt,
  Shield,
  Sparkles,
  Target,
  X,
  type LucideIcon,
} from "lucide-react";
import { turnOffDemoMode, turnOnDemoMode } from "@/app/actions";
import { SignOutButton } from "./sign-out-button";

type Props = {
  user: { name: string; email: string } | null;
  demo: boolean;
  inboxCount: number;
};

type Item = { href: string; label: string; icon: LucideIcon };

const SECTIONS: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/", label: "Home", icon: LayoutDashboard },
      { href: "/inbox", label: "Inbox", icon: Inbox },
      { href: "/week", label: "Week", icon: CalendarDays },
      { href: "/plan", label: "Plan", icon: Target },
    ],
  },
  {
    title: "Reflect",
    items: [
      { href: "/review", label: "Review", icon: ClipboardCheck },
      { href: "/insight", label: "Insight", icon: ChartColumn },
      { href: "/ritual", label: "Ritual", icon: Sparkles },
    ],
  },
  {
    title: "Tools",
    items: [
      { href: "/quote", label: "Quote", icon: Receipt },
      { href: "/someday", label: "Someday", icon: Coffee },
      { href: "/boundaries", label: "Boundaries", icon: Shield },
    ],
  },
];

const OPEN_CAPTURE = "planner:open-capture";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The app's left-hand navigation. On small screens it slides in from a menu button. */
export function AppSidebar({ user, demo, inboxCount }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the drawer whenever the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-card/90 px-4 py-3 backdrop-blur md:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="rounded-lg p-2 text-muted hover:bg-sidebar-hover hover:text-foreground"
        >
          <Menu size={20} aria-hidden />
        </button>
      </div>

      {open && <div className="fixed inset-0 z-40 bg-black/30 md:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <aside
        aria-label="Main"
        className={`${open ? "fixed inset-y-0 left-0 z-50 flex shadow-2xl" : "hidden"} w-64 shrink-0 flex-col border-r border-line bg-sidebar md:sticky md:top-0 md:flex md:h-screen md:shadow-none`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <Brand />
          {open && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="rounded-lg p-1.5 text-muted hover:bg-sidebar-hover hover:text-foreground md:hidden"
            >
              <X size={18} aria-hidden />
            </button>
          )}
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new Event(OPEN_CAPTURE));
            }}
            className="flex w-full items-center gap-2 rounded-xl bg-accent px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-accent-strong"
          >
            <Plus size={16} aria-hidden />
            Capture
            <kbd className="ml-auto rounded-md bg-white/15 px-1.5 text-[11px] font-normal">N</kbd>
          </button>
        </div>

        <nav aria-label="Pages" className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {SECTIONS.map((section, i) => (
            <div key={section.title ?? i}>
              {section.title && (
                <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-muted/80 uppercase">{section.title}</p>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => (
                  <li key={item.href}>
                    <SidebarLink item={item} active={isActive(pathname, item.href)}>
                      {item.href === "/inbox" && inboxCount > 0 && (
                        <span
                          className="ml-auto rounded-full bg-accent px-1.5 py-px text-[11px] font-medium text-white tabular-nums"
                          aria-label={`${inboxCount} waiting`}
                        >
                          {inboxCount}
                        </span>
                      )}
                    </SidebarLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-3 border-t border-line px-4 py-4 text-sm">
          <form action={demo ? turnOffDemoMode : turnOnDemoMode}>
            <button
              type="submit"
              role="switch"
              aria-checked={demo}
              className="flex w-full items-center justify-between text-muted hover:text-foreground"
            >
              <span>Demo mode</span>
              <span aria-hidden className={`relative inline-block h-5 w-9 rounded-full transition ${demo ? "bg-accent" : "bg-line"}`}>
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${demo ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
            </button>
          </form>
          {user && (
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
              >
                {initials(user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium" title={user.email}>
                  {user.name}
                </p>
                <SignOutButton />
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white">
        <CalendarDays size={16} />
      </span>
      Planner
    </Link>
  );
}

function SidebarLink({ item, active, children }: { item: Item; active: boolean; children?: ReactNode }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
        active ? "bg-card font-medium text-foreground shadow-xs ring-1 ring-line" : "text-muted hover:bg-sidebar-hover hover:text-foreground"
      }`}
    >
      <Icon size={17} aria-hidden className={active ? "text-accent" : ""} />
      {item.label}
      {children}
    </Link>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}
