
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { model, messages } = await request.json();

    if (
      typeof model !== "string" ||
      !model ||
      !Array.isArray(messages)
    ) {
      return Response.json(
        { error: "A model and message history are required." },
        { status: 400 }
      );
    }

    const response = await fetch(
      "http://127.0.0.1:1234/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
        }),
        signal: request.signal,
      }
    );

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");

      return Response.json(
        { error: detail || "LM Studio couldn't generate a response." },
        { status: response.status || 502 }
      );
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = response.body!.getReader();
        let buffer = "";

        try {
          while (true) {
            const { value, done } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            const events = buffer.split("\n");
            buffer = events.pop() ?? "";

            for (const line of events) {
              const trimmed = line.trim();

              if (!trimmed.startsWith("data:")) continue;

              const payload = trimmed.slice(5).trim();

              if (!payload || payload === "[DONE]") continue;

              try {
                const chunk = JSON.parse(payload);
                const content = chunk.choices?.[0]?.delta?.content;

                if (typeof content === "string" && content.length > 0) {
                  controller.enqueue(
                    encoder.encode(
                      JSON.stringify({
                        message: { content },
                      }) + "\n"
                    )
                  );
                }
              } catch {
                // Ignore incomplete or invalid SSE events.
              }
            }
          }

          controller.close();
        } catch (error) {
          controller.error(error);
        } finally {
          reader.releaseLock();
        }
      },

      cancel() {
        void response.body?.cancel();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }

    return Response.json(
      {
        error: "Couldn't connect to LM Studio. Make sure its local server is running.",
      },
      { status: 500 }
    );
  }
}
