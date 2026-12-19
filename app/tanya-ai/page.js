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
      if (!res.ok) throw new Error(json.error || "Gagal");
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
      <header>
        <h1 className="title">Tanya AI</h1>
        <p className="lead">AI membaca hasil pengujian, riwayat, dan database madu, lalu menjelaskannya dengan bahasa sehari-hari.</p>
      </header>

      <div className="flex-wrap">
        <section className="card" aria-label="Percakapan" style={{ flex: "2 1 520px", minWidth: 0, padding: 0, display: "flex", flexDirection: "column" }}>
          <div className="chat" aria-live="polite">
            {messages.length === 0 && (
              <div className="empty">Tanyakan apa saja tentang hasil uji madu. Contoh pertanyaan ada di bawah.</div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="bubble-user">{m.content}</div>
              ) : (
                <div key={i} className="bubble-ai-row">
                  <div className="avatar" aria-hidden="true">AI</div>
                  <div className="bubble-ai">{m.content}</div>
                </div>
              )
            )}
            {busy && (
              <div className="bubble-ai-row">
                <div className="avatar" aria-hidden="true">AI</div>
                <div className="bubble-ai muted">Membaca data dan menyusun jawaban…</div>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <div style={{ borderTop: "1px solid #E2E5EA", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            {err && <div className="error" role="alert">{err}</div>}
            {!canAsk && ready && (
              <div className="notice">
                {user ? "Akun ini belum terdaftar sebagai admin, jadi belum bisa memakai Tanya AI." : <>Tanya AI hanya untuk admin, supaya kuota AI tidak dipakai orang lain. <Link href="/login">Masuk sebagai admin</Link>.</>}
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="btn btn-light btn-sm" style={{ borderRadius: 999 }} disabled={!canAsk || busy} onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); ask(input); }} style={{ display: "flex", gap: 12 }}>
              <label htmlFor="tanya" style={{ position: "absolute", left: -9999 }}>Pertanyaan untuk AI</label>
              <input id="tanya" className="input" style={{ minHeight: 48 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tulis pertanyaan tentang hasil pengujian…" disabled={!canAsk} />
              <button className="btn btn-dark" style={{ minHeight: 48 }} disabled={!canAsk || busy || !input.trim()}>Kirim</button>
            </form>
          </div>
        </section>

        <aside style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            <h2>Data yang dibaca AI</h2>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span className="muted">Pengujian tersimpan</span><b>{counts.m}</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span className="muted">Dibaca per pertanyaan</span><b>40 terbaru</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span className="muted">Database madu</span><b>{counts.r} jenis</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span className="muted">Kurva kalibrasi</span><b>{counts.c} titik</b></div>
          </div>
          <div className="notice">
            <b>Batas kemampuan AI</b>
            <p style={{ margin: "6px 0 0" }}>AI hanya menjelaskan angka dari alat dan memilih di antara madu yang ada di database. AI tidak menyatakan sebuah merek palsu, dan selalu menyarankan uji laboratorium untuk hasil di luar kurva.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
