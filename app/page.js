"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import CurveChart from "@/components/CurveChart";
import { CATEGORY, CATEGORY_TITLE, num, pct, time, longDate, startOfTodayWIB } from "@/lib/format";

function summary(today) {
  if (today.length === 0) return "Belum ada pengujian hari ini. Celupkan probe ke sampel dan tekan tombol MULAI di alat.";
  const asli = today.filter((m) => m.category === "ASLI");
  const camp = today.filter((m) => m.category === "CAMPURAN");
  const tdk = today.filter((m) => m.category === "TIDAK_DIKENALI");
  const parts = [`Hari ini ada ${today.length} pengujian.`];
  if (asli.length) parts.push(`${asli.length} sampel terbaca madu asli (${asli.map((m) => m.sample_name).slice(0, 3).join(", ")}).`);
  if (camp.length)
    parts.push(
      `${camp.length} sampel terbaca campuran, dengan kemurnian ${camp
        .slice(0, 3)
        .map((m) => `${m.sample_name} ${pct(m.purity_pct)}`)
        .join(", ")}.`
    );
  if (tdk.length) parts.push(`${tdk.length} sampel berada di luar jangkauan kurva, jadi alat tidak menilai kemurniannya dan menyarankan uji laboratorium.`);
  return parts.join(" ");
}

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const [latest, setLatest] = useState([]);
  const [today, setToday] = useState([]);
  const [calib, setCalib] = useState(null);
  const [device, setDevice] = useState(null);
  const [nextName, setNextName] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    try {
    const [a, b, c, d] = await Promise.all([
      sb.from("measurements").select("*").order("created_at", { ascending: false }).limit(5),
      sb.from("measurements").select("*").gte("created_at", startOfTodayWIB()).order("created_at", { ascending: false }),
      sb.from("calibration").select("*").eq("device_id", DEVICE_ID).maybeSingle(),
      sb.from("devices").select("next_sample_name").eq("id", DEVICE_ID).maybeSingle(),
    ]);
    setLatest(a.data ?? []);
    setToday(b.data ?? []);
    setCalib(c.data ?? null);
    setDevice(d.data ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const sb = supabase();
    const ch = sb
      .channel("dash")
      .on("postgres_changes", { event: "*", schema: "public", table: "measurements" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "devices" }, load)
      .subscribe();
    return () => sb.removeChannel(ch);
  }, [load]);

  async function saveNextName(e) {
    e.preventDefault();
    setSaving(true);
    await supabase().from("devices").update({ next_sample_name: nextName.trim() || null }).eq("id", DEVICE_ID);
    setNextName("");
    setSaving(false);
    load();
  }

  const last = latest[0];
  const K = calib?.cell_k;
  const counts = {
    total: today.length,
    asli: today.filter((m) => m.category === "ASLI").length,
    camp: today.filter((m) => m.category === "CAMPURAN").length,
    tdk: today.filter((m) => m.category === "TIDAK_DIKENALI").length,
  };
  const purity = last?.purity_pct ?? null;
  const barColor = last?.category === "ASLI" ? "#2E9E57" : "#1F5FBF";

  return (
    <>
      <header className="page-head">
        <div>
          <div className="muted" style={{ fontSize: 14 }}>{longDate()}</div>
          <h1 className="title" style={{ marginTop: 4 }}>Dashboard</h1>
        </div>
        <div className="actions no-print">
          <Link href="/riwayat" className="btn btn-light">Lihat riwayat</Link>
          <button className="btn btn-dark" onClick={() => window.print()}>Unduh laporan PDF</button>
        </div>
      </header>

      <section className="grid-auto" style={{ "--min": "300px", "--gap": "24px" }}>
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {!last ? (
            <div className="empty">{loading ? "Memuat data…" : "Belum ada hasil dari alat. Tekan MULAI di alat HONEST untuk pengujian pertama."}</div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div className="muted" style={{ fontSize: 14, fontWeight: 600 }}>Hasil terakhir · {time(last.created_at)}</div>
                <span className={(CATEGORY[last.category]?.cls ?? "chip") + " chip-big"}>{CATEGORY_TITLE[last.category]}</span>
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{last.sample_name}</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 6 }}>
                  <span className="big-pct">{purity === null ? "–" : pct(purity)}</span>
                  <span className="muted">kemurnian</span>
                </div>
              </div>
              <div>
                <div className="bar"><div style={{ width: `${Math.max(0, Math.min(100, purity ?? 0))}%`, background: barColor }} /></div>
                <div className="muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 6 }}>
                  <span>0% (sirup)</span>
                  <span>Batas asli ≥ {100 - (calib?.batas_asli ?? 3)}%</span>
                  <span>100%</span>
                </div>
              </div>
              <div className="grid-auto" style={{ "--min": "120px", "--gap": "12px" }}>
                <div className="metric"><div className="stat-label" style={{ fontSize: 12 }}>Suhu madu</div><div className="metric-value">{num(last.temp_c)} °C</div></div>
                <div className="metric"><div className="stat-label" style={{ fontSize: 12 }}>G25</div><div className="metric-value">{num(last.g25_us)} µS</div></div>
                <div className="metric"><div className="stat-label" style={{ fontSize: 12 }}>Daya hantar jenis</div><div className="metric-value">{K && last.g25_us ? num(last.g25_us * K, 0) + " µS/cm" : "–"}</div></div>
              </div>
            </>
          )}
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <h2>Posisi sampel hari ini pada kurva kalibrasi</h2>
            <div className="muted" style={{ fontSize: 12 }}>G25 (µS) terhadap kadar sirup (%)</div>
          </div>
          <CurveChart
            curve={calib?.curve ?? []}
            samples={today.map((m) => ({ name: m.sample_name, g: m.g25_us, syrup: m.syrup_pct, category: m.category }))}
          />
          <div className="muted" style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12 }}>
            <span className="row-center"><span style={{ width: 16, height: 3, background: "#8A5000" }} />Kurva kalibrasi</span>
            <span className="row-center"><span style={{ width: 10, height: 10, borderRadius: 5, background: "#2E9E57" }} />Asli</span>
            <span className="row-center"><span style={{ width: 10, height: 10, borderRadius: 5, background: "#1F5FBF" }} />Campuran</span>
            <span className="row-center"><span style={{ width: 10, height: 10, borderRadius: 5, border: "2px dashed #5A6472" }} />Tidak dikenali</span>
          </div>
        </div>
      </section>

      <section className="grid-auto" style={{ "--min": "180px" }}>
        <div className="card card-tight"><div className="stat-label">Pengujian hari ini</div><div className="stat-value">{counts.total}</div></div>
        <div className="card card-tight"><div className="stat-label" style={{ color: "#1D6B36", fontWeight: 600 }}>Madu asli</div><div className="stat-value">{counts.asli}</div></div>
        <div className="card card-tight"><div className="stat-label" style={{ color: "#1F4F99", fontWeight: 600 }}>Madu campuran</div><div className="stat-value">{counts.camp}</div></div>
        <div className="card card-tight"><div className="stat-label" style={{ fontWeight: 600 }}>Tidak dikenali</div><div className="stat-value">{counts.tdk}</div></div>
      </section>

      <section className="flex-wrap">
        <div className="card" style={{ flex: "2 1 560px", minWidth: 0, padding: "20px 20px 8px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, padding: "0 4px" }}>
            <h2>Pengujian terbaru</h2>
            <Link href="/riwayat" style={{ fontSize: 14, fontWeight: 600 }}>Semua riwayat</Link>
          </div>
          {latest.length === 0 ? (
            <div className="empty">Belum ada data.</div>
          ) : (
            <div className="t-wrap">
              <table className="t" style={{ minWidth: 620 }}>
                <thead>
                  <tr>
                    <th scope="col">Jam</th>
                    <th scope="col">Sampel</th>
                    <th scope="col" className="r">Suhu</th>
                    <th scope="col" className="r">G25 (µS)</th>
                    <th scope="col" className="r">Kemurnian</th>
                    <th scope="col">Hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {latest.map((m) => (
                    <tr key={m.id}>
                      <td className="mono">{time(m.created_at)}</td>
                      <th scope="row">{m.sample_name}</th>
                      <td className="r">{num(m.temp_c)} °C</td>
                      <td className="num">{num(m.g25_us)}</td>
                      <td className="r" style={{ fontWeight: 700 }}>{pct(m.purity_pct)}</td>
                      <td><span className={CATEGORY[m.category]?.cls}>{CATEGORY[m.category]?.label}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card card-dark" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2>Ringkasan hari ini</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "#DDE3EA" }}>{summary(today)}</p>
            <Link href="/tanya-ai" className="btn btn-honey">Tanya AI tentang hasil ini</Link>
          </div>

          <div className="card no-print" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2>Nama sampel berikutnya</h2>
            <p className="muted small" style={{ margin: 0 }}>
              Hasil pengujian berikutnya dari alat akan memakai nama ini.
              {device?.next_sample_name ? <> Sekarang: <b style={{ color: "#16202A" }}>{device.next_sample_name}</b></> : " Belum diisi; nama otomatis dipakai."}
            </p>
            {isAdmin ? (
              <form onSubmit={saveNextName} style={{ display: "flex", gap: 8 }}>
                <label htmlFor="next" style={{ position: "absolute", left: -9999 }}>Nama sampel berikutnya</label>
                <input id="next" className="input" value={nextName} onChange={(e) => setNextName(e.target.value)} placeholder="misal: Madu hutan Dumai" />
                <button className="btn btn-dark" disabled={saving}>Simpan</button>
              </form>
            ) : (
              <Link href="/login" className="small">Masuk sebagai admin untuk mengisi</Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
