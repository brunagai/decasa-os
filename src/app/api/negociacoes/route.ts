import { NextResponse } from "next/server";

/** Legacy route disabled while the English stage-based backend is in use. */
export async function GET() {
  return NextResponse.json(
    { error: "This legacy endpoint is disabled in the current stage build." },
    { status: 501 }
  );
}

export async function POST() {
  return NextResponse.json(
    { error: "This legacy endpoint is disabled in the current stage build." },
    { status: 501 }
  );
}

export async function PATCH() {
  return NextResponse.json(
    { error: "This legacy endpoint is disabled in the current stage build." },
    { status: 501 }
  );
}
