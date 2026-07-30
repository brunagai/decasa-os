"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filterDealsBySearch } from "@/lib/dealSearch";

type DealStage = "NEW" | "BUDGETING" | "NEGOTIATION" | "WON" | "LOST";

type DealItem = {
  id: string;
  title: string;
  stage: DealStage;
  estimatedValue: string | number | null;
  probability: number;
  lead: {
    id: string;
    name: string;
    phone: string;
    instagram?: string | null;
    email?: string | null;
  };
  user: {
    id: string;
    name: string;
  };
};

const STAGES: { key: DealStage; label: string }[] = [
  { key: "NEW", label: "Novo" },
  { key: "BUDGETING", label: "Em Orçamento" },
  { key: "NEGOTIATION", label: "Em Negociação" },
  { key: "WON", label: "Ganho" },
  { key: "LOST", label: "Perdido" },
];

const STAGE_ORDER = STAGES.map((stage) => stage.key);
const STAGE_SET = new Set<string>(STAGE_ORDER);

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

function formatEstimatedValue(value: DealItem["estimatedValue"]) {
  if (value == null || value === "") return "Sem valor";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "Sem valor";
  return currencyFormatter.format(numeric);
}

function adjacentStage(
  current: DealStage,
  direction: -1 | 1
): DealStage | null {
  const index = STAGE_ORDER.indexOf(current);
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= STAGE_ORDER.length) return null;
  return STAGE_ORDER[nextIndex];
}

function isDealItem(value: unknown): value is DealItem {
  if (!value || typeof value !== "object") return false;
  const deal = value as Partial<DealItem>;
  return (
    typeof deal.id === "string" &&
    typeof deal.title === "string" &&
    typeof deal.stage === "string" &&
    STAGE_SET.has(deal.stage) &&
    !!deal.lead &&
    typeof deal.lead === "object" &&
    !!deal.user &&
    typeof deal.user === "object"
  );
}

export default function DealsPage() {
  const [deals, setDeals] = useState<DealItem[]>([]);
  const [search, setSearch] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(new Set());
  const hasLoadedRef = useRef(false);

  const loadDeals = useCallback(async () => {
    setError(null);
    if (!hasLoadedRef.current) {
      setInitialLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const response = await fetch("/api/deals");
      if (!response.ok) {
        throw new Error("Não foi possível carregar o funil de vendas.");
      }

      const data: unknown = await response.json();
      if (!Array.isArray(data) || !data.every(isDealItem)) {
        throw new Error("Resposta inválida do funil de vendas.");
      }

      setDeals(data);
      hasLoadedRef.current = true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar o funil."
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDeals();
  }, [loadDeals]);

  const filteredDeals = useMemo(
    () => filterDealsBySearch(deals, search),
    [deals, search]
  );

  const dealsByStage = useMemo(() => {
    const grouped: Record<DealStage, DealItem[]> = {
      NEW: [],
      BUDGETING: [],
      NEGOTIATION: [],
      WON: [],
      LOST: [],
    };

    for (const deal of filteredDeals) {
      if (grouped[deal.stage]) {
        grouped[deal.stage].push(deal);
      }
    }

    return grouped;
  }, [filteredDeals]);

  async function moveDeal(dealId: string, direction: -1 | 1) {
    const current = deals.find((deal) => deal.id === dealId);
    if (!current) return;

    const nextStage = adjacentStage(current.stage, direction);
    if (!nextStage) return;

    const previousStage = current.stage;

    setDeals((prev) =>
      prev.map((deal) =>
        deal.id === dealId ? { ...deal, stage: nextStage } : deal
      )
    );
    setUpdatingIds((prev) => new Set(prev).add(dealId));
    setError(null);

    try {
      const response = await fetch(`/api/deals/${dealId}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: nextStage }),
      });

      if (!response.ok) {
        throw new Error("Não foi possível atualizar o estágio do negócio.");
      }

      const updated: unknown = await response.json();
      if (!isDealItem(updated)) {
        throw new Error("Resposta inválida ao atualizar o estágio.");
      }

      setDeals((prev) =>
        prev.map((deal) => (deal.id === dealId ? updated : deal))
      );
    } catch (err) {
      setDeals((prev) =>
        prev.map((deal) =>
          deal.id === dealId ? { ...deal, stage: previousStage } : deal
        )
      );
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao atualizar o estágio."
      );
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev);
        next.delete(dealId);
        return next;
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Funil de vendas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Negociações organizadas por estágio. Use as setas para avançar ou
            retroceder no funil.
          </p>
        </div>
        {refreshing && (
          <p className="text-xs font-medium text-slate-500">Atualizando...</p>
        )}
      </div>

      {!initialLoading && (
        <div className="max-w-md">
          <label htmlFor="deal-search" className="sr-only">
            Buscar cliente por nome ou telefone
          </label>
          <input
            id="deal-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou telefone..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
          />
          {search.trim() && (
            <p className="mt-1 text-xs text-slate-500">
              {filteredDeals.length === 0
                ? "Nenhuma negociação encontrada."
                : `${filteredDeals.length} negociação(ões) encontrada(s).`}
            </p>
          )}
        </div>
      )}
      {initialLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando funil...
        </div>
      )}

      {!initialLoading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadDeals()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!initialLoading && (!error || deals.length > 0) && (
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-4">
            {STAGES.map((stage) => {
              const columnDeals = dealsByStage[stage.key];

              return (
                <section
                  key={stage.key}
                  className="flex w-72 shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-100/70"
                >
                  <header className="flex items-center justify-between border-b border-slate-200 px-3 py-3">
                    <h2 className="text-sm font-semibold text-slate-800">
                      {stage.label}
                    </h2>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600">
                      {columnDeals.length}
                    </span>
                  </header>

                  <div className="flex flex-1 flex-col gap-3 p-3">
                    {columnDeals.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-300 bg-white/70 px-3 py-6 text-center text-xs text-slate-500">
                        Nenhum negócio neste estágio
                      </p>
                    ) : (
                      columnDeals.map((deal) => {
                        const updating = updatingIds.has(deal.id);
                        const canGoBack = adjacentStage(deal.stage, -1) != null;
                        const canGoForward =
                          adjacentStage(deal.stage, 1) != null;
                        const leadName = deal.lead?.name ?? "Cliente sem nome";
                        const ownerName = deal.user?.name ?? "Sem responsável";

                        return (
                          <article
                            key={deal.id}
                            className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
                          >
                            <Link
                              href={`/deals/${deal.id}`}
                              className="truncate text-sm font-semibold text-slate-900 hover:underline"
                            >
                              {leadName}
                            </Link>
                            <p className="mt-1 text-sm font-medium text-slate-700">
                              {formatEstimatedValue(deal.estimatedValue)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Resp.: {ownerName}
                            </p>
                            <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                              {deal.title}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <Link
                                href={`/deals/${deal.id}`}
                                className="text-xs font-medium text-slate-700 underline-offset-2 hover:underline"
                              >
                                Detalhes
                              </Link>
                              <Link
                                href={`/deals/${deal.id}/budgets`}
                                className="text-xs font-medium text-slate-700 underline-offset-2 hover:underline"
                              >
                                Orçamentos
                              </Link>

                              {deal.lead?.phone && (
                                  <a
                                  href={`https://wa.me/${deal.lead.phone.replace(/\D/g, "")}?text=Olá%20%2C%20${encodeURIComponent(deal.lead.name)},%20passando%20para%20falar%20sobre%20o%20seu%20atendimento%20no%20DeCasa!`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-medium text-green-600 underline-offset-2 hover:underline"
                                >
                                  WhatsApp
                                </a>
                              )}
                              {deal.lead?.instagram && (
                                <a
                                  href={`https://instagram.com/${deal.lead.instagram.replace(/^@/, "")}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-medium text-pink-600 underline-offset-2 hover:underline"
                                >
                                  Instagram
                                </a>
                              )}

                                {deal.lead?.email && (
                                <a
                                  href={`mailto:${deal.lead.email}?subject=Atendimento%20DeCasa%20OS&body=Olá%20${encodeURIComponent(deal.lead.name)},%20passando%20para%20falar%20sobre%20o%20seu%20atendimento.`}
                                  className="text-xs font-medium text-blue-600 underline-offset-2 hover:underline"
                                >
                                  E-mail
                                </a>
                            )}
                          </div>

                            <div className="mt-3 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                disabled={!canGoBack || updating}
                                onClick={() => void moveDeal(deal.id, -1)}
                                className="rounded-md border border-slate-300 px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Retroceder estágio"
                              >
                                ←
                              </button>
                              <span className="text-[11px] text-slate-400">
                                {updating ? "Salvando..." : "Mover"}
                              </span>
                              <button
                                type="button"
                                disabled={!canGoForward || updating}
                                onClick={() => void moveDeal(deal.id, 1)}
                                className="rounded-md border border-slate-300 px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Avançar estágio"
                              >
                                →
                              </button>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
