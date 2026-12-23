"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import type { NavLink } from "./navLinks";
import { Badge } from "./ui/Badge";

type NavBarProps = {
  links: { main: NavLink[]; footer: NavLink[] };
  onLogout: () => Promise<void>;
  displayName: string;
  role: string;
};

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    pos: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 7h8M8 11h8M8 15h3" />
      </>
    ),
    stock: (
      <>
        <path d="m4 8 8-4 8 4-8 4-8-4Z" />
        <path d="M4 8v8l8 4 8-4V8M12 12v8" />
      </>
    ),
    repair: (
      <path d="m14.7 6.3 3-3a4 4 0 0 0-5.1 5.1l-7.3 7.3a2 2 0 0 0 2.8 2.8l7.3-7.3a4 4 0 0 0 5.1-5.1l-3 3-2.8-2.8Z" />
    ),
    close: (
      <>
        <path d="M5 3h11l3 4v14H5V3Z" />
        <path d="M8 3v6h8V3M8 17h8" />
      </>
    ),
    topup: (
      <>
        <path d="M4 7h16v10H4z" />
        <path d="M8 12h8M12 9v6" />
      </>
    ),
    consignment: (
      <>
        <path d="M3 7h18v13H3zM6 7V4h12v3" />
        <path d="M8 12h8" />
      </>
    ),
    cash: (
      <>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 9.5h.01M18 14.5h.01" strokeLinecap="round" strokeWidth="2.4" />
      </>
    ),
    report: (
      <>
        <path d="M5 20V10M12 20V4M19 20v-7" />
        <path d="M3 20h18" />
      </>
    ),
    expense: (
      <>
        <path d="M4 5h16v14H4z" />
        <path d="M8 10h8M8 14h5" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-4v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.8-2.8.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.5-1H3v-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.5V3h4v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1v4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}

function Brand({ href, onNavigate }: { href: string; onNavigate?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-xl text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-border-focus"
    >
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-elevated text-base font-bold text-ink">
        U
      </span>
      <span>
        <span className="block text-[15px] font-bold leading-tight">Ucom POS</span>
        <span className="block text-[11.5px] text-ink-muted">POS ร้านมือถือ</span>
      </span>
    </Link>
  );
}

const graphemeSegmenter = new Intl.Segmenter("th", { granularity: "grapheme" });

function initials(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return Array.from(graphemeSegmenter.segment(trimmed), (part) => part.segment)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function NavBar({ links, onLogout, displayName, role }: NavBarProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const isOwnerNav = links.main.some((link) => link.href === "/report");
  const mobileHomeHref = isOwnerNav ? "/report" : "/close-day";
  const isActive = (href: string) =>
    pathname === href || (href !== "/pos" && pathname.startsWith(`${href}/`));
  const close = () => dialogRef.current?.close();

  const renderLinks = (items: NavLink[], mobile: boolean) =>
    items.map((link) => {
      const active = isActive(link.href);
      const isMobilePos = mobile && link.href === "/pos";
      const className = `flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
        active
          ? "bg-surface-elevated text-ink"
          : isMobilePos
            ? "text-ink-faint opacity-75 hover:bg-surface hover:text-ink-muted"
            : "text-ink-muted hover:bg-surface hover:text-ink"
      }`;
      const chipClass = `grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
        active ? "bg-accent text-on-accent" : "text-current"
      }`;

      return (
        <Link
          key={link.href}
          href={link.href}
          onClick={mobile ? close : undefined}
          aria-current={active ? "page" : undefined}
          className={className}
        >
          <span className={chipClass}>
            <NavIcon name={link.icon} />
          </span>
          <span className="min-w-0 flex-1 truncate">{link.label}</span>
          {isMobilePos && (
            <Badge tone="neutral" className="shrink-0 px-2 py-0 text-[10.5px]">
              ใช้จอกว้าง
            </Badge>
          )}
        </Link>
      );
    });

  const bottom = (mobile: boolean) => (
    <div className="mt-auto space-y-2 pt-3">
      <div className="flex flex-col gap-1 border-t border-dashed border-border-strong pt-3">
        {renderLinks(links.footer, mobile)}
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-on-accent">
          {initials(displayName)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{displayName}</span>
          <span className="block text-xs text-ink-muted">{role}</span>
        </span>
      </div>
      <form action={onLogout}>
        <button
          type="submit"
          className="w-full rounded-2xl px-3 py-2.5 text-left text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          ออกจากระบบ
        </button>
      </form>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-border-subtle bg-sunken px-4 py-5 lg:flex">
        <Brand href="/pos" />
        <nav aria-label="เมนูหลัก" className="mt-8 flex flex-col gap-1">
          {renderLinks(links.main, false)}
        </nav>
        {bottom(false)}
      </aside>

      <header className="flex h-16 items-center justify-between border-b border-border-subtle bg-sunken px-4 lg:hidden">
        <Brand href={mobileHomeHref} />
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          aria-label="เปิดเมนู"
          className="grid h-11 w-11 place-items-center rounded-xl border border-border-subtle bg-surface text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </header>

      <dialog
        ref={dialogRef}
        onClick={(event) => event.target === dialogRef.current && close()}
        className="m-0 ml-auto h-full max-h-full w-[min(20rem,86vw)] border-l border-border-subtle bg-sunken p-4 text-ink shadow-2xl backdrop:bg-background/80 open:flex open:flex-col"
      >
        <div className="flex items-center justify-between pb-4">
          <Brand href={mobileHomeHref} onNavigate={close} />
          <button
            type="button"
            onClick={close}
            aria-label="ปิดเมนู"
            className="grid h-11 w-11 place-items-center rounded-xl border border-border-subtle bg-surface text-ink-muted hover:bg-surface-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <nav aria-label="เมนูหลัก" className="mt-2 flex flex-col gap-1">
          {renderLinks(links.main, true)}
        </nav>
        {bottom(true)}
      </dialog>
    </>
  );
}
