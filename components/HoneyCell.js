// Sel heksagon berisi madu cair. Tinggi madu = persen kemurnian.
const HEX =
  "M130 8 Q134 8 138 10.3 L244 71.5 Q252 76 252 85.3 L252 214.7 Q252 224 244 228.5 L138 289.7 Q134 292 130 292 Q126 292 122 289.7 L16 228.5 Q8 224 8 214.7 L8 85.3 Q8 76 16 71.5 L122 10.3 Q126 8 130 8 Z";

const COLORS = {
  ASLI: ["#F3A12C", "#FFD978"],
  CAMPURAN: ["#E9A548", "#F6CF8A"],
  NETRAL: ["rgba(207,195,182,0.35)", "rgba(207,195,182,0.2)"],
};

export default function HoneyCell({ purity, category, size = 240 }) {
  const known = purity !== null && purity !== undefined && (category === "ASLI" || category === "CAMPURAN");
  const fillY = known ? 276 - (Math.max(0, Math.min(100, purity)) / 100) * 236 : 262;
  const [c1, c2] = known ? COLORS[category] : COLORS.NETRAL;
  return (
    <svg width={size} height={size * 1.154} viewBox="0 0 260 300" role="img" aria-label={known ? `Sel madu terisi ${Math.round(purity)} persen` : "Sel madu kosong: kemurnian tidak dinilai"}>
      <defs>
        <clipPath id="honey-cell">
          <path d={HEX} />
        </clipPath>
        <linearGradient id="honey-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="rgba(255,255,255,0.32)" />
          <stop offset="0.35" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>
      <path d={HEX} fill="rgba(255,236,205,0.06)" />
      <g clipPath="url(#honey-cell)">
        <g className="fill" style={{ transform: `translateY(${fillY}px)` }}>
          <g className="wave2" style={{ opacity: 0.55 }}>
            <path d="M0 14 Q32.5 2 65 14 T130 14 T195 14 T260 14 T325 14 T390 14 T455 14 T520 14 V320 H0 Z" fill={c2} />
          </g>
          <g className="wave">
            <path d="M0 18 Q32.5 8 65 18 T130 18 T195 18 T260 18 T325 18 T390 18 T455 18 T520 18 V320 H0 Z" fill={c1} />
          </g>
        </g>
        <rect x="0" y="0" width="260" height="300" fill="url(#honey-shine)" />
      </g>
      <path d={HEX} fill="none" stroke="rgba(255,230,190,0.45)" strokeWidth="1.5" />
    </svg>
  );
}
