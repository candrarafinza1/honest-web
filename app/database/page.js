"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import { num, meanSd } from "@/lib/format";

const TARGET_TYPES = 5;

export default function DatabaseMadu() {
  const { isAdmin } = useAuth();
  const [refs, setRefs] = useState([]);
  const [stats, setStats] = useState({});
  const [device, setDevice] = useState(null);
  const [form, setForm] = useState({ name: "", origin: "", flower: "", moisture_pct: "" });
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    const [r, m, d] = await Promise.all([
      sb.from("honey_references").select("*").order("id"),
      sb.from("measurements").select("reference_id, g25_us").not("reference_id", "is", null).limit(5000),
      sb.from("devices").select("next_reference_id, next_sample_name").eq("id", DEVICE_ID).maybeSingle(),
    ]);
    const by = {};
    (m.data ?? []).forEach((x) => {
      (by[x.reference_id] ||= []).push(x.g25_us);
    });
    const s = {};
    Object.entries(by).forEach(([k, v]) => (s[k] = meanSd(v)));
    setRefs(r.data ?? []);
    setStats(s);
    setDevice(d.data ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const sb = supabase();
    const ch = sb
      .channel("refs")
      .on("postgres_changes", { event: "*", schema: "public", table: "measurements" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "devices" }, load)
      .subscribe();
    return () => sb.removeChannel(ch);
  }, [load]);

  async function addRef(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    const { error } = await supabase().from("honey_references").insert({
      name: form.name.trim(),
      origin: form.origin.trim() || null,
      flower: form.flower.trim() || null,
      moisture_pct: form.moisture_pct ? Number(form.moisture_pct.replace(",", ".")) : null,
    });
    setMsg(error ? "Gagal menyimpan: " + error.message : "Madu acuan ditambahkan.");
    if (!error) setForm({ name: "", origin: "", flower: "", moisture_pct: "" });
    load();
  }

  async function record(ref) {
    const { error } = await supabase()
      .from("devices")
      .update({ next_reference_id: ref.id, next_sample_name: ref.name })
      .eq("id", DEVICE_ID);
    setMsg(error ? "Gagal: " + error.message : `Siap. Tekan MULAI di alat: hasil berikutnya masuk ke "${ref.name}".`);
    load();
  }

  const filled = refs.filter((r) => (stats[r.id]?.n ?? 0) > 0).length;
  const totalMeas = Object.values(stats).reduce((a, s) => a + Math.min(s.n, 10), 0);
  const totalTarget = Math.max(TARGET_TYPES, refs.length) * 10;

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="title">Database madu</h1>
          <p className="lead">Madu acuan yang asal dan keasliannya sudah pasti. Makin banyak jenis di sini, makin banyak madu yang bisa dinilai alat dan AI.</p>
        </div>
      </header>

      <section className="glass card" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <h2>Target pengumpulan data</h2>
          <span className="muted" style={{ fontSize: 14 }}>
            <b style={{ color: "#FFF6EA" }}>{filled} dari {TARGET_TYPES} jenis</b> · {totalMeas} dari {totalTarget} pengukuran
          </span>
        </div>
        <div className="minibar" style={{ height: 10, borderRadius: 5 }}><div style={{ width: `${Math.min(100, (totalMeas / totalTarget) * 100)}%`, transition: "width 1.2s cubic-bezier(.22,.9,.24,1)" }} /></div>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Target: minimal 5 jenis madu asli, masing-masing 10 pengukuran dari lebih dari satu botol.</p>
      </section>

      {msg && <div className="notice" role="status">{msg}</div>}

      <section className="glass card" style={{ padding: 0, overflow: "hidden" }}>
        {refs.length === 0 ? (
          <div className="empty">{loading ? "Memuat data…" : "Belum ada madu acuan."}</div>
        ) : (
          <div className="t-wrap">
            <table className="t" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Madu acuan</th>
                  <th scope="col">Asal</th>
                  <th scope="col">Sumber bunga</th>
                  <th scope="col" className="r">G25 rata-rata</th>
                  <th scope="col" className="r">Pengukuran</th>
                  <th scope="col" className="r">Kadar air</th>
                  <th scope="col">Status</th>
                  {isAdmin && <th scope="col">Rekam</th>}
                </tr>
              </thead>
              <tbody>
                {refs.map((r) => {
                  const s = stats[r.id] ?? { n: 0, mean: null };
                  const waiting = device?.next_reference_id === r.id;
                  const status = s.n >= r.target_count ? ["Lengkap", "chip chip-asli"] : s.n > 0 ? ["Kurang data", "chip chip-encer"] : ["Belum ada", "chip chip-netral"];
                  return (
                    <tr key={r.id}>
                      <th scope="row">{r.name}</th>
                      <td>{r.origin ?? <span className="muted">belum diisi</span>}</td>
                      <td>{r.flower ?? <span className="muted">belum diisi</span>}</td>
                      <td className="num">{s.mean === null ? "–" : num(s.mean) + " µS"}</td>
                      <td className="r">{s.n} / {r.target_count}</td>
                      <td className="r">{r.moisture_pct === null ? <span className="muted">–</span> : num(r.moisture_pct) + "%"}</td>
                      <td><span className={status[1]}>{status[0]}</span></td>
                      {isAdmin && (
                        <td>
                          {waiting ? (
                            <span className="chip chip-campuran">Menunggu MULAI</span>
                          ) : (
                            <button className="btn btn-glass btn-sm" onClick={() => record(r)}>Rekam ke baris ini</button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAdmin ? (
        <form className="glass card" onSubmit={addRef} style={{ display: "flex", flexDirection: "column", gap: 14, padding: 20 }}>
          <h2>Tambah madu acuan</h2>
          <div className="grid-auto" style={{ "--min": "200px" }}>
            <label className="field">Nama madu<input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="misal: Madu kelengkeng" /></label>
            <label className="field">Asal<input className="input" value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} placeholder="misal: Kampar, Riau" /></label>
            <label className="field">Sumber bunga<input className="input" value={form.flower} onChange={(e) => setForm({ ...form, flower: e.target.value })} placeholder="misal: Kelengkeng" /></label>
            <label className="field">Kadar air (%)<input className="input" inputMode="decimal" value={form.moisture_pct} onChange={(e) => setForm({ ...form, moisture_pct: e.target.value })} placeholder="opsional" /></label>
          </div>
          <button className="btn btn-honey" style={{ alignSelf: "flex-start" }}>Simpan madu acuan</button>
        </form>
      ) : (
        <div className="notice">Untuk menambah madu acuan dan merekam pengukuran ke barisnya, <Link href="/login">masuk sebagai admin</Link>.</div>
      )}

      <section className="grid-auto">
        <div className="glass card-tight"><b>1. Pastikan asli</b><p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>Beli langsung dari peternak atau ambil dari sarang, catat tanggal dan lokasinya.</p></div>
        <div className="glass card-tight"><b>2. Ukur 10 kali</b><p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>Klik "Rekam ke baris ini", lalu tekan MULAI di alat. Ulangi untuk setiap pengukuran.</p></div>
        <div className="glass card-tight"><b>3. Lengkapi kadar air</b><p className="muted small" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>Kalau ada refraktometer, isi kadar airnya sebagai ciri tambahan.</p></div>
      </section>
    </>
  );
}
