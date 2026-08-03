"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { z } from "zod";

type BudgetStatus = "DRAFT" | "SENT" | "APPROVED" | "REJECTED";

type BudgetItem = {
  description: string;
  quantity: number;
  unitPrice: number;
};

type Budget = {
  id: string;
  dealId: string;
  version: number;
  totalValue: string | number;
  items: unknown;
  status: BudgetStatus;
  createdAt: string;
};

type FormItem = {
  key: string;
  catalogIndex: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

const STATUS_LABELS: Record<BudgetStatus, string> = {
  DRAFT: "Rascunho",
  SENT: "Enviado",
  APPROVED: "Aprovado",
  REJECTED: "Rejeitado",
};

/** Catálogo de itens comuns de esquadrias com valores de referência de mercado (BRL). */
const BUDGET_CATALOG: Array<{ description: string; unitPrice: number }> = [
  { description: "Janela de correr 2 folhas (1,20x1,20m)", unitPrice: 980 },
  { description: "Janela de correr 2 folhas (1,50x1,20m)", unitPrice: 1180 },
  { description: "Janela de correr 4 folhas (2,00x1,20m)", unitPrice: 1850 },
  { description: "Janela maxim-ar (0,60x0,60m)", unitPrice: 420 },
  { description: "Janela maxim-ar (0,80x0,80m)", unitPrice: 560 },
  { description: "Janela basculante (0,80x0,50m)", unitPrice: 480 },
  { description: "Janela projetante (1,00x1,00m)", unitPrice: 720 },
  { description: "Janela fixa com vidro (1,00x1,00m)", unitPrice: 580 },
  { description: "Veneziana de alumínio (1,20x1,20m)", unitPrice: 890 },
  { description: "Veneziana de alumínio (1,50x1,20m)", unitPrice: 1050 },
  { description: "Porta de abrir alumínio (0,80x2,10m)", unitPrice: 1650 },
  { description: "Porta de abrir alumínio (0,90x2,10m)", unitPrice: 1850 },
  { description: "Porta de giro com vidro (0,90x2,10m)", unitPrice: 2100 },
  { description: "Porta de correr 2 folhas (1,50x2,10m)", unitPrice: 2400 },
  { description: "Porta de correr 4 folhas (2,40x2,10m)", unitPrice: 3800 },
  { description: "Porta pivotante de alumínio (1,00x2,20m)", unitPrice: 3200 },
  { description: "Porta balcão 2 folhas (1,80x2,10m)", unitPrice: 2900 },
  { description: "Porta balcão 4 folhas (2,80x2,10m)", unitPrice: 4200 },
  { description: "Porta social com bandeira (0,90x2,40m)", unitPrice: 2450 },
  { description: "Porta de enrolar alumínio (2,50x2,50m)", unitPrice: 4500 },
  { description: "Porta de enrolar alumínio (3,00x3,00m)", unitPrice: 5800 },
  { description: "Box de banheiro 2 folhas (1,20x1,90m)", unitPrice: 980 },
  { description: "Box de banheiro de canto (0,90x0,90x1,90m)", unitPrice: 1250 },
  { description: "Persiana de alumínio (1,20x1,50m)", unitPrice: 650 },
  { description: "Guarda-corpo de alumínio (por metro linear)", unitPrice: 350 },
  { description: "Peitoril de alumínio (por metro linear)", unitPrice: 85 },
  { description: "Pingadeira de alumínio (por metro linear)", unitPrice: 55 },
  { description: "Tela mosquiteira (por m²)", unitPrice: 95 },
  { description: "Vidro temperado 8mm (por m²)", unitPrice: 280 },
  { description: "Vidro laminado 8mm (por m²)", unitPrice: 360 },
  { description: "Fechadura multiponto para porta de alumínio", unitPrice: 320 },
  { description: "Maçaneta para porta de alumínio", unitPrice: 95 },
  { description: "Dobradiça para porta de alumínio (par)", unitPrice: 65 },
  { description: "Trilho inferior para porta de correr (por metro)", unitPrice: 75 },
  { description: "Kit roldanas para porta de correr", unitPrice: 140 },
];

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const budgetItemSchema = z.object({
  description: z.string().trim().min(1, "Descrição obrigatória"),
  quantity: z.number().positive("Quantidade deve ser maior que 0"),
  unitPrice: z.number().nonnegative("Preço unitário não pode ser negativo"),
});

const createBudgetFormSchema = z.object({
  items: z
    .array(budgetItemSchema)
    .min(1, "Inclua pelo menos um item no orçamento"),
});

function formatMoney(value: string | number | null | undefined) {
  if (value == null || value === "") return "Sem valor";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "Sem valor";
  return currencyFormatter.format(numeric);
}

function parseBudgetItems(raw: unknown): BudgetItem[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    const description =
      typeof item.description === "string" ? item.description : "";
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    if (!description || !Number.isFinite(quantity) || !Number.isFinite(unitPrice)) {
      return [];
    }
    return [{ description, quantity, unitPrice }];
  });
}

function createEmptyItem(): FormItem {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    catalogIndex: "",
    description: "",
    quantity: "1",
    unitPrice: "0",
  };
}

export default function DealBudgetsPage() {
  const params = useParams<{ dealId: string }>();
  const dealId = typeof params.dealId === "string" ? params.dealId : "";

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formItems, setFormItems] = useState<FormItem[]>([createEmptyItem()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadBudgets = useCallback(async () => {
    if (!dealId) {
      setError("Negociação inválida.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/deals/${dealId}/budgets`);
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Negociação não encontrada.");
        }
        throw new Error("Não foi possível carregar os orçamentos.");
      }

      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida dos orçamentos.");
      }

      setBudgets(data as Budget[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar orçamentos."
      );
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    void loadBudgets();
  }, [loadBudgets]);

  const computedTotal = useMemo(() => {
    return formItems.reduce((sum, item) => {
      const quantity = Number(item.quantity.replace(",", "."));
      const unitPrice = Number(item.unitPrice.replace(",", "."));
      if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return sum;
      return sum + quantity * unitPrice;
    }, 0);
  }, [formItems]);

  function updateFormItem(
    key: string,
    field: keyof Omit<FormItem, "key">,
    value: string
  ) {
    setFormItems((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        if (field === "description") {
          return { ...item, description: value, catalogIndex: "" };
        }
        return { ...item, [field]: value };
      })
    );
  }

  function applyCatalogItem(key: string, catalogIndex: string) {
    if (catalogIndex === "") {
      setFormItems((prev) =>
        prev.map((item) =>
          item.key === key ? { ...item, catalogIndex: "" } : item
        )
      );
      return;
    }
    const catalogItem = BUDGET_CATALOG[Number(catalogIndex)];
    if (!catalogItem) return;
    setFormItems((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              catalogIndex,
              description: catalogItem.description,
              unitPrice: catalogItem.unitPrice.toFixed(2),
            }
          : item
      )
    );
  }

  function removeFormItem(key: string) {
    setFormItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item.key !== key);
    });
  }

  function resetForm() {
    setFormItems([createEmptyItem()]);
    setFormError(null);
  }

  async function handleCreateBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsedItems = formItems.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity.replace(",", ".")),
      unitPrice: Number(item.unitPrice.replace(",", ".")),
    }));

    const parsed = createBudgetFormSchema.safeParse({ items: parsedItems });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setFormError(firstIssue?.message ?? "Dados do formulário inválidos.");
      return;
    }

    const totalValue = parsed.data.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    );

    setSubmitting(true);

    try {
      const response = await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId,
          totalValue,
          items: parsed.data.items,
        }),
      });

      if (!response.ok) {
        throw new Error("Não foi possível criar a nova versão do orçamento.");
      }

      setFormOpen(false);
      resetForm();
      await loadBudgets();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao criar orçamento."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/deals"
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            ← Voltar ao funil
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Orçamentos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Versões de orçamento desta negociação.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((open) => !open);
            setFormError(null);
          }}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          {formOpen ? "Fechar formulário" : "Nova versão"}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleCreateBudget}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Criar nova versão
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              O total é calculado automaticamente a partir dos itens.
            </p>
          </div>

          <div className="space-y-3">
            {formItems.map((item, index) => (
              <div
                key={item.key}
                className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-[1fr_6rem_8rem_auto]"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Item da lista (opcional)
                  </label>
                  <select
                    value={item.catalogIndex}
                    onChange={(e) => applyCatalogItem(item.key, e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                  >
                    <option value="">Escolher item pré-descrito…</option>
                    {BUDGET_CATALOG.map((catalogItem, catalogIndex) => (
                      <option
                        key={catalogItem.description}
                        value={String(catalogIndex)}
                      >
                        {catalogItem.description} —{" "}
                        {formatMoney(catalogItem.unitPrice)}
                      </option>
                    ))}
                  </select>
                  <label className="mt-2 block text-xs font-medium text-slate-600">
                    Descrição {index + 1}
                  </label>
                  <input
                    value={item.description}
                    onChange={(e) =>
                      updateFormItem(item.key, "description", e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                    placeholder="Ex.: Janela de alumínio 1,20x1,50"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Qtd
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={item.quantity}
                    onChange={(e) =>
                      updateFormItem(item.key, "quantity", e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Preço unit.
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateFormItem(item.key, "unitPrice", e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                    required
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => removeFormItem(item.key)}
                    disabled={formItems.length <= 1}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setFormItems((prev) => [...prev, createEmptyItem()])}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              + Adicionar item
            </button>
            <p className="text-sm font-semibold text-slate-900">
              Total: {formatMoney(computedTotal)}
            </p>
          </div>

          {formError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Salvando..." : "Salvar nova versão"}
          </button>
        </form>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando orçamentos...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadBudgets()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !error && budgets.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <p className="text-base font-medium text-slate-800">
            Nenhum orçamento ainda
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Crie a primeira versão para esta negociação.
          </p>
        </div>
      )}

      {!loading && !error && budgets.length > 0 && (
        <ul className="space-y-4">
          {budgets.map((budget) => {
            const items = parseBudgetItems(budget.items);
            const statusLabel =
              STATUS_LABELS[budget.status] ?? budget.status;

            return (
              <li
                key={budget.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-base font-semibold text-slate-900">
                      Versão {budget.version}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Status:{" "}
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                        {statusLabel}
                      </span>
                    </p>
                  </div>
                  <p className="text-lg font-semibold text-slate-900">
                    {formatMoney(budget.totalValue)}
                  </p>
                </div>

                {items.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Sem itens detalhados nesta versão.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                          <th className="py-2 pr-4 font-medium">Descrição</th>
                          <th className="py-2 pr-4 font-medium">Qtd</th>
                          <th className="py-2 pr-4 font-medium">Unitário</th>
                          <th className="py-2 font-medium">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, index) => (
                          <tr
                            key={`${budget.id}-${index}`}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="py-2 pr-4 text-slate-800">
                              {item.description}
                            </td>
                            <td className="py-2 pr-4 text-slate-600">
                              {item.quantity}
                            </td>
                            <td className="py-2 pr-4 text-slate-600">
                              {formatMoney(item.unitPrice)}
                            </td>
                            <td className="py-2 font-medium text-slate-800">
                              {formatMoney(item.quantity * item.unitPrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
