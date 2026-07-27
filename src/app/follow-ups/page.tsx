"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type FollowUpItem = {
  id: string;
  description: string;
  dueDate: string;
  completed: boolean;
  deal: {
    id: string;
    title: string;
    stage: string;
    lead: {
      id: string;
      name: string;
      phone: string;
    };
  };
};

const STAGE_LABELS: Record<string, string> = {
  NEW: "Novo",
  BUDGETING: "Em Orçamento",
  NEGOTIATION: "Em Negociação",
  WON: "Ganho",
  LOST: "Perdido",
};

function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

function formatDueDate(dueDate: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(dueDate));
}

function isOverdue(dueDate: string) {
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const dueStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(dueDate));

  return dueStr < todayStr;
}

export default function FollowUpsPage() {
  const [items, setItems] = useState<FollowUpItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completingIds, setCompletingIds] = useState<Set<string>>(new Set());
  const hasLoadedRef = useRef(false);

  const loadQueue = useCallback(async () => {
    setError(null);
    if (!hasLoadedRef.current) {
      setInitialLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const response = await fetch("/api/follow-ups/today");
      if (!response.ok) {
        throw new Error("Não foi possível carregar a fila do dia.");
      }

      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida da fila do dia.");
      }

      setItems(data as FollowUpItem[]);
      hasLoadedRef.current = true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro inesperado ao carregar a fila."
      );
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function handleComplete(id: string) {
    setCompletingIds((prev) => new Set(prev).add(id));
    setError(null);

    try {
      const response = await fetch(`/api/follow-ups/${id}/complete`, {
        method: "PATCH",
      });

      if (!response.ok) {
        throw new Error("Não foi possível concluir a atividade.");
      }

      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao concluir a atividade."
      );
    } finally {
      setCompletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Fila do dia
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Follow-ups pendentes para hoje e atrasados, em ordem de prioridade.
          </p>
        </div>
        {refreshing && (
          <p className="text-xs font-medium text-slate-500">Atualizando...</p>
        )}
      </div>

      {initialLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando fila do dia...
        </div>
      )}

      {!initialLoading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!initialLoading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <p className="text-base font-medium text-slate-800">
            Nenhuma pendência para hoje
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Quando houver follow-ups vencidos ou do dia, eles aparecerão aqui.
          </p>
        </div>
      )}

      {!initialLoading && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => {
            const overdue = isOverdue(item.dueDate);
            const completing = completingIds.has(item.id);
            const stageLabel =
              STAGE_LABELS[item.deal.stage] ?? item.deal.stage;
            const leadName = item.deal.lead?.name ?? "Lead sem nome";
            const leadPhone = item.deal.lead?.phone ?? "-";

            return (
              <li
                key={item.id}
                className={`rounded-xl border bg-white p-4 shadow-sm sm:p-5 ${
                  overdue
                    ? "border-amber-300 ring-1 ring-amber-100"
                    : "border-slate-200"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div>
                      <p className="truncate text-base font-semibold text-slate-900">
                        {leadName}
                      </p>
                      <p className="font-mono text-sm text-slate-600">
                        {formatPhone(leadPhone)}
                      </p>
                    </div>

                    <div className="text-sm text-slate-700">
                      <p className="font-medium">{item.deal.title}</p>
                      <p className="text-slate-500">
                        Estágio:{" "}
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                          {stageLabel}
                        </span>
                      </p>
                    </div>

                    <p className="text-sm text-slate-500">{item.description}</p>

                    <p
                      className={`text-sm font-medium ${
                        overdue ? "text-amber-700" : "text-slate-600"
                      }`}
                    >
                      Vencimento: {formatDueDate(item.dueDate)}
                      {overdue ? " · Atrasado" : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={completing}
                    onClick={() => void handleComplete(item.id)}
                    className="inline-flex shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {completing ? "Concluindo..." : "Concluir"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
