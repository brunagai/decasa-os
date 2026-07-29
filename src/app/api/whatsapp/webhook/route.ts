import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  InvalidLeadInputError,
  InvalidWhatsAppInputError,
  NoActiveUserError,
  processIncomingWhatsAppMessage,
} from "@/services/whatsappService";

export const dynamic = "force-dynamic";

const webhookSchema = z.object({
  phone: z.string().trim().min(1, "phone cannot be empty"),
  message: z.string().trim().min(1, "message cannot be empty"),
  name: z.string().trim().min(1).optional(),
});

/**
 * WhatsApp inbound webhook (Stage 6).
 * Accepts a simplified payload for now; Meta Cloud API mapping comes later.
 * Returns 200 when the inbound message was accepted and persisted.
 */
export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = webhookSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const result = await processIncomingWhatsAppMessage(parsed.data);

    return NextResponse.json(
      {
        ok: true,
        ...result,
      },
      { status: 200 }
    );
  } catch (error) {
    if (
      error instanceof InvalidWhatsAppInputError ||
      error instanceof InvalidLeadInputError
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof NoActiveUserError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }

    console.error("Failed to process WhatsApp webhook:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
