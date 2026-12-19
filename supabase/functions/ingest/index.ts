// HONEST ingest: menerima hasil ukur dari ESP32 dan mengembalikan kalibrasi terbaru.
// Autentikasi alat lewat header x-device-id + x-device-key (bukan JWT).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const CATEGORIES = ["ASLI", "CAMPURAN", "TIDAK_DIKENALI", "ENCER", "PROBE_KERING", "CEK_PROBE"];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

async function getConfig(deviceId: string) {
  const { data } = await supabase
    .from("calibration")
    .select("version, curve, batas_asli, batas_encer, cell_k")
    .eq("device_id", deviceId)
    .maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  const deviceId = req.headers.get("x-device-id") ?? "";
  const deviceKey = req.headers.get("x-device-key") ?? "";
  if (!deviceId || !deviceKey) return json({ error: "missing device credentials" }, 401);

  const { data: device } = await supabase
    .from("devices")
    .select("id, key_hash, next_sample_name, next_reference_id")
    .eq("id", deviceId)
    .maybeSingle();
  if (!device || device.key_hash !== (await sha256Hex(deviceKey))) {
    return json({ error: "unknown device" }, 401);
  }

  const firmware = req.headers.get("x-firmware");
  const ssid = req.headers.get("x-wifi");

  // GET = alat hanya mengambil kalibrasi (saat menyala)
  if (req.method === "GET") {
    await supabase.from("devices").update({ last_seen: new Date().toISOString(), firmware, wifi_ssid: ssid }).eq("id", deviceId);
    return json({ ok: true, config: await getConfig(deviceId) });
  }

  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }

  const category = String(body.category ?? "");
  if (!CATEGORIES.includes(category)) return json({ error: "invalid category" }, 400);

  const now = new Date();
  const defaultName = "Sampel " + now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });

  const row = {
    device_id: deviceId,
    sample_name: device.next_sample_name || defaultName,
    reference_id: device.next_reference_id,
    temp_c: num(body.temp_c),
    temp_ok: body.temp_ok === false ? false : true,
    v_mv: num(body.v_mv),
    rx_ohm: num(body.rx_ohm),
    g_us: num(body.g_us),
    g25_us: num(body.g25_us),
    syrup_pct: num(body.syrup_pct),
    purity_pct: num(body.purity_pct),
    category,
  };

  const { data: inserted, error } = await supabase.from("measurements").insert(row).select("id").single();
  if (error) return json({ error: error.message }, 500);

  await supabase
    .from("devices")
    .update({ last_seen: now.toISOString(), firmware, wifi_ssid: ssid, next_sample_name: null, next_reference_id: null })
    .eq("id", deviceId);

  return json({ ok: true, id: inserted.id, config: await getConfig(deviceId) });
});
