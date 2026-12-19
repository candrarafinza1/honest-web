"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Pilihan bersegmen dengan penanda emas yang bergeser halus.
export default function Segmented({ options, value, onChange, label }) {
  const refs = useRef({});
  const [pos, setPos] = useState({ x: 6, w: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[value];
      if (el) setPos({ x: el.offsetLeft, w: el.offsetWidth, y: el.offsetTop });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [value, options.length]);

  return (
    <div className="seg-wrap glass" role="group" aria-label={label}>
      <span className="seg-slider" aria-hidden="true" style={{ width: pos.w, transform: `translate(${pos.x}px, ${(pos.y ?? 6) - 6}px)` }} />
      {options.map((o) => (
        <button key={o.value} ref={(el) => (refs.current[o.value] = el)} type="button" className="seg" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
