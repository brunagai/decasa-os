import { NextResponse } from "next/server";
import { listMessages } from "@/services/messageService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const messages = await listMessages();
    return NextResponse.json(messages, { status: 200 });
  } catch (error) {
    console.error("Failed to list messages:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
