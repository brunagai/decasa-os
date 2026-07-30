import { NextRequest, NextResponse } from "next/server";
import { LeadChannel } from "@prisma/client";
import { z } from "zod";
import {
  createLeadWithDeal,
  InvalidLeadInputError,
  UserNotFoundError,
} from "@/services/leadService";
import instagram from "next-auth/providers/instagram";

export const dynamic = "force-dynamic";

const createLeadSchema = z.object({
  name: z.string().trim().min(1, "name cannot be empty"),
  phone: z.string().trim().min(1, "phone cannot be empty"),
  channel: z.nativeEnum(LeadChannel),
  userId: z.string().trim().min(1, "userId cannot be empty"),
  email: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    z.string().trim().email("email must be a valid email address").optional()
  ),
  instagram: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    z.string().trim().optional()
  ),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const parsed = createLeadSchema.safeParse(body);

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
    const result = await createLeadWithDeal(parsed.data);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidLeadInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof UserNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    console.error("Failed to create lead:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
