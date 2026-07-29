import { NextResponse } from "next/server";
import { listDeals } from "@/services/dealService";

export const dynamic = "force-dynamic";


export async function GET() {
  try {
    const deals = await listDeals();
    return NextResponse.json(deals, { status: 200 });
  } catch (error) {
    console.error("Failed to list deals:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
