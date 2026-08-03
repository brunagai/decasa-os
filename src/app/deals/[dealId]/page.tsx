"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

type DealStage = "NEW" | "BUDGETING" | "NEGOTIATION" | "WON" | "LOST";
type LeadChannel =
  | "WHATSAPP"
  | "INSTAGRAM"
  | "GOOGLE"
  | "REFERRAL"
  | "OTHER";
type MessageDirection = "INBOUND" | "OUTBOUND";

type DealDetails = {
  id: string;
  title: string;
  stage: DealStage;
  estimatedValue: string | number | null;
  probability: number;
  deletedAt: string | null;
  lead: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    channel: LeadChannel;
  };
  user: {
    id: string;
    name: string;
    email: string;
  };
  budgets: Array<{
    id: string;
    version: number;
    totalValue: string | number;
    status: string;
  }>;
  messages: Array<{
    id: string;
    content: string;
    direction: MessageDirection;
    intent: string | null;
    extractedData: unknown;
    createdAt: string;
  }>;
};

const STAGE_LABELS: Record<DealStage, string> = {
  NEW: "Novo",
  BUDGETING: "Em Orçamento",
  NEGOTIATION: "Em Negociação",
  WON: "Ganho",
  LOST: "Perdido",
};

const CHANNEL_LABELS: Record<LeadChannel, string> = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  GOOGLE: "Google",
  REFERRAL: "Indicação",
  OTHER: "Outro",
};

const INTENT_LABELS: Record<string, string> = {
  NEW_BUDGET: "Novo orçamento",
  SUPPORT: "Suporte",
  GENERAL_INQUIRY: "Dúvida geral",
  CLOSING: "Fechamento",
  UNKNOWN: "Indefinido",
};

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatMoney(value: string | number | null | undefined) {
  if (value == null || value === "") return "Sem valor";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "Sem valor";
  return currencyFormatter.format(numeric);
}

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

function formatExtractedData(data: unknown): string | null {
  if (data == null) return null;
  if (typeof data !== "object" || Array.isArray(data)) {
    try {
      return JSON.stringify(data);
    } catch {
      return null;
    }
  }

  const entries = Object.entries(data as Record<string, unknown>).filter(
    ([, value]) => value != null && value !== ""
  );
  if (entries.length === 0) return null;

  return entries
    .map(([key, value]) => {
      if (typeof value === "object") {
        try {
          return `${key}: ${JSON.stringify(value)}`;
        } catch {
          return `${key}: [objeto]`;
        }
      }
      return `${key}: ${String(value)}`;
    })
    .join(" · ");
}

export default function DealDetailsPage() {
  const params = useParams<{ dealId: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const dealId = typeof params.dealId === "string" ? params.dealId : "";

  const [deal, setDeal] = useState<DealDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [editingClient, setEditingClient] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [clientSaveError, setClientSaveError] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);

  const [editingValue, setEditingValue] = useState(false);
  const [editValue, setEditValue] = useState("");
  const [valueSaveError, setValueSaveError] = useState<string | null>(null);
  const [savingValue, setSavingValue] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const loadDeal = useCallback(async () => {
    if (!dealId) {
      setNotFound(true);
      setError("Negociação inválida.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const response = await fetch(`/api/deals/${dealId}`);
      if (response.status === 404) {
        setNotFound(true);
        setDeal(null);
        setError("Negociação não encontrada.");
        return;
      }
      if (!response.ok) {
        throw new Error("Não foi possível carregar os detalhes da negociação.");
      }

      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("id" in data)) {
        throw new Error("Resposta inválida dos detalhes da negociação.");
      }

      setDeal(data as DealDetails);
    } catch (err) {
      setDeal(null);
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar a negociação."
      );
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    void loadDeal();
  }, [loadDeal]);

  function startEditClient() {
    if (!deal?.lead) return;
    setEditName(deal.lead.name ?? "");
    setEditPhone(deal.lead.phone ?? "");
    setClientSaveError(null);
    setEditingClient(true);
  }

  function cancelEditClient() {
    setEditingClient(false);
    setClientSaveError(null);
  }

  function startEditValue() {
    if (!deal) return;
    const latestBudget = deal.budgets?.[0]?.totalValue;
    const current =
      latestBudget != null && latestBudget !== ""
        ? latestBudget
        : deal.estimatedValue;
    const numeric =
      current == null || current === ""
        ? ""
        : String(typeof current === "number" ? current : Number(current) || "");
    setEditValue(numeric === "NaN" ? "" : numeric);
    setValueSaveError(null);
    setEditingValue(true);
  }

  function cancelEditValue() {
    setEditingValue(false);
    setValueSaveError(null);
  }

  async function handleSaveValue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deal) return;

    const raw = editValue.trim().replace(",", ".");
    let estimatedValue: number | null = null;

    if (raw !== "") {
      const numeric = Number(raw);
      if (!Number.isFinite(numeric) || numeric < 0) {
        setValueSaveError("Informe um valor em reais maior ou igual a zero.");
        return;
      }
      estimatedValue = numeric;
    }

    setSavingValue(true);
    setValueSaveError(null);

    try {
      const response = await fetch(`/api/deals/${deal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estimatedValue }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível salvar o valor.");
      }

      const updated = (await response.json()) as {
        estimatedValue: string | number | null;
      };

      setDeal((prev) =>
        prev ? { ...prev, estimatedValue: updated.estimatedValue } : prev
      );
      setEditingValue(false);
    } catch (err) {
      setValueSaveError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar o valor."
      );
    } finally {
      setSavingValue(false);
    }
  }

  async function handleDeleteCase() {
    if (!deal) return;
    const confirmed = window.confirm(
      "Excluir este caso? Ele sai do funil e da fila, mas continua visível em Relatórios → Deletados."
    );
    if (!confirmed) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/deals/${deal.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível excluir o caso.");
      }
      router.replace("/deals");
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao excluir o caso."
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleRestoreCase() {
    if (!deal) return;

    setRestoring(true);
    setRestoreError(null);

    try {
      const response = await fetch(`/api/deals/${deal.id}`, {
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
      await loadDeal();
      router.refresh();
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao restaurar o caso."
      );
    } finally {
      setRestoring(false);
    }
  }

  async function handleSaveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deal?.lead?.id) return;

    const name = editName.trim();
    const phoneDigits = editPhone.replace(/\D/g, "");

    if (!name) {
      setClientSaveError("Informe o nome do cliente.");
      return;
    }
    if (phoneDigits.length < 8) {
      setClientSaveError("Telefone deve ter pelo menos 8 dígitos.");
      return;
    }

    setSavingClient(true);
    setClientSaveError(null);

    try {
      const response = await fetch(`/api/leads/${deal.lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: editPhone }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error || "Não foi possível salvar os dados do cliente."
        );
      }

      const updated = (await response.json()) as DealDetails["lead"];
      setDeal((prev) =>
        prev
          ? {
              ...prev,
              lead: {
                ...prev.lead,
                name: updated.name,
                phone: updated.phone,
              },
            }
          : prev
      );
      setEditingClient(false);
    } catch (err) {
      setClientSaveError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao salvar o cliente."
      );
    } finally {
      setSavingClient(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/deals"
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            ← Voltar ao funil
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Detalhes da negociação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cliente, estágio e histórico de conversas com intenções da IA.
          </p>
        </div>

        {dealId && (
          <Link
            href={`/deals/${dealId}/budgets`}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Ver orçamentos
          </Link>
        )}
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando detalhes...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          {!notFound && (
            <button
              type="button"
              onClick={() => void loadDeal()}
              className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
            >
              Tentar de novo
            </button>
          )}
          {notFound && (
            <Link
              href="/deals"
              className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Ir para o funil
            </Link>
          )}
        </div>
      )}

      {!loading && !error && deal && (
        <>
          {deal.deletedAt && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-amber-900">
                Este caso está deletado e fora do funil.
              </p>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void handleRestoreCase()}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {restoring ? "Restaurando..." : "Restaurar no funil"}
              </button>
            </div>
          )}
          {restoreError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {restoreError}
            </div>
          )}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Cliente
                  </h2>
                  {!editingClient && !deal.deletedAt && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={startEditClient}
                        className="text-sm font-medium text-slate-700 underline-offset-2 hover:underline"
                      >
                        Editar
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleDeleteCase()}
                          className="text-sm font-medium text-rose-700 underline-offset-2 hover:underline disabled:opacity-60"
                        >
                          {deleting ? "Excluindo..." : "Excluir"}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {editingClient ? (
                  <form onSubmit={handleSaveClient} className="mt-3 space-y-3">
                    <div>
                      <label
                        htmlFor="client-name"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Nome
                      </label>
                      <input
                        id="client-name"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="client-phone"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Telefone
                      </label>
                      <input
                        id="client-phone"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                        placeholder="(11) 98765-4321"
                        required
                      />
                    </div>
                    {clientSaveError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {clientSaveError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={savingClient}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {savingClient ? "Salvando..." : "Salvar"}
                      </button>
                      <button
                        type="button"
                        disabled={savingClient}
                        onClick={cancelEditClient}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                      >
                        Cancelar
                      </button>
                      {isAdmin && !deal.deletedAt && (
                        <button
                          type="button"
                          disabled={savingClient || deleting}
                          onClick={() => void handleDeleteCase()}
                          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                        >
                          {deleting ? "Excluindo..." : "Excluir"}
                        </button>
                      )}
                    </div>
                    {deleteError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {deleteError}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    <p className="mt-2 text-lg font-semibold text-slate-900">
                      {deal.lead?.name ?? "Cliente sem nome"}
                    </p>
                    <p className="mt-1 font-mono text-sm text-slate-700">
                      {formatPhone(deal.lead?.phone ?? "-")}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Canal:{" "}
                      {CHANNEL_LABELS[deal.lead?.channel] ??
                        deal.lead?.channel ??
                        "-"}
                    </p>
                    {deal.lead?.email && (
                      <p className="mt-1 text-sm text-slate-600">
                        {deal.lead.email}
                      </p>
                    )}
                    {deleteError && (
                      <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {deleteError}
                      </p>
                    )}
                  </>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Negociação
                  </h2>
                  {!editingValue && (
                    <button
                      type="button"
                      onClick={startEditValue}
                      className="text-sm font-medium text-slate-700 underline-offset-2 hover:underline"
                    >
                      Editar valor
                    </button>
                  )}
                </div>
                <p className="mt-2 text-base font-medium text-slate-900">
                  {deal.title}
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  Estágio:{" "}
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                    {STAGE_LABELS[deal.stage] ?? deal.stage}
                  </span>
                </p>
                {editingValue ? (
                  <form onSubmit={handleSaveValue} className="mt-3 space-y-3">
                    <div>
                      <label
                        htmlFor="deal-value"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Valor do negócio (R$)
                      </label>
                      <input
                        id="deal-value"
                        inputMode="decimal"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                        placeholder="Ex.: 4200"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        Esse valor aparece nos Relatórios. Se houver orçamento,
                        o total do orçamento mais recente tem prioridade.
                      </p>
                    </div>
                    {valueSaveError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {valueSaveError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={savingValue}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {savingValue ? "Salvando..." : "Salvar"}
                      </button>
                      <button
                        type="button"
                        disabled={savingValue}
                        onClick={cancelEditValue}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="mt-2 text-sm text-slate-700">
                    Valor:{" "}
                    <span className="font-semibold text-slate-900">
                      {formatMoney(
                        deal.budgets?.[0]?.totalValue ?? deal.estimatedValue
                      )}
                    </span>
                  </p>
                )}
                <p className="mt-2 text-sm text-slate-700">
                  Responsável: {deal.user?.name ?? "Sem responsável"}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  Orçamentos: {deal.budgets?.length ?? 0} versão(ões)
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Histórico de conversas
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Mensagens do WhatsApp com intenção e dados extraídos pela IA.
              </p>
            </div>

            {!deal.messages?.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Nenhuma mensagem registrada para esta negociação.
              </div>
            ) : (
              <ul className="space-y-3">
                {deal.messages.map((message) => {
                  const inbound = message.direction === "INBOUND";
                  const intentLabel = message.intent
                    ? INTENT_LABELS[message.intent] ?? message.intent
                    : null;
                  const extracted = formatExtractedData(message.extractedData);

                  return (
                    <li
                      key={message.id}
                      className={`flex ${inbound ? "justify-start" : "justify-end"}`}
                    >
                      <article
                        className={`max-w-[90%] rounded-2xl border px-4 py-3 shadow-sm sm:max-w-[75%] ${
                          inbound
                            ? "border-slate-200 bg-white"
                            : "border-slate-800 bg-slate-900 text-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={
                              inbound ? "text-slate-500" : "text-slate-300"
                            }
                          >
                            {inbound ? "Cliente" : "Equipe"} ·{" "}
                            {dateTimeFormatter.format(new Date(message.createdAt))}
                          </span>
                          {intentLabel && (
                            <span
                              className={`rounded-full px-2 py-0.5 font-medium ${
                                inbound
                                  ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                  : "bg-white/10 text-amber-100 ring-1 ring-white/20"
                              }`}
                            >
                              {intentLabel}
                              {message.intent ? ` (${message.intent})` : ""}
                            </span>
                          )}
                        </div>

                        <p
                          className={`mt-2 whitespace-pre-wrap text-sm ${
                            inbound ? "text-slate-800" : "text-slate-50"
                          }`}
                        >
                          {message.content}
                        </p>

                        {extracted && (
                          <p
                            className={`mt-3 rounded-lg px-3 py-2 text-xs ${
                              inbound
                                ? "bg-slate-50 text-slate-600"
                                : "bg-white/10 text-slate-200"
                            }`}
                          >
                            <span className="font-semibold">Dados IA: </span>
                            {extracted}
                          </p>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
