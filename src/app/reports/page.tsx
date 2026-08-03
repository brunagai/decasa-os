"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type StageKey = "NEW" | "BUDGETING" | "NEGOTIATION" | "WON" | "LOST";

type DeletedDealItem = {
  id: string;
  title: string;
  leadName: string;
  totalValue: number;
  deletedAt: string;
};

type MetricsPayload = {
  stages: Array<{
    stage: StageKey;
    count: number;
    totalValue: number;
  }>;
  pipelineValue: number;
  activeDeals: number;
  totalDeals: number;
  won: { count: number; totalValue: number };
  lost: { count: number; totalValue: number };
  conversionRate: number;
  followUps: {
    pending: number;
    overdue: number;
    completedToday: number;
  };
  deleted: {
    count: number;
    totalValue: number;
    items: DeletedDealItem[];
  };
};

const STAGE_LABELS: Record<StageKey, string> = {
  NEW: "Novo",
  BUDGETING: "Em Orçamento",
  NEGOTIATION: "Em Negociação",
  WON: "Ganho",
  LOST: "Perdido",
};

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

function formatMoney(value: number) {
  if (!Number.isFinite(value)) return currencyFormatter.format(0);
  return currencyFormatter.format(value);
}

export default function ReportsPage() {
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/metrics");
      if (!response.ok) {
        throw new Error("Não foi possível carregar as métricas.");
      }

      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("stages" in data)) {
        throw new Error("Resposta inválida das métricas.");
      }

      setMetrics(data as MetricsPayload);
    } catch (err) {
      setMetrics(null);
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar o painel."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleRestoreDeal(dealId: string) {
    setRestoringId(dealId);
    setRestoreError(null);
    try {
      const response = await fetch(`/api/deals/${dealId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível restaurar o caso.");
      }
      await loadMetrics();
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao restaurar o caso."
      );
    } finally {
      setRestoringId(null);
    }
  }

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const maxStageCount = Math.max(
    metrics?.stages.reduce((max, stage) => Math.max(max, stage.count), 0) ?? 0,
    metrics?.deleted?.count ?? 0
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Relatórios
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Visão consolidada do funil, pipeline e saúde dos follow-ups.
        </p>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando métricas...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadMetrics()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !error && metrics && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pipeline ativo
              </p>
              <p className="mt-3 text-2xl font-semibold text-slate-900">
                {formatMoney(metrics.pipelineValue)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {metrics.activeDeals} negócio(s) em andamento
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Ganhos
              </p>
              <p className="mt-3 text-2xl font-semibold text-emerald-700">
                {formatMoney(metrics.won.totalValue)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {metrics.won.count} negócio(s) fechado(s)
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Perdidos
              </p>
              <p className="mt-3 text-2xl font-semibold text-rose-700">
                {formatMoney(metrics.lost.totalValue)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {metrics.lost.count} negócio(s) perdido(s)
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Conversão
              </p>
              <p className="mt-3 text-2xl font-semibold text-slate-900">
                {percentFormatter.format(metrics.conversionRate)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Ganhos ÷ (ganhos + perdidos)
              </p>
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">
                Saúde dos follow-ups
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Indicadores do dia em horário de São Paulo.
              </p>

              <dl className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-3 py-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Pendentes hoje
                  </dt>
                  <dd className="mt-1 text-xl font-semibold text-slate-900">
                    {metrics.followUps.pending}
                  </dd>
                </div>
                <div className="rounded-lg bg-amber-50 px-3 py-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-amber-700">
                    Atrasados
                  </dt>
                  <dd className="mt-1 text-xl font-semibold text-amber-800">
                    {metrics.followUps.overdue}
                  </dd>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                    Concluídos hoje
                  </dt>
                  <dd className="mt-1 text-xl font-semibold text-emerald-800">
                    {metrics.followUps.completedToday}
                  </dd>
                </div>
              </dl>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">
                Resumo geral
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Volume total de negociações no CRM.
              </p>
              <p className="mt-6 text-3xl font-semibold text-slate-900">
                {metrics.totalDeals}
              </p>
              <p className="mt-1 text-sm text-slate-500">negócios cadastrados</p>
            </article>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Distribuição por estágio
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Quantidade e valor estimado em cada etapa do funil.
            </p>

            <ul className="mt-6 space-y-4">
              {metrics.stages.map((stage) => {
                const width =
                  maxStageCount > 0
                    ? Math.max((stage.count / maxStageCount) * 100, stage.count > 0 ? 6 : 0)
                    : 0;

                return (
                  <li key={stage.stage}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800">
                        {STAGE_LABELS[stage.stage]}
                      </p>
                      <p className="text-sm text-slate-500">
                        {stage.count} · {formatMoney(stage.totalValue)}
                      </p>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-800 transition-all"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </li>
                );
              })}

              <li>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleted((open) => !open)}
                    className="text-sm font-medium text-slate-800 underline-offset-2 hover:underline"
                  >
                    Deletados
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      {showDeleted ? "(ocultar)" : "(ver lista)"}
                    </span>
                  </button>
                  <p className="text-sm text-slate-500">
                    {metrics.deleted?.count ?? 0} ·{" "}
                    {formatMoney(metrics.deleted?.totalValue ?? 0)}
                  </p>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-rose-700 transition-all"
                    style={{
                      width: `${
                        maxStageCount > 0
                          ? Math.max(
                              ((metrics.deleted?.count ?? 0) / maxStageCount) *
                                100,
                              (metrics.deleted?.count ?? 0) > 0 ? 6 : 0
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>

                {showDeleted && (
                  <ul className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    {restoreError && (
                      <li className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {restoreError}
                      </li>
                    )}
                    {(metrics.deleted?.items?.length ?? 0) === 0 ? (
                      <li className="text-sm text-slate-500">
                        Nenhum caso deletado.
                      </li>
                    ) : (
                      metrics.deleted?.items?.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-800"
                        >
                          <Link
                            href={`/deals/${item.id}`}
                            className="min-w-0 flex-1 hover:underline"
                          >
                            <span>
                              {item.leadName}
                              <span className="ml-2 text-xs text-slate-500">
                                {item.title}
                              </span>
                            </span>
                            <span className="ml-2 text-slate-500">
                              {formatMoney(item.totalValue)}
                            </span>
                          </Link>
                          <button
                            type="button"
                            disabled={restoringId === item.id}
                            onClick={() => void handleRestoreDeal(item.id)}
                            className="shrink-0 text-sm font-medium text-slate-800 underline-offset-2 hover:underline disabled:opacity-60"
                          >
                            {restoringId === item.id
                              ? "Restaurando..."
                              : "Restaurar no funil"}
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
