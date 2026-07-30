import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  InvalidLeadInputError,
  LeadNotFoundError,
  updateLeadBasicInfo,
} from "@/services/leadService";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }> | { id: string };
};

const updateLeadSchema = z.object({
  name: z.string().trim().min(1, "name cannot be empty"),
  phone: z.string().trim().min(1, "phone cannot be empty"),
});

async function resolveId(params: RouteContext["params"]) {
  const resolved = await Promise.resolve(params);
  return resolved.id;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const leadId = (await resolveId(context.params)).trim();

  if (!leadId) {
    return NextResponse.json({ error: "lead id is required" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateLeadSchema.safeParse(body);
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
    const lead = await updateLeadBasicInfo(leadId, parsed.data);
    return NextResponse.json(lead, { status: 200 });
  } catch (error) {
    if (error instanceof LeadNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }

    if (error instanceof InvalidLeadInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Failed to update lead:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
