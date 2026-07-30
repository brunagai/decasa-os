"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const NAV_ITEMS = [
  { href: "/follow-ups", label: "Fila do dia" },
  { href: "/deals", label: "Funil" },
  { href: "/messages", label: "Mensagens" },
  { href: "/reports", label: "Relatórios" },
  { href: "/settings", label: "Configurações" },
];

type AppNavProps = {
  userName?: string | null;
};

export function AppNav({ userName }: AppNavProps) {
  const pathname = usePathname();
  const isLogin = pathname === "/login" || pathname.startsWith("/login/");
  const isNewLead =
    pathname === "/leads/new" || pathname.startsWith("/leads/new/");

  if (isLogin) {
    return null;
  }

  return (
    <div className="flex items-center gap-3">
      <nav className="flex items-center gap-1 text-sm">
        {NAV_ITEMS.map((item) => {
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
      </nav>

      {userName && (
        <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
          <span className="hidden max-w-[10rem] truncate text-sm text-slate-600 sm:inline">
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
    </div>
  );
}
