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
  catalogId: string;
  catalogQuery: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

type CatalogItem = {
  id: string;
  description: string;
  unitPrice: number;
};

const STATUS_LABELS: Record<BudgetStatus, string> = {
  DRAFT: "Rascunho",
  SENT: "Enviado",
  APPROVED: "Aprovado",
  REJECTED: "Rejeitado",
};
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
    catalogId: "",
    catalogQuery: "",
    description: "",
    quantity: "1",
    unitPrice: "0",
  };
}

export default function DealBudgetsPage() {
  const params = useParams<{ dealId: string }>();
  const dealId = typeof params.dealId === "string" ? params.dealId : "";

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formItems, setFormItems] = useState<FormItem[]>([createEmptyItem()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openCatalogKey, setOpenCatalogKey] = useState<string | null>(null);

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

  const loadCatalog = useCallback(async () => {
    try {
      const response = await fetch("/api/budget-catalog");
      if (!response.ok) return;
      const data: unknown = await response.json();
      if (Array.isArray(data)) {
        setCatalog(data as CatalogItem[]);
      }
    } catch {
      // Catálogo é auxiliar; orçamento ainda pode ser preenchido manualmente.
    }
  }, []);

  useEffect(() => {
    void loadBudgets();
  }, [loadBudgets]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (formOpen) {
      void loadCatalog();
    }
  }, [formOpen, loadCatalog]);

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
          return { ...item, description: value, catalogId: "" };
        }
        if (field === "catalogQuery") {
          return { ...item, catalogQuery: value, catalogId: "" };
        }
        return { ...item, [field]: value };
      })
    );
  }

  function applyCatalogItem(key: string, catalogItem: CatalogItem) {
    setFormItems((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              catalogId: catalogItem.id,
              catalogQuery: catalogItem.description,
              description: catalogItem.description,
              unitPrice: catalogItem.unitPrice.toFixed(2),
            }
          : item
      )
    );
    setOpenCatalogKey(null);
  }

  function filteredCatalog(query: string) {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return catalog;
    return catalog.filter((item) =>
      item.description.toLowerCase().includes(normalized)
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
                    Buscar na lista (opcional)
                  </label>
                  <div className="relative mt-1">
                    <input
                      value={item.catalogQuery}
                      onChange={(e) => {
                        updateFormItem(
                          item.key,
                          "catalogQuery",
                          e.target.value
                        );
                        setOpenCatalogKey(item.key);
                      }}
                      onFocus={() => setOpenCatalogKey(item.key)}
                      onBlur={() => {
                        window.setTimeout(() => {
                          setOpenCatalogKey((current) =>
                            current === item.key ? null : current
                          );
                        }, 150);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                      placeholder="Digite para filtrar, ex.: porta, janela…"
                      autoComplete="off"
                    />
                    {openCatalogKey === item.key && (
                      <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                        {filteredCatalog(item.catalogQuery).length === 0 ? (
                          <li className="px-3 py-2 text-sm text-slate-500">
                            Nenhum item encontrado.
                          </li>
                        ) : (
                          filteredCatalog(item.catalogQuery).map(
                            (catalogItem) => (
                              <li key={catalogItem.id}>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() =>
                                    applyCatalogItem(item.key, catalogItem)
                                  }
                                  className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100"
                                >
                                  <span>{catalogItem.description}</span>
                                  <span className="shrink-0 text-slate-500">
                                    {formatMoney(catalogItem.unitPrice)}
                                  </span>
                                </button>
                              </li>
                            )
                          )
                        )}
                      </ul>
                    )}
                  </div>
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
