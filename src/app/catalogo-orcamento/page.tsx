"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type CatalogItem = {
  id: string;
  description: string;
  unitPrice: number;
};

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

function formatMoney(value: number) {
  return currencyFormatter.format(value);
}

export default function BudgetCatalogPage() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [description, setDescription] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/budget-catalog");
      if (!response.ok) {
        throw new Error("Não foi possível carregar o catálogo.");
      }
      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida do catálogo.");
      }
      setItems(data as CatalogItem[]);
    } catch (err) {
      setItems([]);
      setError(
        err instanceof Error ? err.message : "Erro ao carregar o catálogo."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  function startEdit(item: CatalogItem) {
    setEditingId(item.id);
    setDescription(item.description);
    setUnitPrice(item.unitPrice.toFixed(2));
    setFormError(null);
  }

  function resetForm() {
    setEditingId(null);
    setDescription("");
    setUnitPrice("");
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const price = Number(unitPrice.replace(",", "."));
    if (!description.trim()) {
      setFormError("Descrição obrigatória.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setFormError("Informe um preço unitário válido.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/budget-catalog/${editingId}` : "/api/budget-catalog",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: description.trim(),
            unitPrice: price,
          }),
        }
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível salvar o item.");
      }
      resetForm();
      await loadItems();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro inesperado ao salvar."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm("Remover este item do catálogo?");
    if (!confirmed) return;

    setFormError(null);
    try {
      const response = await fetch(`/api/budget-catalog/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Não foi possível remover o item.");
      }
      if (editingId === id) resetForm();
      await loadItems();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro inesperado ao remover."
      );
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Catálogo de orçamento
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Itens pré-descritos usados em Funil → Orçamentos. Adicione, edite ou
          remova conforme a tabela de preços da loja.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-semibold text-slate-900">
          {editingId ? "Editar item" : "Novo item"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Descrição
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
              placeholder="Ex.: Porta de abrir alumínio (0,90x2,10m)"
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
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
              required
            />
          </div>
        </div>
        {formError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving
              ? "Salvando..."
              : editingId
                ? "Salvar alterações"
                : "Adicionar item"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando catálogo...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadItems()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !error && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {items.length === 0 ? (
            <li className="px-5 py-8 text-center text-sm text-slate-500">
              Nenhum item no catálogo.
            </li>
          ) : (
            items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {item.description}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {formatMoney(item.unitPrice)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="rounded-md border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remover
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
