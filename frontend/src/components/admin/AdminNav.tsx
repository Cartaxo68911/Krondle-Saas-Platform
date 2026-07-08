"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type Item = { href: string; label: string };

const ITEMS: Item[] = [
  { href: "/admin/staff",         label: "Staff" },
  { href: "/admin/services",      label: "Serviços" },
  { href: "/admin/working-hours", label: "Horários" },
  { href: "/admin/exceptions",    label: "Exceções" },
  { href: "/admin/assignments",   label: "Atribuições" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

function getCurrentHref(pathname: string) {
  const match = ITEMS.find((it) => isActive(pathname, it.href));
  return match?.href ?? ITEMS[0]?.href ?? "";
}

export function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();
  const currentHref = getCurrentHref(pathname);

  return (
    <nav className="krAdminNav">
      <div className="krAdminNav__title">Admin</div>

      <div className="krAdminNav__mobile">
        <label className="krAdminNav__mobileLabel" htmlFor="krAdminNavSelect">
          Secção
        </label>

        <select
          id="krAdminNavSelect"
          className="krAdminNav__select"
          value={currentHref}
          onChange={(e) => router.push(e.target.value)}
        >
          {ITEMS.map((it) => (
            <option key={it.href} value={it.href}>
              {it.label}
            </option>
          ))}
        </select>
      </div>

      <div className="krAdminNav__list">
        {ITEMS.map((it) => {
          const active = isActive(pathname, it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              className={`krAdminNav__item ${active ? "krAdminNav__item--active" : ""}`}
            >
              {it.label}
            </Link>
          );
        })}
      </div>

      <style jsx>{`
        .krAdminNav {
          position: sticky;
          top: 12px;
          align-self: start;
          padding: 14px;
          border: 1px solid var(--border);
          border-radius: 18px;
          background: var(--panel2);
          display: grid;
          gap: 10px;
          min-width: 220px;
        }

        .krAdminNav__title {
          font-size: 12px;
          font-weight: 850;
          color: var(--muted);
          letter-spacing: 0.2px;
          text-transform: uppercase;
        }

        .krAdminNav__mobile {
          display: none;
          gap: 6px;
        }

        .krAdminNav__mobileLabel {
          font-size: 11px;
          font-weight: 800;
          color: var(--muted);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .krAdminNav__select {
          width: 100%;
          height: 42px;
          border-radius: 14px;
          border: 1px solid var(--border);
          background: var(--panel);
          color: var(--text);
          padding: 0 12px;
          font-size: 13px;
          font-weight: 700;
          outline: none;
        }

        .krAdminNav__select:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
        }

        .krAdminNav__list {
          display: grid;
          gap: 6px;
        }

        .krAdminNav__item {
          display: flex;
          align-items: center;
          height: 38px;
          padding: 0 12px;
          border-radius: 12px;
          border: 1px solid transparent;
          color: var(--text);
          text-decoration: none;
          font-weight: 700;
          background: transparent;
        }

        .krAdminNav__item:hover {
          background: color-mix(in srgb, var(--panel) 70%, transparent);
        }

        .krAdminNav__item--active {
          background: var(--panel);
          border-color: var(--border);
        }

        @media (max-width: 900px) {
          .krAdminNav {
            position: relative;
            top: auto;
            min-width: 0;
          }

          .krAdminNav__mobile {
            display: grid;
          }

          .krAdminNav__list {
            display: none;
          }
        }
      `}</style>
    </nav>
  );
}
