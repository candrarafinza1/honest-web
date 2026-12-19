// Kurva kalibrasi (G25 terhadap kadar sirup) beserta titik sampel.
export default function CurveChart({ curve = [], samples = [] }) {
  const W = 580, H = 280, L = 48, R = 540, T = 20, B = 240;
  const gMax = Math.max(1300, ...curve.map((c) => c.g * 1.08), ...samples.map((s) => (s.g ?? 0) * 1.05));
  const x = (p) => L + (p / 100) * (R - L);
  const y = (g) => B - (g / gMax) * (B - T);
  const sorted = [...curve].sort((a, b) => a.p - b.p);
  const line = sorted.map((c) => `${x(c.p).toFixed(1)},${y(c.g).toFixed(1)}`).join(" ");
  const ticks = [0, Math.round(gMax / 2 / 100) * 100, Math.floor(gMax / 100) * 100];
  const minG = sorted.length ? sorted[sorted.length - 1].g : 0;

  const color = { ASLI: "#2E9E57", CAMPURAN: "#1F5FBF" };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: "auto" }}
      role="img"
      aria-label="Kurva kalibrasi G25 terhadap kadar sirup, dengan posisi sampel hari ini"
    >
      <g fontFamily="Inter, sans-serif" fontSize="11" fill="#5A6472">
        <line x1={L} y1={B} x2={R} y2={B} stroke="#C9CED6" />
        <line x1={L} y1={T} x2={L} y2={B} stroke="#C9CED6" />
        {ticks.map((t) => (
          <g key={t}>
            {t > 0 && <line x1={L} y1={y(t)} x2={R} y2={y(t)} stroke="#EEF0F3" />}
            <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {sorted.map((c) => (
          <text key={"x" + c.p} x={x(c.p)} y={B + 18} textAnchor="middle">{c.p}%</text>
        ))}
        <text x={(L + R) / 2} y={H - 4} textAnchor="middle">kadar sirup</text>
      </g>
      {sorted.length > 1 && <polyline points={line} fill="none" stroke="#8A5000" strokeWidth="2.5" />}
      {sorted.map((c) => (
        <circle key={"c" + c.p} cx={x(c.p)} cy={y(c.g)} r="4" fill="#fff" stroke="#8A5000" strokeWidth="2" />
      ))}
      {samples.map((s, i) => {
        if (s.category === "ASLI" || s.category === "CAMPURAN") {
          const p = s.category === "ASLI" ? Math.max(0, s.syrup ?? 0) : s.syrup ?? 0;
          return (
            <g key={i}>
              <circle cx={x(p)} cy={y(s.g)} r="7" fill={color[s.category]} opacity="0.9">
                <title>{`${s.name}: G25 ${s.g?.toFixed(1)} µS`}</title>
              </circle>
            </g>
          );
        }
        if (s.category === "TIDAK_DIKENALI") {
          return (
            <circle key={i} cx={R - 12} cy={y(Math.min(s.g ?? 0, minG))} r="7" fill="none" stroke="#5A6472" strokeWidth="2" strokeDasharray="3 2">
              <title>{`${s.name}: G25 ${s.g?.toFixed(1)} µS (di bawah sirup)`}</title>
            </circle>
          );
        }
        return null;
      })}
    </svg>
  );
}
