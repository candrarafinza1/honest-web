import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY, DEVICE_ID } from "@/lib/supabase";

export const runtime = "nodejs";

const SYSTEM = `Kamu adalah asisten AI untuk HONEST (Honey Electrical Sensing Tool), alat uji kemurnian madu buatan siswa SMA untuk lomba karya tulis ilmiah.

Cara kerja alat: dua elektroda baut stainless dicelup ke madu, ESP32 mengalirkan arus bolak-balik dan mengukur hambatan. Hasilnya konduktansi G (mikroSiemens), dikoreksi ke 25 °C menjadi G25 = G / (1 + 0,02 × (T − 25)). G25 dibandingkan dengan kurva kalibrasi (madu acuan dicampur sirup gula 0%, 20%, 50%, 100%) untuk memperkirakan kadar sirup. Kemurnian = 100 − kadar sirup. Sirup ≤ batas asli dianggap MADU ASLI. G25 di bawah sirup murni = TIDAK DIKENALI. G25 jauh di atas madu acuan = MADU ENCER.

Aturan menjawab:
- Jawab dalam bahasa Indonesia sehari-hari, singkat dan jelas, cocok untuk siswa SMA.
- Pakai hanya data yang diberikan di bawah. Sebut angka dan nama sampel yang tepat. Jangan mengarang data.
- Jangan pernah menyatakan sebuah merek madu palsu. Hasil TIDAK DIKENALI berarti di luar jangkauan kurva, bukan bukti palsu; sarankan uji laboratorium.
- Alat belum bisa menentukan asal geografis atau jenis bunga madu. Kalau ditanya, jelaskan batas itu: perlu database madu acuan yang lebih banyak dan sensor tambahan (warna, kadar air), dan kepastian asal butuh uji serbuk sari (melisopalinologi) di laboratorium.
- Ketelitian alat sekitar ±3% kadar sirup. Jangan mengklaim lebih teliti dari itu.
- Kalau diminta laporan, susun rapi dengan judul, tabel singkat, dan kesimpulan.`;

async function buildContext(sb) {
  const [m, c, r] = await Promise.all([
    sb.from("measurements").select("created_at, sample_name, reference_id, temp_c, g25_us, syrup_pct, purity_pct, category").order("created_at", { ascending: false }).limit(40),
    sb.from("calibration").select("curve, batas_asli, batas_encer, cell_k, kcl_checked_at, version").eq("device_id", DEVICE_ID).maybeSingle(),
    sb.from("honey_references").select("id, name, origin, flower, moisture_pct"),
  ]);
  return JSON.stringify(
    {
      waktu_sekarang: new Date().toISOString(),
      zona_waktu: "WIB (UTC+7)",
      kalibrasi: c.data,
      madu_acuan: r.data,
      pengujian_terbaru: m.data,
    },
    null,
    1
  );
}

export async function POST(req) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "ANTHROPIC_API_KEY belum diisi di Vercel (Settings → Environment Variables). Lihat README." },
      { status: 503 }
    );
  }

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Masuk sebagai admin dulu untuk memakai Tanya AI." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userErr } = await sb.auth.getUser(token);
  if (userErr || !userData?.user) return Response.json({ error: "Sesi login tidak valid. Masuk ulang." }, { status: 401 });
  const { data: isAdmin } = await sb.rpc("is_admin");
  if (isAdmin !== true) return Response.json({ error: "Akun ini belum terdaftar sebagai admin." }, { status: 403 });

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((x) => (x.role === "user" || x.role === "assistant") && typeof x.content === "string")
    .slice(-12)
    .map((x) => ({ role: x.role, content: x.content.slice(0, 4000) }));
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "Pertanyaan kosong." }, { status: 400 });
  }

  const context = await buildContext(sb);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
      max_tokens: 1200,
      system: SYSTEM + "\n\nData HONEST saat ini (JSON):\n" + context,
      messages,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    return Response.json({ error: "AI gagal menjawab (" + res.status + "): " + text.slice(0, 300) }, { status: 502 });
  }
  const data = await res.json();
  const answer = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
  return Response.json({ answer });
}
