import Anthropic from "@anthropic-ai/sdk";
import { db } from "../lib/db";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Recebe o texto cru de um lead (ex: mensagem de WhatsApp, resposta de
 * formulário de landing page) e usa IA para extrair automaticamente os
 * dados estruturados — sem que o vendedor precise preencher nada.
 *
 * Este é o serviço que substitui o "cadastro manual de CRM" do briefing.
 */
export async function interpretarLead(leadId: string) {
  const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } });

  const prompt = `Você é um assistente especializado em interpretar leads de uma empresa de esquadrias de alumínio (portas, janelas, guarda-corpos, fachadas).

Analise o texto bruto abaixo e extraia, em JSON puro (sem markdown, sem comentários):
- produtosInteresse: array de strings (ex: ["janela", "porta", "guarda-corpo", "fachada"])
- urgenciaInferida: "alta" | "media" | "baixa"
- valorEstimado: número (estimativa em R$, baseada no que foi descrito; null se não for possível estimar)
- resumo: uma frase curta resumindo a necessidade do cliente

Texto bruto do lead:
"""
${lead.interesseBruto ?? ""}
"""`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 500,
    messages: [{ role: "user", content: prompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Resposta da IA sem conteúdo de texto");
  }

  const clean = textBlock.text.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(clean) as {
    produtosInteresse: string[];
    urgenciaInferida: string;
    valorEstimado: number | null;
    resumo: string;
  };

  const leadAtualizado = await db.lead.update({
    where: { id: leadId },
    data: {
      produtosInteresse: parsed.produtosInteresse,
      urgenciaInferida: parsed.urgenciaInferida,
      valorEstimado: parsed.valorEstimado ?? undefined,
      processado: true,
    },
  });

  // Log de auditoria — todo agente de IA registra o que fez
  await db.execucaoAgente.create({
    data: {
      agente: "interpretacao_lead",
      entradaResumo: lead.interesseBruto?.slice(0, 200) ?? "",
      saidaResumo: parsed.resumo,
      sucesso: true,
    },
  });

  return leadAtualizado;
}
