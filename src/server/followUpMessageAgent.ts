import Anthropic from "@anthropic-ai/sdk";
import { db } from "../lib/db";
import { obterInstrucaoDeEstilo } from "./styleLearningAgent";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * AGENTE DE FOLLOW-UP
 * Gera uma mensagem de follow-up personalizada para uma negociação,
 * considerando o histórico real da conversa — não um template genérico.
 *
 * IMPORTANTE (regra do WhatsApp Business API):
 * - Dentro da janela de 24h desde a última mensagem DO CLIENTE: texto livre.
 * - Fora da janela: só templates pré-aprovados pela Meta. Neste caso o agente
 *   gera a mensagem para o VENDEDOR revisar e enviar manualmente, ou sugere
 *   qual template aprovado usar. O sistema nunca tenta burlar essa regra.
 */
export async function gerarMensagemFollowUp(negociacaoId: string): Promise<{
  mensagem: string;
  dentroJanela24h: boolean;
}> {
  const neg = await db.negociacao.findUniqueOrThrow({
    where: { id: negociacaoId },
    include: {
      lead: true,
      contato: true,
      orcamentos: { orderBy: { criadoEm: "desc" }, take: 1 },
      conversas: {
        include: {
          mensagens: { orderBy: { enviadaEm: "desc" }, take: 10 },
        },
      },
    },
  });

  const mensagensRecentes = neg.conversas
    .flatMap((c) => c.mensagens)
    .sort((a, b) => b.enviadaEm.getTime() - a.enviadaEm.getTime())
    .slice(0, 10)
    .reverse();

  const ultimaDoCliente = [...mensagensRecentes]
    .reverse()
    .find((m) => m.direcao === "ENTRADA");

  const dentroJanela24h = ultimaDoCliente
    ? Date.now() - ultimaDoCliente.enviadaEm.getTime() < 24 * 60 * 60 * 1000
    : false;

  const nomeCliente = neg.contato?.nome ?? neg.lead?.nome ?? "o cliente";
  const ultimoOrcamento = neg.orcamentos[0];

  const historicoTexto = mensagensRecentes
    .map((m) => `${m.direcao === "ENTRADA" ? "Cliente" : "Vendedor"}: ${m.conteudo}`)
    .join("\n");

  const instrucaoEstilo = await obterInstrucaoDeEstilo(neg.responsavelId);

  const prompt = `Você é o assistente comercial de um vendedor de esquadrias de alumínio (portas, janelas, guarda-corpos, fachadas) da empresa DeCasa Esquadrias.${instrucaoEstilo}

Gere UMA mensagem curta de follow-up via WhatsApp para retomar contato com ${nomeCliente}.

Contexto da negociação:
- Título: ${neg.titulo}
- Estágio: ${neg.estagio}
${ultimoOrcamento ? `- Orçamento enviado: R$ ${ultimoOrcamento.valorTotal} (versão ${ultimoOrcamento.versao})` : "- Ainda sem orçamento enviado"}

${historicoTexto ? `Últimas mensagens trocadas:\n${historicoTexto}` : "Ainda não há histórico de mensagens registrado."}

Regras da mensagem:
- Tom natural de vendedor brasileiro: cordial, direto, sem parecer robô e sem ser insistente demais.
- Referencie algo concreto do contexto (o orçamento, o produto, a última conversa) — nunca um "oi, tudo bem?" genérico.
- Termine com uma pergunta leve que facilite a resposta.
- Máximo 3 frases.
- Responda APENAS com o texto da mensagem, sem aspas, sem explicações.`;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 300,
    messages: [{ role: "user", content: prompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  const mensagem =
    textBlock && textBlock.type === "text" ? textBlock.text.trim() : "";

  await db.execucaoAgente.create({
    data: {
      agente: "follow_up",
      entradaResumo: `Negociação: ${neg.titulo} (${neg.estagio})`,
      saidaResumo: mensagem.slice(0, 200),
      sucesso: mensagem.length > 0,
    },
  });

  return { mensagem, dentroJanela24h };
}
