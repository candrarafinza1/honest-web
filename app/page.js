"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import HoneyCell from "@/components/HoneyCell";
import CurveChart from "@/components/CurveChart";
import { CATEGORY, num, pct, time, longDate, startOfTodayWIB } from "@/lib/format";

function verdict(m, refG) {
  if (!m) return "";
  switch (m.category) {
    case "ASLI": {
      const diff = refG && m.g25_us ? Math.abs((m.g25_us - refG) / refG) * 100 : null;
      return diff === null
        ? "Daya hantar listriknya cocok dengan madu acuan. Tidak ada tanda campuran sirup gula."
        : `Daya hantar listriknya hanya ${num(diff, 0)}% berbeda dari madu acuan. Tidak ada tanda campuran sirup gula.`;
    }
    case "CAMPURAN":
      return `Terbaca sekitar ${num(m.syrup_pct)}% sirup gula. Ketelitian alat sekitar ±3% kadar sirup.`;
    case "TIDAK_DIKENALI":
      return "Daya hantarnya lebih rendah dari sirup murni, jadi di luar jangkauan kurva. Ini bukan bukti palsu; perlu uji laboratorium.";
    case "ENCER":
      return "Daya hantarnya jauh di atas madu acuan. Kemungkinan kadar airnya tinggi atau madu sudah diencerkan.";
    case "PROBE_KERING":
      return "Probe tidak tercelup saat pengukuran. Celupkan probe sampai batas lalu ulangi.";
    case "CEK_PROBE":
      return "Kedua elektroda terbaca tersambung. Periksa probe sebelum mengukur lagi.";
    default:
      return "";
  }
}

function summary(list) {
  if (list.length === 0) return "Belum ada pengujian hari ini. Celupkan probe ke sampel dan tekan tombol MULAI di alat.";
  const asli = list.filter((m) => m.category === "ASLI");
  const camp = list.filter((m) => m.category === "CAMPURAN");
  const tdk = list.filter((m) => m.category === "TIDAK_DIKENALI");
  const parts = [];
  if (asli.length) parts.push(`${asli.map((m) => m.sample_name).slice(0, 2).join(" dan ")} cocok dengan madu acuan, tanpa tanda campuran sirup.`);
  if (camp.length) parts.push(`${camp.length} sampel terbaca campuran, dengan kemurnian ${camp.slice(0, 3).map((m) => pct(m.purity_pct)).join(", ")}.`);
  if (tdk.length) parts.push(`${tdk.length} sampel di luar jangkauan kurva, jadi alat menyarankan uji laboratorium.`);
  return parts.join(" ") || `Ada ${list.length} pengujian hari ini.`;
}

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const [list, setList] = useState([]);
  const [isToday, setIsToday] = useState(true);
  const [selId, setSelId] = useState(null);
  const [calib, setCalib] = useState(null);
  const [device, setDevice] = useState(null);
  const [nextName, setNextName] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    try {
      const [today, c, d] = await Promise.all([
        sb.from("measurements").select("*").gte("created_at", startOfTodayWIB()).order("created_at", { ascending: false }).limit(20),
        sb.from("calibration").select("*").eq("device_id", DEVICE_ID).maybeSingle(),
        sb.from("devices").select("next_sample_name").eq("id", DEVICE_ID).maybeSingle(),
      ]);
      let rows = today.data ?? [];
      let todayFlag = true;
      if (rows.length === 0) {
        const recent = await sb.from("measurements").select("*").order("created_at", { ascending: false }).limit(5);
        rows = recent.data ?? [];
        todayFlag = false;
      }
      setList(rows);
      setIsToday(todayFlag);
      setCalib(c.data ?? null);
      setDevice(d.data ?? null);
      setSelId((prev) => (prev && rows.some((r) => r.id === prev) ? prev : rows[0]?.id ?? null));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const sb = supabase();
    const ch = sb
      .channel("dash")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "measurements" }, (payload) => {
        setSelId(payload.new.id);
        load();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "measurements" }, load)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "measurements" }, load)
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

  const sel = list.find((m) => m.id === selId) ?? list[0] ?? null;
  const refG = calib?.curve?.find((c) => c.p === 0)?.g ?? null;
  const K = calib?.cell_k;
  const look = sel ? CATEGORY[sel.category] : null;
  const known = sel && (sel.category === "ASLI" || sel.category === "CAMPURAN") && sel.purity_pct !== null;

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="title">Hasil uji hari ini</h1>
          <p className="lead">{longDate()}. Pilih sampel untuk melihat detailnya.</p>
        </div>
        <div className="actions no-print">
          <span className="glass row-center" style={{ minHeight: 44, padding: "0 16px", borderRadius: 999, fontSize: 14, fontWeight: 600 }}>
            <span className="led on" />
            Data masuk langsung dari alat
          </span>
          <button className="btn btn-honey" onClick={() => window.print()}>Unduh laporan</button>
        </div>
      </header>

      <section className="glass" aria-label="Sampel terpilih" style={{ borderRadius: 32, padding: 28, display: "flex", flexWrap: "wrap", gap: 32, alignItems: "center" }}>
        {!sel ? (
          <div className="empty" style={{ width: "100%" }}>
            {loading ? "Memuat data…" : "Belum ada hasil dari alat. Celupkan probe ke sampel dan tekan MULAI di alat HONEST."}
          </div>
        ) : (
          <>
            <div style={{ flex: "0 0 240px", margin: "0 auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              <div id="hero-cell" style={{ width: 240, lineHeight: 0 }}>
                <HoneyCell purity={sel.purity_pct} category={sel.category} />
              </div>
              <div className="muted small">Tinggi madu = persen kemurnian</div>
            </div>

            <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="row-center" style={{ gap: 12, flexWrap: "wrap" }}>
                <span className={look?.cls + " chip-big"}>{look?.label}</span>
                <span className="muted" style={{ fontSize: 14 }}>Diuji pukul {time(sel.created_at)}</span>
              </div>
              <h2 className="display" style={{ fontWeight: 700, fontSize: 30, letterSpacing: "-0.01em" }}>{sel.sample_name}</h2>
              <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span className="display" style={{ fontWeight: 800, fontSize: 104, lineHeight: 0.9, letterSpacing: "-0.04em", color: known ? "#FFF6EA" : "#CFC3B6" }}>
                  {known ? pct(sel.purity_pct) : "?"}
                </span>
                <span className="muted">kemurnian</span>
              </div>
              <p style={{ margin: 0, maxWidth: "46ch", fontSize: 15, lineHeight: 1.6, color: "#E9DCCB" }}>{verdict(sel, refG)}</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "14px 0", borderTop: "1px solid rgba(255,225,180,0.14)", paddingTop: 16 }}>
                <Metric label="Suhu" value={`${num(sel.temp_c)} °C${sel.temp_ok === false ? "*" : ""}`} />
                <Metric label="G25" value={`${num(sel.g25_us)} µS`} border />
                <Metric label="Daya hantar" value={K && sel.g25_us ? `${num(sel.g25_us * K, 0)} µS/cm` : "–"} />
                <Metric label="Kadar sirup" value={sel.syrup_pct === null ? (sel.category === "TIDAK_DIKENALI" ? "di luar kurva" : "–") : `${num(sel.syrup_pct)}%`} border />
              </div>
            </div>

            <div style={{ flex: "1 1 280px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "0 6px 6px" }}>
                <h3 style={{ fontSize: 15, fontWeight: 700 }}>{isToday ? `${list.length} sampel hari ini` : "Pengujian terakhir"}</h3>
                <Link href="/riwayat" style={{ fontSize: 13, fontWeight: 600 }}>Semua riwayat</Link>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 340, overflowY: "auto", paddingRight: 4 }}>
                {list.map((m) => {
                  const dot = m.category === "ASLI" ? "#7EE2B0" : m.category === "CAMPURAN" ? "#8EC5FF" : m.category === "ENCER" || m.category === "CEK_PROBE" ? "#FF9C8A" : "#CFC3B6";
                  const k = (m.category === "ASLI" || m.category === "CAMPURAN") && m.purity_pct !== null;
                  return (
                    <button key={m.id} className="pick" aria-pressed={m.id === sel.id} onClick={() => setSelId(m.id)}>
                      <span style={{ width: 10, height: 10, borderRadius: 5, flex: "0 0 10px", background: dot, boxShadow: `0 0 10px ${dot}` }} />
                      <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.sample_name}</span>
                        <span className="faint" style={{ display: "block", fontSize: 12, marginTop: 2 }}>{time(m.created_at)}, {CATEGORY[m.category]?.label}</span>
                      </span>
                      <span className="display" style={{ fontWeight: 700, fontSize: 18 }}>{k ? pct(m.purity_pct) : "?"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      <section className="flex-wrap">
        <div className="glass card" style={{ flex: "3 1 520px", minWidth: 0, paddingBottom: 16, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
            <h3>Letak sampel pada kurva kalibrasi</h3>
            <span className="faint small">G25 (µS) terhadap kadar sirup</span>
          </div>
          <CurveChart curve={calib?.curve ?? []} selected={sel ? { g: sel.g25_us, syrup: sel.syrup_pct, category: sel.category } : null} />
        </div>

        <div style={{ flex: "2 1 300px", display: "flex", flexDirection: "column", gap: 24 }}>
          <div className="glass card" style={{ display: "flex", flexDirection: "column", gap: 14, flex: "1 1 auto" }}>
            <div className="row-center" style={{ gap: 10 }}>
              <span style={{ width: 36, height: 36, borderRadius: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #FFD36E, #F0A02A)", color: "#2A1806" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></svg>
              </span>
              <h3>Ringkasan {isToday ? "hari ini" : "terakhir"}</h3>
            </div>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: "#E9DCCB" }}>{summary(list)}</p>
            <Link href="/tanya-ai" className="btn btn-glass" style={{ marginTop: "auto", borderRadius: 16 }}>Tanya lebih lanjut ke AI</Link>
          </div>

          <div className="glass card no-print" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h3>Nama sampel berikutnya</h3>
            <p className="muted small" style={{ margin: 0, lineHeight: 1.5 }}>
              Hasil berikutnya dari alat akan memakai nama ini.{" "}
              {device?.next_sample_name ? <>Sekarang: <b style={{ color: "#FFF6EA" }}>{device.next_sample_name}</b></> : "Kalau kosong, nama otomatis dipakai."}
            </p>
            {isAdmin ? (
              <form onSubmit={saveNextName} style={{ display: "flex", gap: 8 }}>
                <label htmlFor="next" className="sr-only">Nama sampel berikutnya</label>
                <input id="next" className="input" value={nextName} onChange={(e) => setNextName(e.target.value)} placeholder="misal: Madu hutan Dumai" />
                <button className="btn btn-honey" disabled={saving}>Simpan</button>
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

function Metric({ label, value, border }) {
  return (
    <div style={border ? { paddingLeft: 16, borderLeft: "1px solid rgba(255,225,180,0.12)" } : { paddingRight: 12 }}>
      <div className="faint" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}
