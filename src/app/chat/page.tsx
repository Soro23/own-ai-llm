"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Msg = { role: "user" | "assistant"; content: string };

function getChatIdFromUrl() {
  if (typeof window === "undefined") return "default";
  const u = new URL(window.location.href);
  return u.searchParams.get("id") || "default";
}

function lsChatKey(id: string) {
  return `ai_chat_${id}`;
}

function loadChat(id: string): { title: string; messages: Msg[]; systemPrompt: string; temperature: number; max_new_tokens: number } {
  try {
    const raw = localStorage.getItem(lsChatKey(id));
    if (!raw) {
      return { title: "Nuevo chat", messages: [], systemPrompt: "", temperature: 0.7, max_new_tokens: 256 };
    }
    return JSON.parse(raw);
  } catch {
    return { title: "Nuevo chat", messages: [], systemPrompt: "", temperature: 0.7, max_new_tokens: 256 };
  }
}

function saveChat(id: string, data: any) {
  localStorage.setItem(lsChatKey(id), JSON.stringify(data));
  // actualiza índice de chats
  try {
    const idxRaw = localStorage.getItem("ai_chats_v1");
    const idx = idxRaw ? JSON.parse(idxRaw) : [];
    const exists = idx.find((c: any) => c.id === id);
    if (exists) {
      exists.title = data.title;
      exists.updatedAt = Date.now();
    } else {
      idx.unshift({ id, title: data.title, updatedAt: Date.now() });
    }
    localStorage.setItem("ai_chats_v1", JSON.stringify(idx));
  } catch {}
}

export default function ChatPage() {
  const [chatId, setChatId] = useState<string>("default");
  const [title, setTitle] = useState("Nuevo chat");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [maxNewTokens, setMaxNewTokens] = useState(256);

  const [isSending, setIsSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = getChatIdFromUrl();
    setChatId(id);
    const data = loadChat(id);
    setTitle(data.title);
    setMessages(data.messages);
    setSystemPrompt(data.systemPrompt);
    setTemperature(data.temperature);
    setMaxNewTokens(data.max_new_tokens);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  useEffect(() => {
    saveChat(chatId, { title, messages, systemPrompt, temperature, max_new_tokens: maxNewTokens });
  }, [chatId, title, messages, systemPrompt, temperature, maxNewTokens]);

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
  }

  async function send() {
    const text = input.trim();
    if (!text || isSending) return;

    setInput("");
    const nextMsgs: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(nextMsgs);

    setIsSending(true);

    // placeholder assistant message to stream into
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    const res = await fetch("/chat-api/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: nextMsgs,
        systemPrompt,
        temperature,
        max_new_tokens: maxNewTokens,
      }),
    });

    if (!res.ok || !res.body) {
      const err = await res.text();
      setMessages((prev) => {
        const p = [...prev];
        p[p.length - 1] = { role: "assistant", content: `Error: ${err}` };
        return p;
      });
      setIsSending(false);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";

    const updateAssistant = (delta: string) => {
      setMessages((prev) => {
        const p = [...prev];
        const last = p[p.length - 1];
        if (!last || last.role !== "assistant") return p;
        p[p.length - 1] = { role: "assistant", content: last.content + delta };
        return p;
      });
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });

      // parse SSE
      const parts = buf.split("\n\n");
      buf = parts.pop() || "";
      for (const part of parts) {
        const line = part.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        try {
          const payload = JSON.parse(line.slice(6));
          if (payload?.delta) updateAssistant(payload.delta);
        } catch {}
      }
    }

    setIsSending(false);
  }

  return (
    <main className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <input
          className="text-xl font-semibold w-full border-b outline-none pb-1 bg-transparent"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <a className="underline text-sm" href="/">chats</a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
        <section className="lg:col-span-2 border rounded-xl p-4 min-h-[60vh] flex flex-col">
          <div className="flex-1 space-y-4 overflow-auto">
            {messages.length === 0 && (
              <div className="text-sm text-gray-500">Escribe un mensaje para empezar.</div>
            )}

            {messages.map((m, i) => (
              <div key={i} className="border rounded-lg p-3">
                <div className="text-xs text-gray-500 mb-2">{m.role}</div>
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                </div>
                {m.role === "assistant" && m.content && (
                  <button className="mt-2 text-xs underline" onClick={() => copy(m.content)}>
                    copiar
                  </button>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <div className="mt-4 flex gap-2">
            <textarea
              className="flex-1 border rounded-lg p-2 min-h-[48px]"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe..."
            />
            <button
              className="px-4 rounded-lg border"
              onClick={send}
              disabled={isSending}
              title={isSending ? "Enviando..." : "Enviar"}
            >
              {isSending ? "..." : "Enviar"}
            </button>
          </div>
        </section>

        <aside className="border rounded-xl p-4 space-y-4">
          <div>
            <div className="text-sm font-medium">System prompt</div>
            <textarea
              className="w-full border rounded-lg p-2 mt-2 min-h-[120px]"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Instrucciones del sistema..."
            />
          </div>

          <div>
            <div className="text-sm font-medium">Temperature: {temperature.toFixed(2)}</div>
            <input
              type="range"
              min="0"
              max="1.2"
              step="0.05"
              value={temperature}
              onChange={(e) => setTemperature(parseFloat(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <div className="text-sm font-medium">Max new tokens: {maxNewTokens}</div>
            <input
              type="range"
              min="32"
              max="512"
              step="16"
              value={maxNewTokens}
              onChange={(e) => setMaxNewTokens(parseInt(e.target.value, 10))}
              className="w-full"
            />
          </div>

          <div className="text-xs text-gray-500">
            Nota: el “streaming” ahora es UX. Luego lo pasamos a streaming real del modelo si lo habilitamos en backend.
          </div>
        </aside>
      </div>
    </main>
  );
}
