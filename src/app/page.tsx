"use client";

import Link from "next/link";
import { nanoid } from "nanoid";
import { useEffect, useMemo, useState } from "react";

type ChatMeta = { id: string; title: string; updatedAt: number };

const LS_KEY = "ai_chats_v1";

function loadChats(): ChatMeta[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveChats(chats: ChatMeta[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(chats));
}

export default function Home() {
  const [chats, setChats] = useState<ChatMeta[]>([]);

  useEffect(() => {
    setChats(loadChats().sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);

  function newChat() {
    const id = nanoid();
    const meta: ChatMeta = { id, title: "Nuevo chat", updatedAt: Date.now() };
    const next = [meta, ...chats];
    setChats(next);
    saveChats(next);
    window.location.href = `/chat?id=${id}`;
  }

  function openChat(id: string) {
    window.location.href = `/chat?id=${id}`;
  }

  function deleteChat(id: string) {
    const next = chats.filter((c) => c.id !== id);
    setChats(next);
    saveChats(next);
    localStorage.removeItem(`ai_chat_${id}`);
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Chats</h1>
        <button onClick={newChat} className="px-3 py-2 rounded-lg border">
          Nuevo
        </button>
      </div>

      <p className="text-sm text-gray-500 mt-2">
        Acceso a API (router): <a className="underline" href="/api/health">/api/health</a>
      </p>

      <div className="mt-6 space-y-2">
        {chats.length === 0 && (
          <div className="text-sm text-gray-500">No hay chats aún. Crea uno.</div>
        )}

        {chats.map((c) => (
          <div key={c.id} className="flex items-center justify-between border rounded-lg p-3">
            <button onClick={() => openChat(c.id)} className="text-left flex-1">
              <div className="font-medium">{c.title}</div>
              <div className="text-xs text-gray-500">{new Date(c.updatedAt).toLocaleString()}</div>
            </button>
            <button onClick={() => deleteChat(c.id)} className="ml-3 text-sm underline">
              borrar
            </button>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <Link className="underline" href="/chat">Ir a /chat</Link>
      </div>
    </main>
  );
}
