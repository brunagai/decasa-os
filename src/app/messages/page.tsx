"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type MessageDirection = "INBOUND" | "OUTBOUND";

type MessageItem = {
  id: string;
  content: string;
  direction: MessageDirection;
  intent: string | null;
  createdAt: string;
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

const INTENT_LABELS: Record<string, string> = {
  NEW_BUDGET: "Novo orçamento",
  SUPPORT: "Suporte",
  GENERAL_INQUIRY: "Dúvida geral",
  CLOSING: "Fechamento",
  UNKNOWN: "Indefinido",
};

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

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

export default function MessagesPage() {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/messages");
      if (!response.ok) {
        throw new Error("Não foi possível carregar o histórico de mensagens.");
      }

      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida do histórico de mensagens.");
      }

      setMessages(data as MessageItem[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao carregar as mensagens."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Mensagens
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Histórico recente de mensagens do WhatsApp vinculadas às negociações.
        </p>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando mensagens...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadMessages()}
            className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !error && messages.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <p className="text-base font-medium text-slate-800">
            Nenhuma mensagem registrada
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Quando o webhook do WhatsApp receber conversas, elas aparecerão
            aqui.
          </p>
        </div>
      )}

      {!loading && !error && messages.length > 0 && (
        <ul className="space-y-3">
          {messages.map((message) => {
            const inbound = message.direction === "INBOUND";
            const leadName = message.deal?.lead?.name ?? "Cliente sem nome";
            const leadPhone = message.deal?.lead?.phone ?? "-";
            const intentLabel = message.intent
              ? INTENT_LABELS[message.intent] ?? message.intent
              : null;

            return (
              <li
                key={message.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          inbound
                            ? "bg-sky-50 text-sky-800 ring-1 ring-sky-200"
                            : "bg-slate-900 text-white"
                        }`}
                      >
                        {inbound ? "Entrada" : "Saída"}
                      </span>
                      <span className="text-xs text-slate-500">
                        {dateTimeFormatter.format(new Date(message.createdAt))}
                      </span>
                      {intentLabel && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                          {intentLabel}
                          {message.intent ? ` (${message.intent})` : ""}
                        </span>
                      )}
                    </div>

                    <p className="whitespace-pre-wrap text-sm text-slate-800">
                      {message.content}
                    </p>

                    <div className="text-sm text-slate-600">
                      <p className="font-medium text-slate-800">{leadName}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {formatPhone(leadPhone)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {message.deal?.title ?? "Negociação"}
                      </p>
                    </div>
                  </div>

                  {message.deal?.id && (
                    <Link
                      href={`/deals/${message.deal.id}`}
                      className="shrink-0 text-sm font-medium text-slate-700 underline-offset-2 hover:underline"
                    >
                      Ver negociação
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
