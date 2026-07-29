"use client";

import { useSession, signOut } from "next-auth/react";
import packageJson from "../../../package.json";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  SELLER: "Vendedor",
};

const TIME_ZONE = "America/Sao_Paulo";

export default function SettingsPage() {
  const { data: session, status } = useSession();
  const loading = status === "loading";
  const authenticated = status === "authenticated" && !!session?.user;

  const role = session?.user?.role;
  const roleLabel = role ? ROLE_LABELS[role] ?? role : "—";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Perfil da sessão ativa e informações gerais do sistema.
        </p>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando sessão...
        </div>
      )}

      {!loading && !authenticated && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-amber-800">
            Sessão indisponível. Faça login novamente para ver o perfil.
          </p>
        </div>
      )}

      {!loading && authenticated && (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Perfil
            </h2>
            <dl className="mt-4 space-y-3">
              <div>
                <dt className="text-xs font-medium text-slate-500">Nome</dt>
                <dd className="mt-0.5 text-base font-medium text-slate-900">
                  {session.user.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">E-mail</dt>
                <dd className="mt-0.5 text-base text-slate-800">
                  {session.user.email ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Cargo</dt>
                <dd className="mt-0.5">
                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-800">
                    {roleLabel}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Sistema
            </h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Versão do DeCasa OS
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {packageJson.version}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Fuso horário
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {TIME_ZONE}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">
                  Status da sessão
                </dt>
                <dd className="mt-0.5">
                  <span className="inline-flex items-center gap-2 rounded-md bg-emerald-50 px-2 py-0.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Ativa
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Sessão
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Encerre o acesso neste dispositivo. Você precisará entrar novamente
              para usar o DeCasa OS.
            </p>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login" })}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Sair da conta
            </button>
          </section>
        </>
      )}
    </div>
  );
}
