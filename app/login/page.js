"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";

export default function Login() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const [mode, setMode] = useState("masuk");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setErr("");
    const sb = supabase();
    if (mode === "masuk") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setErr("Gagal masuk: " + error.message);
      else router.push("/");
    } else {
      const { error } = await sb.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin + "/login" },
      });
      if (error) setErr("Gagal daftar: " + error.message);
      else setMsg("Akun dibuat. Buka email untuk konfirmasi, lalu masuk. Email ini juga harus didaftarkan sebagai admin di Supabase (lihat README).");
    }
    setBusy(false);
  }

  return (
    <>
      <header className="page-head">
        <div>
        <h1 className="title">{mode === "masuk" ? "Masuk sebagai admin" : "Buat akun admin"}</h1>
        <p className="lead">Admin bisa memberi nama sampel, mengubah kalibrasi, mengelola database madu, dan memakai Tanya AI. Tanpa masuk, dashboard tetap bisa dilihat.</p>
        </div>
      </header>

      {user && (
        <div className="notice">
          Kamu sudah masuk sebagai <b>{user.email}</b>. {isAdmin ? "Akun ini admin." : "Akun ini belum terdaftar sebagai admin."}
        </div>
      )}

      <form className="glass card" onSubmit={submit} style={{ maxWidth: 460, borderRadius: 28, display: "flex", flexDirection: "column", gap: 16 }}>
        <label className="field">Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">Kata sandi
          <input className="input" type="password" autoComplete={mode === "masuk" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {err && <div className="error" role="alert">{err}</div>}
        {msg && <div className="notice" role="status">{msg}</div>}
        <button className="btn btn-honey" disabled={busy}>{mode === "masuk" ? "Masuk" : "Buat akun"}</button>
        <button type="button" className="link-btn" style={{ color: "#FFD58A", fontSize: 14 }} onClick={() => setMode(mode === "masuk" ? "daftar" : "masuk")}>
          {mode === "masuk" ? "Belum punya akun? Buat akun" : "Sudah punya akun? Masuk"}
        </button>
      </form>
    </>
  );
}
