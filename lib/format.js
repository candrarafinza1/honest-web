export const CATEGORY = {
  ASLI: { label: "Madu asli", cls: "chip chip-asli" },
  CAMPURAN: { label: "Madu campuran", cls: "chip chip-campuran" },
  TIDAK_DIKENALI: { label: "Tidak dikenali", cls: "chip chip-netral" },
  ENCER: { label: "Madu encer", cls: "chip chip-encer" },
  PROBE_KERING: { label: "Probe kering", cls: "chip chip-netral" },
  CEK_PROBE: { label: "Cek probe", cls: "chip chip-encer" },
};

export const CATEGORY_TITLE = {
  ASLI: "MADU ASLI",
  CAMPURAN: "MADU CAMPURAN",
  TIDAK_DIKENALI: "TIDAK DIKENALI",
  ENCER: "MADU ENCER",
  PROBE_KERING: "PROBE KERING",
  CEK_PROBE: "CEK PROBE",
};

export function num(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return "–";
  return Number(v).toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function pct(v) {
  if (v === null || v === undefined) return "–";
  return Math.round(Number(v)) + "%";
}

export function time(ts) {
  return new Date(ts)
    .toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false })
    .replace(":", ".");
}

export function dateTime(ts) {
  const d = new Date(ts);
  const date = d.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });
  return date + ", " + time(ts);
}

export function longDate(d = new Date()) {
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Awal hari ini (WIB) dalam ISO, untuk menyaring "pengujian hari ini"
export function startOfTodayWIB() {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600 * 1000);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth();
  const d = wib.getUTCDate();
  return new Date(Date.UTC(y, m, d) - 7 * 3600 * 1000).toISOString();
}

export function meanSd(values) {
  const xs = values.filter((v) => v !== null && v !== undefined).map(Number);
  if (xs.length === 0) return { mean: null, sd: null, n: 0 };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  if (xs.length < 2) return { mean, sd: null, n: xs.length };
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1));
  return { mean, sd, n: xs.length };
}

export function toCsv(rows) {
  const head = ["waktu", "sampel", "suhu_c", "v_mv", "rx_ohm", "g_us", "g25_us", "sirup_pct", "kemurnian_pct", "hasil"];
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = rows.map((r) =>
    [r.created_at, r.sample_name, r.temp_c, r.v_mv, r.rx_ohm, r.g_us, r.g25_us, r.syrup_pct, r.purity_pct, r.category]
      .map(esc)
      .join(",")
  );
  return [head.join(","), ...lines].join("\n");
}
