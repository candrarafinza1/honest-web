"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import Segmented from "@/components/Segmented";
import { CATEGORY, num, pct, dateTime, meanSd, toCsv } from "@/lib/format";

function wibDate(offsetDays = 0) {
  const d = new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

const FILTERS = [
  { value: "", label: "Semua" },
  { value: "ASLI", label: "Asli" },
  { value: "CAMPURAN", label: "Campuran" },
  { value: "TIDAK_DIKENALI", label: "Tidak dikenali" },
  { value: "LAIN", label: "Lainnya" },
];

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
    try {
      const start = new Date(from + "T00:00:00+07:00").toISOString();
      const end = new Date(to + "T23:59:59+07:00").toISOString();
      const [{ data }, c] = await Promise.all([
        sb.from("measurements").select("*").gte("created_at", start).lte("created_at", end).order("created_at", { ascending: false }).limit(1000),
        sb.from("calibration").select("*").eq("device_id", DEVICE_ID).maybeSingle(),
      ]);
      setRows(data ?? []);
      setCalib(c.data ?? null);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
    const sb = supabase();
    const ch = sb.channel("riwayat").on("postgres_changes", { event: "*", schema: "public", table: "measurements" }, load).subscribe();
    return () => sb.removeChannel(ch);
  }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (cat === "LAIN" && ["ASLI", "CAMPURAN", "TIDAK_DIKENALI"].includes(r.category)) return false;
      if (cat && cat !== "LAIN" && r.category !== cat) return false;
      return !s || (r.sample_name ?? "").toLowerCase().includes(s);
    });
  }, [rows, q, cat]);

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
          <p className="lead">Semua hasil dari HONEST-01, siap diunduh untuk tabel karya tulis.</p>
        </div>
        <div className="actions no-print">
          <button className="btn btn-glass" onClick={downloadCsv} disabled={shown.length === 0}>Unduh CSV</button>
          <button className="btn btn-honey" onClick={() => window.print()}>Unduh laporan</button>
        </div>
      </header>

      <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <Segmented label="Saring hasil" options={FILTERS} value={cat} onChange={setCat} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <label className="sr-only" htmlFor="cari">Cari sampel</label>
          <input id="cari" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama sampel" style={{ width: 200, borderRadius: 999 }} />
          <label className="sr-only" htmlFor="dari">Dari tanggal</label>
          <input id="dari" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 160, borderRadius: 999 }} />
          <span className="faint">sampai</span>
          <label className="sr-only" htmlFor="sampai">Sampai tanggal</label>
          <input id="sampai" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 160, borderRadius: 999 }} />
        </div>
      </div>

      <section className="glass" style={{ borderRadius: 28, padding: "8px 8px 0", overflow: "hidden" }}>
        {shown.length === 0 ? (
          <div className="empty">{loading ? "Memuat data…" : "Tidak ada pengujian yang cocok. Ubah filter atau rentang tanggal."}</div>
        ) : (
          <div className="t-wrap">
            <table className="t" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Sampel</th>
                  <th scope="col" className="r">Suhu</th>
                  <th scope="col" className="r">G25 (µS)</th>
                  <th scope="col" style={{ width: "18%" }}>Kemurnian</th>
                  <th scope="col">Hasil</th>
                  {isAdmin && <th scope="col" className="no-print">Kelola</th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => {
                  const k = (r.category === "ASLI" || r.category === "CAMPURAN") && r.purity_pct !== null;
                  return (
                    <tr key={r.id} style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
                      <td className="muted" style={{ whiteSpace: "nowrap" }}>{dateTime(r.created_at)}</td>
                      <th scope="row">
                        {editing === r.id ? (
                          <form onSubmit={(e) => { e.preventDefault(); saveName(r.id); }} style={{ display: "flex", gap: 6 }}>
                            <input className="input" style={{ minHeight: 38 }} aria-label="Nama sampel" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                            <button className="btn btn-honey btn-sm">Simpan</button>
                          </form>
                        ) : (
                          r.sample_name
                        )}
                      </th>
                      <td className="r" style={{ whiteSpace: "nowrap" }}>{num(r.temp_c)} °C{r.temp_ok === false ? "*" : ""}</td>
                      <td className="num">{num(r.g25_us)}</td>
                      <td>
                        <div className="row-center" style={{ gap: 10 }}>
                          <div className="minibar"><div style={{ width: k ? `${Math.max(0, Math.min(100, r.purity_pct))}%` : 0 }} /></div>
                          <span style={{ fontWeight: 700, minWidth: 40, textAlign: "right" }}>{k ? pct(r.purity_pct) : "?"}</span>
                        </div>
                      </td>
                      <td><span className={CATEGORY[r.category]?.cls}>{CATEGORY[r.category]?.label}</span></td>
                      {isAdmin && (
                        <td className="no-print" style={{ whiteSpace: "nowrap" }}>
                          <button className="btn btn-glass btn-sm" onClick={() => { setEditing(r.id); setEditName(r.sample_name ?? ""); }}>Ubah nama</button>{" "}
                          <button className="btn btn-danger btn-sm" onClick={() => remove(r.id)}>Hapus</button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="faint" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, padding: "14px 16px", borderTop: "1px solid rgba(255,225,180,0.10)", fontSize: 13 }}>
          <span>Menampilkan {shown.length} dari {rows.length} pengujian</span>
          <span>* sensor suhu tidak terbaca, alat memakai 25 °C</span>
        </div>
      </section>

      <section className="grid-auto">
        <div className="glass card-tight">
          <div className="stat-label">Rata-rata G25 sampel asli ({asliStats.n} pengujian)</div>
          <div className="stat-value">{asliStats.mean === null ? "–" : num(asliStats.mean) + " µS"}</div>
          <div className="faint small" style={{ marginTop: 4 }}>
            {asliStats.sd === null ? "Perlu minimal 2 pengujian" : `Simpangan baku ${num(asliStats.sd)} µS, atau ${num((asliStats.sd / asliStats.mean) * 100)}%`}
          </div>
        </div>
        <div className="glass card-tight">
          <div className="stat-label">Kurva kalibrasi aktif</div>
          <div className="stat-value">{calib?.curve?.length ?? 0} titik</div>
          <div className="faint small" style={{ marginTop: 4 }}>Versi kalibrasi {calib?.version ?? "–"}</div>
        </div>
        <div className="glass card-tight">
          <div className="stat-label">Cek larutan KCl terakhir</div>
          <div className="stat-value" style={{ fontSize: 26 }}>{calib?.kcl_checked_at ? dateTime(calib.kcl_checked_at) : "Belum pernah"}</div>
          <div className="faint small" style={{ marginTop: 4 }}>Ukur KCl 147 µS/cm setiap awal hari pengujian</div>
        </div>
      </section>
    </>
  );
}
