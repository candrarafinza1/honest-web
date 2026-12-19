// Kurva kalibrasi melengkung (G25 terhadap kadar sirup) dengan penanda sampel terpilih.
const W = 640, H = 300, L = 48, R = 608, T = 30, B = 260;

function smoothPath(pts) {
  if (pts.length === 0) return "";
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

const DOT = { ASLI: "#7EE2B0", CAMPURAN: "#8EC5FF" };

export default function CurveChart({ curve = [], selected = null }) {
  const sorted = [...curve].sort((a, b) => a.p - b.p);
  const gTop = Math.max(1300, ...sorted.map((c) => c.g * 1.08), selected?.g ? selected.g * 1.05 : 0);
  const x = (p) => L + (p / 100) * (R - L);
  const y = (g) => B - (g / gTop) * (B - T);
  const pts = sorted.map((c) => [x(c.p), y(c.g)]);
  const d = smoothPath(pts);
  const half = Math.round(gTop / 2 / 100) * 100;
  const top = Math.floor(gTop / 100) * 100;

  let mark = null;
  if (selected && selected.g != null) {
    if (selected.category === "ASLI" || selected.category === "CAMPURAN") {
      mark = { x: x(Math.max(0, Math.min(100, selected.syrup ?? 0))), y: y(selected.g), color: DOT[selected.category], dashed: false };
    } else if (selected.category === "TIDAK_DIKENALI") {
      mark = { x: R - 16, y: Math.min(B - 14, y(selected.g)), color: "#CFC3B6", dashed: true };
    }
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Kurva kalibrasi: daya hantar G25 menurun dari madu asli ke sirup murni, dengan titik sampel terpilih">
      <defs>
        <linearGradient id="curve-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgba(245,165,36,0.35)" />
          <stop offset="1" stopColor="rgba(245,165,36,0)" />
        </linearGradient>
        <linearGradient id="curve-stroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="1" stopColor="#E5801A" />
        </linearGradient>
      </defs>
      <g fontFamily="Plus Jakarta Sans, sans-serif" fontSize="12" fill="#A8978A">
        <line x1={L} y1={B} x2={R} y2={B} stroke="rgba(255,225,180,0.18)" />
        {[half, top].map((g) => (
          <line key={g} x1={L} y1={y(g)} x2={R} y2={y(g)} stroke="rgba(255,225,180,0.08)" strokeDasharray="2 6" />
        ))}
        {[0, half, top].map((g) => (
          <text key={"t" + g} x={L - 14} y={y(g) + 4} textAnchor="end">{g}</text>
        ))}
        {sorted.map((c) => (
          <text key={"x" + c.p} x={x(c.p)} y={B + 22} textAnchor="middle">{c.p}%</text>
        ))}
      </g>
      {pts.length > 1 && (
        <>
          <path d={`${d} L${R} ${B} L${L} ${B} Z`} fill="url(#curve-area)" />
          <path d={d} fill="none" stroke="url(#curve-stroke)" strokeWidth="3" strokeLinecap="round" style={{ filter: "drop-shadow(0 4px 10px rgba(245,165,36,0.45))" }} />
        </>
      )}
      <g fill="#1A120B" stroke="#FFD36E" strokeWidth="2">
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r="4" />
        ))}
      </g>
      {mark && (
        <g className="mark" style={{ transform: `translate(${mark.x}px, ${mark.y}px)` }}>
          <circle r="16" fill={mark.color} opacity="0.18" />
          {mark.dashed ? (
            <circle r="8" fill="none" stroke={mark.color} strokeWidth="2" strokeDasharray="3 2" />
          ) : (
            <circle r="8" fill={mark.color} stroke="#FFF6EA" strokeWidth="2" />
          )}
        </g>
      )}
    </svg>
  );
}
