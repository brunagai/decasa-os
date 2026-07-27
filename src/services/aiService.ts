import Groq from "groq-sdk";
import { z } from "zod";

export const MessageIntent = {
  NEW_BUDGET: "NEW_BUDGET",
  SUPPORT: "SUPPORT",
  GENERAL_INQUIRY: "GENERAL_INQUIRY",
  CLOSING: "CLOSING",
  UNKNOWN: "UNKNOWN",
} as const;

export type MessageIntent =
  (typeof MessageIntent)[keyof typeof MessageIntent];

export type IntentAnalysis = {
  intent: MessageIntent;
  extractedData: Record<string, unknown>;
};

const FALLBACK: IntentAnalysis = {
  intent: MessageIntent.UNKNOWN,
  extractedData: {},
};

const intentAnalysisSchema = z.object({
  intent: z.enum([
    "NEW_BUDGET",
    "SUPPORT",
    "GENERAL_INQUIRY",
    "CLOSING",
    "UNKNOWN",
  ]),
  extractedData: z.record(z.string(), z.unknown()).default({}),
});

const SYSTEM_PROMPT = `You are an intent classifier for DeCasa Esquadrias, a Brazilian aluminum frames company (windows, doors, railings, facades).

Analyze the customer WhatsApp message and respond with ONLY valid JSON (no markdown), matching this shape:
{
  "intent": "NEW_BUDGET" | "SUPPORT" | "GENERAL_INQUIRY" | "CLOSING" | "UNKNOWN",
  "extractedData": {
    "estimatedValue"?: number,
    "productPreference"?: string,
    "city"?: string,
    "urgency"?: "high" | "medium" | "low",
    "notes"?: string
  }
}

Intent guide:
- NEW_BUDGET: asking for a quote/budget/orçamento
- SUPPORT: technical doubt, installation, maintenance, complaint
- GENERAL_INQUIRY: general questions about products/company
- CLOSING: ready to buy, negotiating price, confirming acceptance
- UNKNOWN: unclear or unrelated

Only include fields in extractedData when clearly present in the message. estimatedValue must be a number in BRL when mentioned.`;

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("No JSON object found in model response");
  }
}

/**
 * Classifies inbound WhatsApp message intent via Groq.
 * Never throws: always returns a safe fallback on missing key / API / parse errors.
 */
export async function analyzeMessageIntent(
  message: string
): Promise<IntentAnalysis> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return FALLBACK;
  }

  const model =
    process.env.GROQ_MODEL?.trim() || "llama-3.1-8b-instant";

  try {
    const client = new Groq({ apiKey });

    const response = await client.chat.completions.create({
      model,
      temperature: 0,
      max_tokens: 500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: message },
      ],
    });

    const text = response.choices[0]?.message?.content;
    if (!text) {
      return FALLBACK;
    }

    const parsedJson = extractJsonObject(text);
    const parsed = intentAnalysisSchema.safeParse(parsedJson);

    if (!parsed.success) {
      return FALLBACK;
    }

    return {
      intent: parsed.data.intent,
      extractedData: parsed.data.extractedData ?? {},
    };
  } catch (error) {
    console.error("AI intent analysis failed, using fallback:", error);
    return FALLBACK;
  }
}
