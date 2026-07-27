import { NextRequest, NextResponse } from "next/server";
import { LeadChannel } from "@prisma/client";
import { z } from "zod";
import {
  createLeadWithDeal,
  UserNotFoundError,
} from "@/services/leadService";

const createLeadSchema = z.object({
  name: z
    .string({ required_error: "name is required" })
    .trim()
    .min(1, "name cannot be empty"),
  phone: z
    .string({ required_error: "phone is required" })
    .trim()
    .min(1, "phone cannot be empty")
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => value.length >= 8, {
      message: "phone must contain at least 8 digits",
    }),
  channel: z.nativeEnum(LeadChannel, {
    errorMap: () => ({
      message: `channel must be one of: ${Object.values(LeadChannel).join(", ")}`,
    }),
  }),
  userId: z
    .string({ required_error: "userId is required" })
    .trim()
    .min(1, "userId cannot be empty"),
  email: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    z.string().trim().email("email must be a valid email address").optional()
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
