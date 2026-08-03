"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";

const NAV_ITEMS = [
  { href: "/follow-ups", label: "Fila do dia", adminOnly: false },
  { href: "/deals", label: "Funil", adminOnly: false },
  { href: "/messages", label: "Mensagens", adminOnly: false },
  { href: "/reports", label: "Relatórios", adminOnly: true },
  { href: "/settings", label: "Configurações", adminOnly: true },
] as const;

type AppNavProps = {
  userName?: string | null;
};

export function AppNav({ userName }: AppNavProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [isOpen, setIsOpen] = useState(false);

  const isAdmin = session?.user?.role === "ADMIN";
  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly),
    [isAdmin]
  );

  const isLogin = pathname === "/login" || pathname.startsWith("/login/");
  const isNewLead =
    pathname === "/leads/new" || pathname.startsWith("/leads/new/");
  const isCatalog =
    pathname === "/catalogo-orcamento" ||
    pathname.startsWith("/catalogo-orcamento/");

  if (isLogin) {
    return null;
  }

  return (
    <div className="flex items-center gap-3">
      <nav className="hidden items-center gap-1 text-sm md:flex">
        {visibleNavItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-md px-3 py-1.5 font-medium ${
                active
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}

        <Link
          href="/leads/new"
          className={`rounded-md px-3 py-1.5 font-medium ${
            isNewLead
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-800 hover:bg-slate-200"
          }`}
        >
          + Novo Cliente
        </Link>
        {isAdmin && (
          <Link
            href="/catalogo-orcamento"
            className={`rounded-md px-3 py-1.5 font-medium ${
              isCatalog
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200"
            }`}
          >
            Catálogo
          </Link>
        )}
      </nav>

      {userName && (
        <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 md:flex">
          <span className="max-w-[10rem] truncate text-sm text-slate-600">
            {userName}
          </span>
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/login" })}
            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            Sair
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="rounded-md p-2 text-slate-700 hover:bg-slate-100 focus:outline-none"
          aria-label="Abrir menu"
        >
          <svg
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            {isOpen ? (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            ) : (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            )}
          </svg>
        </button>
      </div>

      {isOpen && (
        <div className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white p-4 shadow-lg md:hidden">
          <nav className="flex flex-col gap-2">
            {visibleNavItems.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className={`rounded-md px-3 py-2 text-sm font-medium ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <Link
              href="/leads/new"
              onClick={() => setIsOpen(false)}
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                isNewLead
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
              }`}
            >
              + Novo Cliente
            </Link>

            {isAdmin && (
              <Link
                href="/catalogo-orcamento"
                onClick={() => setIsOpen(false)}
                className={`rounded-md px-3 py-2 text-sm font-medium ${
                  isCatalog
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                }`}
              >
                Catálogo
              </Link>
            )}

            {userName && (
              <div className="mt-2 border-t border-slate-200 pt-3 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-600 truncate max-w-[12rem]">
                  {userName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    void signOut({ callbackUrl: "/login" });
                  }}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Sair
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
