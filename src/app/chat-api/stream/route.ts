import { NextRequest } from "next/server";

export const runtime = "nodejs";

type Msg = { role: "system" | "user" | "assistant"; content: string };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(req: NextRequest) {
  const { messages, systemPrompt, temperature, max_new_tokens } = await req.json() as {
    messages: Msg[];
    systemPrompt?: string;
    temperature?: number;
    max_new_tokens?: number;
  };

  const routerUrl = process.env.ROUTER_INTERNAL_URL || "http://llm-router:8000";
  const apiKey = process.env.ROUTER_API_KEY || "";

  // Construimos un prompt simple tipo chat (suficiente para empezar)
  const sys = (systemPrompt || "").trim();
  const transcript = messages
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");

  const prompt = `${sys ? `SYSTEM: ${sys}\n\n` : ""}${transcript}\nASSISTANT:`;

  // Llamada al router (NO streaming real del modelo todavía; stream UX por chunks)
  const r = await fetch(`${routerUrl}/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      prompt,
      temperature: typeof temperature === "number" ? temperature : 0.7,
      max_new_tokens: typeof max_new_tokens === "number" ? max_new_tokens : 256,
    }),
  });

  if (!r.ok) {
    const text = await r.text();
    return new Response(text, { status: r.status });
  }

  const data = await r.json() as { text?: string; elapsed_s?: number };
  const full = data.text ?? "";

  // SSE
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      // manda metadata inicial
      controller.enqueue(encoder.encode(`event: meta\ndata: ${JSON.stringify({ ok: true })}\n\n`));

      // “stream” por palabras para UX
      const parts = full.split(/(\s+)/); // preserva espacios
      for (const p of parts) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: p })}\n\n`));
        // ajusta esto si quieres más rápido/lento
        await sleep(8);
      }

      controller.enqueue(encoder.encode(`event: done\ndata: ${JSON.stringify({ done: true })}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
