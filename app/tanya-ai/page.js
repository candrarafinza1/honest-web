"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";

const SUGGESTIONS = [
  "Madu yang barusan asli tidak?",
  "Bandingkan hasil hari ini dengan kemarin",
  "Buat laporan pengujian hari ini",
  "Apakah alat perlu kalibrasi ulang?",
];

function Spark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFD36E" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z" />
    </svg>
  );
}

export default function TanyaAI() {
  const { user, isAdmin, ready } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [counts, setCounts] = useState({ m: 0, r: 0, c: 0 });
  const endRef = useRef(null);

  useEffect(() => {
    const sb = supabase();
    Promise.all([
      sb.from("measurements").select("id", { count: "exact", head: true }),
      sb.from("honey_references").select("id", { count: "exact", head: true }),
      sb.from("calibration").select("curve").limit(1).maybeSingle(),
    ]).then(([m, r, c]) => setCounts({ m: m.count ?? 0, r: r.count ?? 0, c: c.data?.curve?.length ?? 0 }));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function ask(text) {
    const q = text.trim();
    if (!q || busy) return;
    setErr("");
    const next = [...messages, { role: "user", content: q }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const { data } = await supabase().auth.getSession();
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + (data.session?.access_token ?? "") },
        body: JSON.stringify({ messages: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI gagal menjawab.");
      setMessages([...next, { role: "assistant", content: json.answer }]);
    } catch (e) {
      setErr(e.message);
      setMessages(messages);
      setInput(q);
    }
    setBusy(false);
  }

  const canAsk = ready && user && isAdmin;

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="title">Tanya AI</h1>
          <p className="lead">AI membaca hasil uji, kalibrasi, dan database madu, lalu menjelaskannya dengan bahasa sehari-hari.</p>
        </div>
      </header>

      <div className="flex-wrap" style={{ alignItems: "flex-start" }}>
        <section className="glass" aria-label="Percakapan" style={{ flex: "2 1 520px", minWidth: 0, borderRadius: 32, display: "flex", flexDirection: "column", minHeight: 620 }}>
          <div className="chat" aria-live="polite">
            {messages.length === 0 && (
              <div className="bubble-ai-row">
                <span className="avatar"><Spark /></span>
                <div className="bubble-ai">
                  Halo! Tanyakan apa saja tentang hasil uji madu: apakah sampel tadi asli, seberapa teliti alatnya, atau minta laporan hari ini.
                </div>
              </div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="bubble-user">{m.content}</div>
              ) : (
                <div key={i} className="bubble-ai-row">
                  <span className="avatar"><Spark /></span>
                  <div className="bubble-ai">{m.content}</div>
                </div>
              )
            )}
            {busy && (
              <div className="bubble-ai-row" style={{ alignItems: "center" }}>
                <span className="avatar"><Spark /></span>
                <div className="bubble-ai" aria-label="AI sedang menulis" style={{ display: "inline-flex", gap: 6, padding: "16px 18px" }}>
                  <span className="dot" />
                  <span className="dot" style={{ animationDelay: ".15s" }} />
                  <span className="dot" style={{ animationDelay: ".3s" }} />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div style={{ padding: "18px 20px 20px", borderTop: "1px solid rgba(255,225,180,0.10)", display: "flex", flexDirection: "column", gap: 14 }}>
            {err && <div className="error" role="alert">{err}</div>}
            {!canAsk && ready && (
              <div className="notice">
                {user ? "Akun ini belum terdaftar sebagai admin, jadi belum bisa memakai Tanya AI." : <>Tanya AI khusus admin, supaya kuota AI tidak dipakai orang lain. <Link href="/login">Masuk sebagai admin</Link>.</>}
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="btn btn-glass btn-sm" disabled={!canAsk || busy} onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
            <form className="pill-input" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
              <label htmlFor="tanya" className="sr-only">Pertanyaan untuk AI</label>
              <input id="tanya" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tulis pertanyaan tentang hasil uji…" disabled={!canAsk} />
              <button className="send" aria-label="Kirim pertanyaan" disabled={!canAsk || busy || !input.trim()}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </form>
            <p className="faint" style={{ margin: 0, fontSize: 12 }}>AI tidak menyebut merek mana pun palsu. Untuk hasil di luar kurva, AI selalu menyarankan uji laboratorium.</p>
          </div>
        </section>

        <aside style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="glass card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h3>Data yang dibaca AI</h3>
            <Row label="Pengujian tersimpan" value={counts.m} />
            <Row label="Dibaca tiap pertanyaan" value="40 terbaru" />
            <Row label="Database madu" value={`${counts.r} jenis`} />
            <Row label="Kurva kalibrasi" value={`${counts.c} titik`} />
          </div>
          <div className="notice">
            <b>Batas kemampuan AI.</b> AI hanya menjelaskan angka dari alat dan memilih di antara madu yang ada di database. Asal daerah madu belum bisa dipastikan tanpa uji laboratorium.
          </div>
        </aside>
      </div>
    </>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
      <span className="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}
