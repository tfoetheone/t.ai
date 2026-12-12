
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await fetch(
      "http://127.0.0.1:1234/v1/models",
      { cache: "no-store" }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: "LM Studio returned an error. Make sure its server is running." },
        { status: 502 }
      );
    }

    const data = await response.json();

    return NextResponse.json({
      models: (data.data ?? []).map((model: { id: string }) => ({
        name: model.id,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Cannot connect to LM Studio at http://127.0.0.1:1234." },
      { status: 503 }
    );
  }
}
