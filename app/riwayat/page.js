"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import { CATEGORY, num, pct, dateTime, meanSd, toCsv } from "@/lib/format";

function wibDate(offsetDays = 0) {
  const d = new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function Riwayat() {
  const { isAdmin } = useAuth();
  const [rows, setRows] = useState([]);
  const [calib, setCalib] = useState(null);
  const [q, setQ] = useState("");
  const [from, setFrom] = useState(wibDate(-30));
  const [to, setTo] = useState(wibDate(0));
  const [cat, setCat] = useState("");
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    const start = new Date(from + "T00:00:00+07:00").toISOString();
    const end = new Date(to + "T23:59:59+07:00").toISOString();
    let query = sb.from("measurements").select("*").gte("created_at", start).lte("created_at", end).order("created_at", { ascending: false }).limit(1000);
    if (cat) query = query.eq("category", cat);
    const [{ data }, c] = await Promise.all([query, sb.from("calibration").select("*").eq("device_id", DEVICE_ID).maybeSingle()]);
    setRows(data ?? []);
    setCalib(c.data ?? null);
    setLoading(false);
  }, [from, to, cat]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => (r.sample_name ?? "").toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const asliStats = meanSd(shown.filter((r) => r.category === "ASLI").map((r) => r.g25_us));

  function downloadCsv() {
    const blob = new Blob([toCsv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `honest-riwayat-${from}-sd-${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function saveName(id) {
    await supabase().from("measurements").update({ sample_name: editName.trim() || null }).eq("id", id);
    setEditing(null);
    load();
  }

  async function remove(id) {
    if (!window.confirm("Hapus hasil pengujian ini?")) return;
    await supabase().from("measurements").delete().eq("id", id);
    load();
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="title">Riwayat pengujian</h1>
          <p className="lead">Semua hasil yang dikirim alat. Data bisa diunduh untuk tabel dan grafik karya tulis.</p>
        </div>
        <div className="actions no-print">
          <button className="btn btn-light" onClick={downloadCsv} disabled={shown.length === 0}>Unduh CSV</button>
          <button className="btn btn-dark" onClick={() => window.print()}>Unduh laporan PDF</button>
        </div>
      </header>

      <form className="card card-tight no-print" onSubmit={(e) => e.preventDefault()} style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
        <label className="field" style={{ flex: "2 1 240px" }}>Cari sampel
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama sampel" />
        </label>
        <label className="field" style={{ flex: "1 1 160px" }}>Dari tanggal
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field" style={{ flex: "1 1 160px" }}>Sampai tanggal
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field" style={{ flex: "1 1 160px" }}>Hasil
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Semua hasil</option>
            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
      </form>

      <section className="card" style={{ padding: 0, overflow: "hidden" }}>
        {shown.length === 0 ? (
          <div className="empty">{loading ? "Memuat data…" : "Tidak ada pengujian pada rentang ini."}</div>
        ) : (
          <div className="t-wrap">
            <table className="t" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Sampel</th>
                  <th scope="col" className="r">Suhu</th>
                  <th scope="col" className="r">G (µS)</th>
                  <th scope="col" className="r">G25 (µS)</th>
                  <th scope="col" className="r">Sirup</th>
                  <th scope="col" className="r">Kemurnian</th>
                  <th scope="col">Hasil</th>
                  {isAdmin && <th scope="col" className="no-print">Kelola</th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ fontSize: 13, whiteSpace: "nowrap" }}>{dateTime(r.created_at)}</td>
                    <th scope="row">
                      {editing === r.id ? (
                        <form onSubmit={(e) => { e.preventDefault(); saveName(r.id); }} style={{ display: "flex", gap: 6 }}>
                          <input className="input" style={{ minHeight: 36 }} aria-label="Nama sampel" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                          <button className="btn btn-dark btn-sm">Simpan</button>
                        </form>
                      ) : (
                        r.sample_name
                      )}
                    </th>
                    <td className="r" style={{ whiteSpace: "nowrap" }}>{num(r.temp_c)} °C{r.temp_ok === false ? " *" : ""}</td>
                    <td className="num">{num(r.g_us)}</td>
                    <td className="num">{num(r.g25_us)}</td>
                    <td className="r">{r.syrup_pct === null ? "–" : num(r.syrup_pct) + "%"}</td>
                    <td className="r" style={{ fontWeight: 700 }}>{pct(r.purity_pct)}</td>
                    <td><span className={CATEGORY[r.category]?.cls}>{CATEGORY[r.category]?.label}</span></td>
                    {isAdmin && (
                      <td className="no-print" style={{ whiteSpace: "nowrap" }}>
                        <button className="btn btn-light btn-sm" onClick={() => { setEditing(r.id); setEditName(r.sample_name ?? ""); }}>Ubah nama</button>{" "}
                        <button className="btn btn-danger btn-sm" onClick={() => remove(r.id)}>Hapus</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="muted" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, padding: "12px 16px", borderTop: "1px solid #E2E5EA", fontSize: 13 }}>
          <span>Menampilkan {shown.length} pengujian</span>
          <span>* sensor suhu tidak terbaca, alat memakai 25 °C</span>
        </div>
      </section>

      <section className="grid-auto">
        <div className="card card-tight">
          <div className="stat-label">Rata-rata G25 sampel asli ({asliStats.n} pengujian)</div>
          <div className="stat-value" style={{ fontSize: 26 }}>{asliStats.mean === null ? "–" : num(asliStats.mean) + " µS"}</div>
          <div className="muted small">
            {asliStats.sd === null ? "Perlu minimal 2 pengujian" : `Simpangan baku ${num(asliStats.sd)} µS (${num((asliStats.sd / asliStats.mean) * 100)}%)`}
          </div>
        </div>
        <div className="card card-tight">
          <div className="stat-label">Titik kurva kalibrasi aktif</div>
          <div className="stat-value" style={{ fontSize: 26 }}>{calib?.curve?.length ?? 0} titik</div>
          <div className="muted small">Versi kalibrasi {calib?.version ?? "–"}</div>
        </div>
        <div className="card card-tight">
          <div className="stat-label">Cek larutan KCl terakhir</div>
          <div className="stat-value" style={{ fontSize: 26 }}>{calib?.kcl_checked_at ? dateTime(calib.kcl_checked_at) : "Belum pernah"}</div>
          <div className="muted small">Ukur KCl 147 µS/cm setiap awal hari pengujian</div>
        </div>
      </section>
    </>
  );
}
