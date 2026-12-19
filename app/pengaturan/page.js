"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { useAuth } from "@/components/Shell";
import { dateTime } from "@/lib/format";

const toStr = (v) => (v === null || v === undefined ? "" : String(v).replace(".", ","));
const toNum = (s) => {
  const n = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export default function Pengaturan() {
  const { isAdmin } = useAuth();
  const [device, setDevice] = useState(null);
  const [calib, setCalib] = useState(null);
  const [points, setPoints] = useState([]);
  const [asli, setAsli] = useState("");
  const [encer, setEncer] = useState("");
  const [k, setK] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = supabase();
    const [d, c] = await Promise.all([
      sb.from("devices").select("id, name, firmware, wifi_ssid, last_seen").eq("id", DEVICE_ID).maybeSingle(),
      sb.from("calibration").select("*").eq("device_id", DEVICE_ID).maybeSingle(),
    ]);
    setDevice(d.data);
    setCalib(c.data);
    if (c.data) {
      setPoints(c.data.curve.map((p) => ({ p: toStr(p.p), g: toStr(p.g) })));
      setAsli(toStr(c.data.batas_asli));
      setEncer(toStr(Math.round(c.data.batas_encer * 100)));
      setK(toStr(c.data.cell_k));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const curve = points.map((x) => ({ p: toNum(x.p), g: toNum(x.g) }));
    if (curve.some((x) => x.p === null || x.g === null)) return setErr("Semua titik harus berisi angka.");
    curve.sort((a, b) => a.p - b.p);
    if (curve.length < 2 || curve[0].p !== 0) return setErr("Kurva perlu minimal 2 titik dan harus dimulai dari 0% (madu asli).");
    for (let i = 1; i < curve.length; i++) {
      if (curve[i].p === curve[i - 1].p) return setErr("Ada dua titik dengan kadar sirup yang sama.");
      if (curve[i].g >= curve[i - 1].g) return setErr("G25 harus makin kecil saat kadar sirup makin besar. Periksa lagi angkanya.");
    }
    const { error } = await supabase()
      .from("calibration")
      .update({
        curve,
        batas_asli: toNum(asli) ?? 3,
        batas_encer: (toNum(encer) ?? 110) / 100,
        cell_k: toNum(k),
      })
      .eq("device_id", DEVICE_ID);
    if (error) setErr("Gagal menyimpan: " + error.message);
    else setMsg("Tersimpan. Alat memakai angka baru setelah pengujian berikutnya atau saat dinyalakan ulang.");
    load();
  }

  async function kclDone() {
    await supabase().from("calibration").update({ kcl_checked_at: new Date().toISOString() }).eq("device_id", DEVICE_ID);
    load();
  }

  const online = device?.last_seen && Date.now() - new Date(device.last_seen).getTime() < 15 * 60 * 1000;
  const ro = !isAdmin;

  return (
    <>
      <header className="page-head">
        <div>
        <h1 className="title">Pengaturan alat</h1>
        <p className="lead">Status alat dan angka kalibrasi. Perubahan dikirim ke alat lewat WiFi, tanpa upload kode ulang.</p>
        </div>
      </header>

      <section className="glass card grid-auto" style={{ "--min": "180px", "--gap": "20px", padding: 20 }} aria-label="Status alat">
        <div><div className="stat-label">Nama alat</div><div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{device?.name ?? DEVICE_ID}</div></div>
        <div><div className="stat-label">Koneksi</div><div className="row-center" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}><span className={online ? "led on" : "led off"} />{online ? "Online" : "Offline"}</div></div>
        <div><div className="stat-label">Jaringan WiFi</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{device?.wifi_ssid ?? "–"}</div></div>
        <div><div className="stat-label">Versi program</div><div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{device?.firmware ?? "–"}</div></div>
        <div><div className="stat-label">Terakhir terlihat</div><div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{device?.last_seen ? dateTime(device.last_seen) : "Belum pernah"}</div></div>
      </section>

      {!isAdmin && <div className="notice">Kamu sedang melihat saja. Untuk mengubah kalibrasi, <Link href="/login">masuk sebagai admin</Link>.</div>}

      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div className="flex-wrap">
          <section className="glass card" style={{ flex: "3 1 480px", minWidth: 0, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <h2>Kurva kalibrasi</h2>
              <p className="muted small" style={{ margin: "4px 0 0" }}>Isi rata-rata G25 dari 3 ulangan tiap sampel campuran. Versi aktif: {calib?.version ?? "–"}.</p>
            </div>
            <div className="t-wrap">
              <table className="t" style={{ minWidth: 440 }}>
                <thead>
                  <tr>
                    <th scope="col">Titik</th>
                    <th scope="col">Kadar sirup (%)</th>
                    <th scope="col">G25 rata-rata (µS)</th>
                    {!ro && <th scope="col"><span className="sr-only">Hapus</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {points.map((pt, i) => (
                    <tr key={i}>
                      <th scope="row">{i === 0 ? "Madu asli" : i === points.length - 1 ? "Sirup / akhir" : `Campuran ${i}`}</th>
                      <td><input className="input mono" style={{ width: 110, minHeight: 40 }} aria-label={`Kadar sirup titik ${i + 1}`} value={pt.p} readOnly={ro} onChange={(e) => setPoints(points.map((x, j) => (j === i ? { ...x, p: e.target.value } : x)))} /></td>
                      <td><input className="input mono" style={{ width: 140, minHeight: 40 }} aria-label={`G25 titik ${i + 1}`} value={pt.g} readOnly={ro} onChange={(e) => setPoints(points.map((x, j) => (j === i ? { ...x, g: e.target.value } : x)))} /></td>
                      {!ro && (
                        <td><button type="button" className="btn btn-danger btn-sm" onClick={() => setPoints(points.filter((_, j) => j !== i))} disabled={points.length <= 2}>Hapus</button></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!ro && (
              <button type="button" className="btn btn-glass btn-sm" style={{ alignSelf: "flex-start", borderStyle: "dashed" }} onClick={() => setPoints([...points, { p: "", g: "" }])}>
                + Tambah titik (misal 10% atau 30%)
              </button>
            )}
          </section>

          <section className="glass card" style={{ flex: "2 1 320px", padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
            <h2>Batas dan konstanta</h2>
            <label className="field">Batas madu asli (kadar sirup maksimal, %)
              <input className="input" value={asli} readOnly={ro} onChange={(e) => setAsli(e.target.value)} />
            </label>
            <label className="field">Batas madu encer (% dari G25 madu asli)
              <input className="input" value={encer} readOnly={ro} onChange={(e) => setEncer(e.target.value)} />
            </label>
            <label className="field">Konstanta sel K (cm⁻¹)
              <input className="input mono" value={k} readOnly={ro} onChange={(e) => setK(e.target.value)} />
            </label>
            <div className="muted small" style={{ lineHeight: 1.5 }}>
              K = 147 ÷ G25 larutan KCl 0,001 M. Terakhir dicek: {calib?.kcl_checked_at ? dateTime(calib.kcl_checked_at) : "belum pernah"}.
            </div>
            {!ro && <button type="button" className="btn btn-glass btn-sm" style={{ alignSelf: "flex-start" }} onClick={kclDone}>Tandai: KCl sudah dicek hari ini</button>}
          </section>
        </div>

        {err && <div className="error" role="alert">{err}</div>}
        {msg && <div className="notice" role="status">{msg}</div>}

        {!ro && (
          <div className="actions" style={{ alignItems: "center" }}>
            <button className="btn btn-honey">Simpan dan kirim ke alat</button>
            <button type="button" className="btn btn-glass" onClick={load}>Batalkan perubahan</button>
          </div>
        )}
      </form>
    </>
  );
}
