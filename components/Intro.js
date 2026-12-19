"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

// Animasi pembuka HONEST: masalah, cara kerja, membaca hasil, manfaat, logo,
// lalu sel madu meluncur ke sel madu asli di Dashboard (#hero-cell).

const HEX =
  "M130 8 Q134 8 138 10.3 L244 71.5 Q252 76 252 85.3 L252 214.7 Q252 224 244 228.5 L138 289.7 Q134 292 130 292 Q126 292 122 289.7 L16 228.5 Q8 224 8 214.7 L8 85.3 Q8 76 16 71.5 L122 10.3 Q126 8 130 8 Z";
const CAL = [[0, 1200], [20, 1037.5], [50, 590.4], [100, 21.6]];
const X = (p) => 720 + p * 5.4;
const Y = (g) => 560 - (g / 1300) * 320;

function curvePath() {
  const pts = CAL.map(([p, g]) => [X(p), Y(g)]);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
const CURVE = curvePath();

// Narasi: waktu mulai (detik) disesuaikan dengan babak animasi
const NARASI = [
  { at: 0.3, text: "Selamat datang. Madu di pasaran sering dicampur sirup gula. Lalu, bagaimana membedakan yang asli?" },
  { at: 4.9, text: "Honest mengukur daya hantar listrik madu, dengan arus bolak-balik kecil, dan suhunya ikut dikoreksi." },
  { at: 10.6, text: "Makin banyak sirup, makin kecil daya hantarnya. Dari kurva kalibrasi, kemurnian madu dihitung." },
  { at: 17.5, text: "Hasilnya cepat, tanpa bahan kimia, dan langsung tersimpan di web." },
  { at: 22.1, text: "Honest. Jujur menilai madu." },
];

function pilihSuara() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices().filter((v) => /^id([-_]|$)/i.test(v.lang));
  if (voices.length === 0) return null;
  const skor = (v) => (/natural/i.test(v.name) ? 4 : 0) + (/online/i.test(v.name) ? 2 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/gadis|ardi|andika/i.test(v.name) ? 1 : 0);
  return voices.sort((a, b) => skor(b) - skor(a))[0];
}

function bunyiTetes() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1100, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.18);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
    setTimeout(() => ctx.close(), 600);
  } catch {}
}

const place = (cx, cy, s) => ({ x: cx - 130 * s, y: cy - 150 * s, scale: s });
const fillY = (p) => 276 - p * 2.36;

export default function Intro({ onDone, withSound = false, onSoundRequest, hasClips = false }) {
  const root = useRef(null);
  const stage = useRef(null);
  const clipsRef = useRef(hasClips);
  clipsRef.current = hasClips;

  // Tombol suara muncul kalau ada rekaman atau suara bahasa Indonesia di browser
  useEffect(() => {
    const btn = root.current?.querySelector(".intro-sound");
    if (btn) btn.hidden = withSound || !(hasClips || pilihSuara());
  }, [hasClips, withSound]);

  useEffect(() => {
    const el = root.current;
    const q = (s) => el.querySelector(s);
    const qa = (s) => [...el.querySelectorAll(s)];
    let scale = 1;

    function fit() {
      scale = Math.min(innerWidth / 1440, innerHeight / 900);
      stage.current.style.transform = `translate(-50%, -50%) scale(${scale})`;
    }
    fit();
    addEventListener("resize", fit);

    const waves = [
      gsap.to(q(".iw1"), { x: -260, duration: 7, ease: "none", repeat: -1 }),
      gsap.fromTo(q(".iw2"), { x: -260 }, { x: 0, duration: 12, ease: "none", repeat: -1 }),
    ];

    const curve = q("#i-curve");
    const clen = curve.getTotalLength();
    curve.style.strokeDasharray = clen;
    const hexline = q("#i-hexline");
    const hlen = hexline.getTotalLength();
    hexline.style.strokeDasharray = hlen;

    function pointAtSyrup(s) {
      const tx = X(s);
      let lo = 0, hi = clen;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (curve.getPointAtLength(mid).x < tx) lo = mid;
        else hi = mid;
      }
      return curve.getPointAtLength(lo);
    }

    const hex = q("#i-hex"), fill = q("#i-fill"), dot = q("#i-dot"), cv = q("#i-cv"), cc = q("#i-cc");
    const state = { p: 100 };
    function render() {
      const p = state.p;
      cv.textContent = Math.round(p) + "%";
      const asli = p >= 97;
      cc.textContent = asli ? "Madu asli" : "Madu campuran";
      cc.style.background = asli ? "rgba(126,226,176,.16)" : "rgba(142,197,255,.16)";
      cc.style.color = asli ? "#8eebc0" : "#b5d8ff";
      const pt = pointAtSyrup(100 - p);
      gsap.set(dot, { x: pt.x, y: pt.y });
      dot.querySelectorAll("circle").forEach((c) => c.setAttribute("fill", asli ? "#7EE2B0" : "#8EC5FF"));
      gsap.set(fill, { y: fillY(p) });
    }

    gsap.set(hex, { ...place(720, 400, 1.3), opacity: 0, svgOrigin: "0 0" });
    gsap.set(fill, { y: fillY(0) });
    gsap.set(q("#i-probe"), { y: -560 });
    gsap.set(qa(".ipt"), { opacity: 0 });
    gsap.set(hexline, { strokeDashoffset: hlen });
    gsap.set(curve, { strokeDashoffset: clen });
    render();
    gsap.set(fill, { y: fillY(0) });

    const bar = q(".intro-bar");
    const tl = gsap.timeline({ defaults: { ease: "power3.out" }, onUpdate: () => (bar.style.width = tl.progress() * 100 + "%") });
    const capIn = (s, at) => tl.fromTo(q(s), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.8 }, at);
    const capOut = (s, at) => tl.to(q(s), { opacity: 0, y: -14, duration: 0.5, ease: "power2.in" }, at);

    // 1. Masalah
    tl.to(q("#i-drop"), { y: 330, duration: 0.9, ease: "power2.in" }, 0.3)
      .to(q("#i-drop"), { opacity: 0, duration: 0.15 }, 1.2)
      .fromTo(q("#i-ripple"), { attr: { r: 4 }, opacity: 0.9 }, { attr: { r: 150 }, opacity: 0, duration: 1.2, ease: "power2.out", immediateRender: false }, 1.2)
      .to(hex, { opacity: 1, duration: 0.4 }, 1.15)
      .to(hexline, { strokeDashoffset: 0, duration: 1.2, ease: "power2.inOut" }, 1.15)
      .to(fill, { y: fillY(100), duration: 1.8, ease: "power2.out" }, 1.4);
    capIn("#i-c1", 1.0);
    capOut("#i-c1", 4.4);

    // 2. Cara kerja
    tl.to(q("#i-probe"), { y: 0, duration: 1.3, ease: "power3.inOut" }, 4.6);
    capIn("#i-c2", 5.0);
    tl.to(qa(".ipt"), { opacity: 1, duration: 0.3, stagger: 0.05 }, 5.8)
      .to(qa(".ipt"), { x: 30, duration: 0.33, ease: "sine.inOut", repeat: 9, yoyo: true, stagger: 0.06 }, 5.9)
      .fromTo(q("#i-ac"), { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.6 }, 6.0)
      .fromTo(q("#i-temp"), { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.6 }, 6.6)
      .call(() => (q("#i-tempText").textContent = "Dikoreksi ke 25 °C agar adil"), null, 7.8)
      .fromTo(q("#i-temp"), { scale: 1 }, { scale: 1.06, duration: 0.25, yoyo: true, repeat: 1, ease: "power1.inOut" }, 7.8);
    capOut("#i-c2", 9.2);
    tl.to([...qa(".ipt"), q("#i-ac"), q("#i-temp")], { opacity: 0, duration: 0.4 }, 9.2)
      .to(q("#i-probe"), { y: -560, duration: 1, ease: "power3.in" }, 9.3);

    // 3. Membaca hasil
    tl.to(hex, { ...place(400, 380, 1.3), duration: 1.1, ease: "power3.inOut" }, 10.3)
      .to(q("#i-graph"), { opacity: 1, duration: 0.5 }, 10.8)
      .to(curve, { strokeDashoffset: 0, duration: 1.3, ease: "power2.inOut" }, 10.9)
      .to(q("#i-carea"), { opacity: 1, duration: 0.8 }, 11.6)
      .to([q("#i-counter"), dot], { opacity: 1, duration: 0.5 }, 11.9);
    capIn("#i-c3", 10.7);
    tl.to(state, { p: 22, duration: 1.9, ease: "power2.inOut", onUpdate: render }, 12.6)
      .to(state, { p: 100, duration: 1.5, ease: "power2.inOut", onUpdate: render }, 14.9);
    capOut("#i-c3", 17.0);
    tl.to([q("#i-graph"), q("#i-counter")], { opacity: 0, duration: 0.5 }, 17.0);

    // 4. Manfaat
    capIn("#i-c4", 17.6);
    tl.to(hex, { opacity: 0.35, duration: 0.6 }, 17.4)
      .fromTo(qa(".intro-b"), { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.7, stagger: 0.3 }, 17.9);
    capOut("#i-c4", 21.2);
    tl.to(qa(".intro-b"), { opacity: 0, x: -20, duration: 0.5, stagger: 0.08, ease: "power2.in" }, 21.2);

    // 5. Logo
    tl.to(hex, { ...place(720, 360, 1.0), opacity: 1, duration: 1.1, ease: "power3.inOut" }, 21.6)
      .fromTo(q("#i-word"), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.9 }, 22.2)
      .call(() => finish(), null, 24.0);

    // Suara: hanya kalau pengunjung memilih "Putar dengan suara".
    // Kalau file rekaman /intro/narasi-1.mp3 ... narasi-5.mp3 ada, itu yang dipakai.
    // Kalau tidak ada, pakai pengisi suara bawaan browser.
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    const clips = withSound && clipsRef.current ? NARASI.map((_, i) => new Audio(`/intro/narasi-${i + 1}.mp3`)) : [];
    clips.forEach((a) => (a.preload = "auto"));
    if (clips.length) {
      NARASI.forEach(({ at }, i) => tl.call(() => clips[i].play().catch(() => {}), null, at));
      tl.call(bunyiTetes, null, 1.2);
    } else if (withSound && synth) {
      const voice = pilihSuara();
      NARASI.forEach(({ at, text }) => {
        tl.call(() => {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = voice?.lang || "id-ID";
          if (voice) u.voice = voice;
          u.rate = 1.06;
          u.pitch = 1;
          synth.speak(u);
        }, null, at);
      });
      tl.call(bunyiTetes, null, 1.2);
    }

    // Tombol suara disembunyikan kalau browser tidak punya suara bahasa Indonesia
    const soundBtn = q(".intro-sound");
    const cekSuara = () => {
      if (soundBtn) soundBtn.hidden = withSound || !(clipsRef.current || pilihSuara());
    };
    cekSuara();
    synth?.addEventListener?.("voiceschanged", cekSuara);

    let finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      tl.pause();
      if (!withSound || tl.time() < 22) {
        synth?.cancel();
        clips.forEach((a) => a.pause());
      }
      // Semua teks scene hilang, sel madu tetap
      gsap.to(qa(".intro-cap, .intro-pill, .intro-b, #i-word, #i-counter, #i-graph, .intro-ctl, .intro-bar"), { opacity: 0, duration: 0.4 });
      gsap.to(q("#i-probe"), { y: -560, duration: 0.4 });
      gsap.to(qa(".ipt"), { opacity: 0, duration: 0.3 });
      gsap.to(hexline, { strokeDashoffset: 0, duration: 0.3 });
      gsap.to(fill, { y: fillY(100), duration: 0.6 });

      document.documentElement.classList.remove("intro-on");
      document.documentElement.classList.add("intro-reveal");
      gsap.to(q(".intro-cover"), { opacity: 0, duration: 1.1, delay: 0.2, ease: "power2.out" });

      // Tunggu tata letak web muncul, lalu arahkan sel ke #hero-cell
      setTimeout(() => {
        const target = document.getElementById("hero-cell");
        const sr = stage.current.getBoundingClientRect();
        if (target && target.getBoundingClientRect().width > 0) {
          const r = target.getBoundingClientRect();
          const cx = (r.left + r.width / 2 - sr.left) / scale;
          const cy = (r.top + r.height / 2 - sr.top) / scale;
          const s = r.width / 260 / scale;
          gsap.to(hex, {
            ...place(cx, cy, s),
            opacity: 1,
            duration: 1.3,
            ease: "power3.inOut",
            onComplete: () => {
              document.documentElement.classList.remove("intro-reveal");
              gsap.to(el, { opacity: 0, duration: 0.35, onComplete: end });
            },
          });
        } else {
          gsap.to(hex, {
            scale: 0.4,
            opacity: 0,
            x: "+=78",
            y: "+=90",
            duration: 0.9,
            ease: "power2.in",
            onComplete: () => {
              document.documentElement.classList.remove("intro-reveal");
              gsap.to(el, { opacity: 0, duration: 0.3, onComplete: end });
            },
          });
        }
      }, 120);
    }

    function end() {
      onDone?.();
    }

    q(".intro-skip").addEventListener("click", finish);
    soundBtn?.addEventListener("click", () => {
      // Membuka izin suara lewat klik, lalu intro diputar ulang dengan narasi
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      } catch {}
      onSoundRequest?.();
    });
    const onKey = (e) => e.key === "Escape" && finish();
    addEventListener("keydown", onKey);

    return () => {
      tl.kill();
      if (!finished) {
        synth?.cancel();
        clips.forEach((a) => a.pause());
      }
      synth?.removeEventListener?.("voiceschanged", cekSuara);
      waves.forEach((w) => w.kill());
      removeEventListener("resize", fit);
      removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("intro-on", "intro-reveal");
    };
  }, [onDone, withSound, onSoundRequest]);

  return (
    <div ref={root} className="intro" role="dialog" aria-modal="true" aria-label="Animasi pembuka HONEST">
      <div className="intro-cover" />
      <div ref={stage} className="intro-stage">
        <svg width="1440" height="900" viewBox="0 0 1440 900" className="intro-art" aria-hidden="true">
          <defs>
            <clipPath id="i-cell"><path d={HEX} /></clipPath>
            <linearGradient id="i-hon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFD978" /><stop offset=".55" stopColor="#F3A12C" /><stop offset="1" stopColor="#B9620E" /></linearGradient>
            <linearGradient id="i-shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="rgba(255,255,255,.32)" /><stop offset=".35" stopColor="rgba(255,255,255,0)" /></linearGradient>
            <linearGradient id="i-steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8d939b" /><stop offset=".45" stopColor="#eef2f6" /><stop offset="1" stopColor="#6f757d" /></linearGradient>
            <linearGradient id="i-pvc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="rgba(255,236,205,.20)" /><stop offset=".5" stopColor="rgba(255,236,205,.38)" /><stop offset="1" stopColor="rgba(255,236,205,.14)" /></linearGradient>
            <linearGradient id="i-cstroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#FFE08A" /><stop offset="1" stopColor="#E5801A" /></linearGradient>
            <linearGradient id="i-careag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgba(245,165,36,.32)" /><stop offset="1" stopColor="rgba(245,165,36,0)" /></linearGradient>
            <radialGradient id="i-spark"><stop offset="0" stopColor="#FFF6D8" /><stop offset=".4" stopColor="#FFD36E" /><stop offset="1" stopColor="rgba(255,211,110,0)" /></radialGradient>
          </defs>

          <path id="i-drop" d="M720 -60 C 708 -40, 704 -28, 704 -20 A 16 16 0 0 0 736 -20 C 736 -28, 732 -40, 720 -60 Z" fill="url(#i-hon)" />
          <circle id="i-ripple" cx="720" cy="262" r="4" fill="none" stroke="#FFD36E" strokeWidth="2" opacity="0" />

          <g id="i-hex" opacity="0">
            <path d={HEX} fill="rgba(255,236,205,.06)" />
            <g id="i-probe">
              <path d="M130 -420 C 130 -300, 160 -260, 130 -170" fill="none" stroke="#3a2a1c" strokeWidth="7" strokeLinecap="round" />
              <rect x="88" y="-172" width="84" height="94" rx="16" fill="url(#i-pvc)" stroke="rgba(255,236,205,.45)" />
              <rect x="98" y="-104" width="64" height="18" rx="6" fill="rgba(255,236,205,.18)" />
              <rect x="104" y="-80" width="9" height="320" rx="4" fill="url(#i-steel)" />
              <rect x="147" y="-80" width="9" height="320" rx="4" fill="url(#i-steel)" />
              <rect x="127" y="-80" width="6" height="290" rx="3" fill="#5b6168" />
            </g>
            <g clipPath="url(#i-cell)">
              <g id="i-fill">
                <g className="iw2"><path d="M0 14 Q32.5 2 65 14 T130 14 T195 14 T260 14 T325 14 T390 14 T455 14 T520 14 V340 H0 Z" fill="#FFD978" opacity=".5" /></g>
                <g className="iw1"><path d="M0 18 Q32.5 8 65 18 T130 18 T195 18 T260 18 T325 18 T390 18 T455 18 T520 18 V340 H0 Z" fill="url(#i-hon)" opacity=".9" /></g>
              </g>
              <rect width="260" height="300" fill="url(#i-shine)" />
            </g>
            <g>
              {[130, 158, 186, 214].map((cy) => (
                <circle key={cy} className="ipt" cx="117" cy={cy} r="5" fill="url(#i-spark)" />
              ))}
            </g>
            <path id="i-hexline" d={HEX} fill="none" stroke="rgba(255,230,190,.6)" strokeWidth="1.5" />
          </g>

          <g id="i-graph" opacity="0">
            <g fontFamily="Plus Jakarta Sans, sans-serif" fontSize="14" fill="#A8978A">
              <line x1="720" y1="560" x2="1260" y2="560" stroke="rgba(255,225,180,.22)" />
              <line x1="720" y1="235" x2="720" y2="560" stroke="rgba(255,225,180,.12)" />
              <text x="720" y="590" textAnchor="middle">0%</text>
              <text x="1260" y="590" textAnchor="middle">100%</text>
              <text x="990" y="616" textAnchor="middle">kadar sirup gula</text>
              <text x="708" y="270" textAnchor="end">tinggi</text>
              <text x="708" y="556" textAnchor="end">rendah</text>
              <text x="610" y="412" textAnchor="middle" transform="rotate(-90 610 412)">daya hantar listrik</text>
            </g>
            <path id="i-carea" d={CURVE + " L1260 560 L720 560 Z"} fill="url(#i-careag)" opacity="0" />
            <path id="i-curve" d={CURVE} fill="none" stroke="url(#i-cstroke)" strokeWidth="4" strokeLinecap="round" style={{ filter: "drop-shadow(0 6px 14px rgba(245,165,36,.5))" }} />
            <g id="i-dot" opacity="0">
              <circle r="20" fill="#7EE2B0" opacity=".2" />
              <circle r="10" fill="#7EE2B0" stroke="#FFF6EA" strokeWidth="2.5" />
            </g>
          </g>
        </svg>

        <div className="intro-pill glass" id="i-ac" style={{ left: 880, top: 250 }}>
          <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true"><path d="M1 10 Q 5 0 9 10 T 17 10 T 25 10 T 33 10" fill="none" stroke="#FFD36E" strokeWidth="2.4" strokeLinecap="round" /></svg>
          Arus bolak-balik 1.000 kali per detik
        </div>
        <div className="intro-pill glass" id="i-temp" style={{ left: 880, top: 330 }}>
          <svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true"><path d="M7 3a3 3 0 0 1 6 0v11a5 5 0 1 1-6 0z" fill="none" stroke="#FFD36E" strokeWidth="2" /><circle cx="10" cy="18" r="2.5" fill="#FFD36E" /></svg>
          <span id="i-tempText">Suhu madu 27,4 °C</span>
        </div>

        <div id="i-counter" className="intro-counter">
          <div className="v" id="i-cv">100%</div>
          <div className="c" id="i-cc">Madu asli</div>
        </div>

        <div className="intro-ben">
          {[
            ["M12 13m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M12 9v4l2.5 2M10 2h4", "Hasil dalam hitungan detik", "Celupkan probe, tekan MULAI, dan kemurnian tampil di layar alat."],
            ["M5 19c8 0 14-6 14-14-8 0-14 6-14 14zM5 19l7-7", "Tanpa bahan kimia", "Cukup arus listrik kecil. Probe stainless dibilas dan dipakai lagi."],
            ["M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8M12 12v8M9 15l3-3 3 3", "Langsung tersimpan di web", "Setiap hasil masuk ke dashboard lewat WiFi, siap dibandingkan dan dilaporkan."],
          ].map(([icon, h, p]) => (
            <div key={h} className="intro-b glass">
              <span className="ic">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
              </span>
              <div><h3>{h}</h3><p>{p}</p></div>
            </div>
          ))}
        </div>

        <div id="i-word" className="intro-word"><div className="n">honest</div><div className="t">Honey Electrical Sensing Tool</div></div>

        <div className="intro-cap" id="i-c1"><h2>Madu di pasaran sering dicampur sirup gula.</h2><p>Warnanya sama, rasanya mirip. Lalu bagaimana membedakan yang asli?</p></div>
        <div className="intro-cap" id="i-c2"><h2>HONEST mengukur daya hantar listrik madu.</h2><p>Dua elektroda stainless mengalirkan arus bolak-balik kecil, sementara sensor suhu ikut membaca.</p></div>
        <div className="intro-cap" id="i-c3"><h2>Makin banyak sirup, makin kecil daya hantarnya.</h2><p>Angka itu dicocokkan dengan kurva kalibrasi untuk menghitung persen kemurnian madu.</p></div>
        <div className="intro-cap intro-cap-left" id="i-c4"><h2>Cepat, murah, dan bisa dipakai siapa saja.</h2></div>
      </div>

      <div className="intro-ctl">
        <button type="button" className="btn btn-honey intro-sound" hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
          Putar dengan suara
        </button>
        <button type="button" className="btn btn-glass intro-skip">Lewati</button>
      </div>
      <div className="intro-bar" />
    </div>
  );
}
