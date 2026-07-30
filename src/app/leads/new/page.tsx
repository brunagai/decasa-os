"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { z } from "zod";

const CHANNELS = [
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "GOOGLE", label: "Google" },
  { value: "REFERRAL", label: "Indicação" },
  { value: "OTHER", label: "Outro" },
] as const;

const createLeadFormSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do cliente."),
  phone: z
    .string()
    .trim()
    .min(1, "Informe o telefone.")
    .refine((value) => value.replace(/\D/g, "").length >= 8, {
      message: "Telefone deve ter pelo menos 8 dígitos.",
    }),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .optional()
    .or(z.literal("")),
  instagram: z.string().trim().optional().or(z.literal("")),
  channel: z.enum([
    "WHATSAPP",
    "INSTAGRAM",
    "GOOGLE",
    "REFERRAL",
    "OTHER",
  ]),
});

type CreateLeadApiResult = {
  lead: { id: string };
  deal: { id: string };
};

export default function NewLeadPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [instagram, setInstagram] = useState("");
  const [channel, setChannel] =
    useState<(typeof CHANNELS)[number]["value"]>("WHATSAPP");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const userId = session?.user?.id;
  const sessionReady = status !== "loading";
  const canSubmit = useMemo(
    () => sessionReady && !!userId && !submitting,
    [sessionReady, userId, submitting]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!userId) {
      setError("Sessão inválida. Faça login novamente para cadastrar o cliente.");
      return;
    }

    const parsed = createLeadFormSchema.safeParse({
      name,
      phone,
      email,
      instagram,
      channel,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      setError("Revise os campos destacados.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        name: parsed.data.name,
        phone: parsed.data.phone,
        channel: parsed.data.channel,
        userId,
        ...(parsed.data.email
          ? { email: parsed.data.email }
          : {}),
        ...(parsed.data.instagram
          ? { instagram: parsed.data.instagram }
          : {}),
      };

      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível cadastrar o cliente.");
      }

      const result = (await response.json()) as CreateLeadApiResult;
      router.replace(`/deals/${result.deal.id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao cadastrar o cliente."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <Link
          href="/deals"
          className="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          ← Voltar ao funil
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Novo cliente
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Cadastre um cliente e abra automaticamente a negociação inicial.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label
            htmlFor="name"
            className="block text-sm font-medium text-slate-700"
          >
            Nome
          </label>
          <input
            id="name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="Nome do contato"
            required
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="phone"
            className="block text-sm font-medium text-slate-700"
          >
            Telefone
          </label>
          <input
            id="phone"
            name="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="(11) 99999-9999"
            required
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700"
          >
            E-mail{" "}
            <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="contato@email.com"
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="instagram"
            className="block text-sm font-medium text-slate-700"
          >
            Instagram{" "}
            <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            id="instagram"
            name="instagram"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="@usuario"
          />
          {fieldErrors.instagram && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.instagram}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="channel"
            className="block text-sm font-medium text-slate-700"
          >
            Canal
          </label>
          <select
            id="channel"
            name="channel"
            value={channel}
            onChange={(e) =>
              setChannel(e.target.value as (typeof CHANNELS)[number]["value"])
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
          >
            {CHANNELS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.channel && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.channel}</p>
          )}
        </div>

        {!sessionReady && (
          <p className="text-sm text-slate-500">Carregando sessão...</p>
        )}

        {sessionReady && !userId && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Não foi possível identificar o usuário logado. Faça login novamente.
          </p>
        )}

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Salvando..." : "Cadastrar cliente"}
        </button>
      </form>
    </div>
  );
}
