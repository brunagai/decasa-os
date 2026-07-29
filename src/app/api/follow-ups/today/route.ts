import { NextResponse } from "next/server";
import { getTodayFollowUpQueue } from "@/services/followUpService";

export const dynamic = "force-dynamic";


export async function GET() {
  try {
    const queue = await getTodayFollowUpQueue();
    return NextResponse.json(queue, { status: 200 });
  } catch (error) {
    console.error("Failed to load today follow-up queue:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
