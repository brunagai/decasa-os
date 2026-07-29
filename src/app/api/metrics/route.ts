import { NextResponse } from "next/server";
import { getCrmMetrics } from "@/services/metricsService";

export const dynamic = "force-dynamic";


export async function GET() {
  try {
    const metrics = await getCrmMetrics();
    return NextResponse.json(metrics, { status: 200 });
  } catch (error) {
    console.error("Failed to load CRM metrics:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
