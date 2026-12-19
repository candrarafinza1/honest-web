"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { time } from "@/lib/format";

const Intro = dynamic(() => import("@/components/Intro"), { ssr: false });

const AuthCtx = createContext({ user: null, isAdmin: false, ready: false });
export const useAuth = () => useContext(AuthCtx);

const NAV = [
  { href: "/", label: "Dashboard", icon: "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z" },
  { href: "/riwayat", label: "Riwayat", icon: "M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2" },
  { href: "/database", label: "Database madu", icon: "M12 2l8 4.6v9.2L12 20.5 4 15.8V6.6z" },
  { href: "/tanya-ai", label: "Tanya AI", icon: "M21 12a8 8 0 0 1-11.8 7L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" },
  { href: "/pengaturan", label: "Pengaturan alat", icon: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4" },
];

function online(lastSeen) {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 15 * 60 * 1000;
}

export function HoneyLogo({ size = 40 }) {
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 40 44" aria-hidden="true">
      <defs>
        <linearGradient id="logo-h" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD36E" />
          <stop offset="1" stopColor="#E58A17" />
        </linearGradient>
      </defs>
      <path d="M20 2 L37 12 L37 32 L20 42 L3 32 L3 12 Z" fill="url(#logo-h)" stroke="rgba(255,240,210,0.6)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M3 24 C 11 20, 16 28, 22 24 S 33 20, 37 24 L37 32 L20 42 L3 32 Z" fill="rgba(140,70,0,0.35)" />
    </svg>
  );
}

export default function Shell({ children }) {
  const path = usePathname();
  const router = useRouter();
  const [showIntro, setShowIntro] = useState(false);
  const [introRun, setIntroRun] = useState({ key: 0, sound: false });
  const [hasClips, setHasClips] = useState(false);

  useEffect(() => {
    fetch("/intro/narasi-1.mp3", { method: "HEAD" })
      .then((r) => setHasClips(r.ok))
      .catch(() => setHasClips(false));
  }, []);
  const [auth, setAuth] = useState({ user: null, isAdmin: false, ready: false });
  const [device, setDevice] = useState(null);

  useEffect(() => {
    const sb = supabase();
    async function load(session) {
      const user = session?.user ?? null;
      let isAdmin = false;
      if (user) {
        const { data } = await sb.rpc("is_admin");
        isAdmin = data === true;
      }
      setAuth({ user, isAdmin, ready: true });
    }
    sb.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      setTimeout(() => load(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const sb = supabase();
    const fetchDevice = () =>
      sb
        .from("devices")
        .select("id, name, firmware, wifi_ssid, last_seen, next_sample_name, next_reference_id")
        .eq("id", DEVICE_ID)
        .maybeSingle()
        .then(({ data }) => setDevice(data));
    fetchDevice();
    const ch = sb
      .channel("shell-device")
      .on("postgres_changes", { event: "*", schema: "public", table: "devices" }, fetchDevice)
      .subscribe();
    const t = setInterval(fetchDevice, 60000);
    return () => {
      clearInterval(t);
      sb.removeChannel(ch);
    };
  }, []);

  const isOnline = online(device?.last_seen);

  useEffect(() => {
    if (document.documentElement.classList.contains("intro-on")) setShowIntro(true);
  }, []);

  const endIntro = useCallback(() => {
    document.documentElement.classList.remove("intro-on", "intro-reveal");
    setShowIntro(false);
    setIntroRun((r) => ({ key: r.key + 1, sound: false }));
  }, []);

  const introWithSound = useCallback(() => {
    document.documentElement.classList.remove("intro-reveal");
    document.documentElement.classList.add("intro-on");
    setIntroRun((r) => ({ key: r.key + 1, sound: true }));
  }, []);

  function replayIntro() {
    if (path !== "/") router.push("/");
    document.documentElement.classList.add("intro-on");
    setShowIntro(true);
  }

  return (
    <AuthCtx.Provider value={auth}>
      <div className="backdrop" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        <svg className="hexes">
          <defs>
            <pattern id="hexgrid" width="56" height="97" patternUnits="userSpaceOnUse">
              <path d="M28 0 L56 16 L56 48.5 L28 64.5 L0 48.5 L0 16 Z M28 64.5 L28 97" fill="none" stroke="#FFE2B0" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#hexgrid)" />
        </svg>
      </div>
      {showIntro && <Intro key={introRun.key} withSound={introRun.sound} onDone={endIntro} onSoundRequest={introWithSound} hasClips={hasClips} />}
      <div className="layout">
        <nav className="side glass" aria-label="Menu utama">
          <Link href="/" className="brand">
            <HoneyLogo />
            <div>
              <div className="brand-name">honest</div>
              <div className="brand-sub">uji kemurnian madu</div>
            </div>
          </Link>
          <div className="nav">
            {NAV.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className={active ? "nav-item active" : "nav-item"} aria-current={active ? "page" : undefined}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={n.icon} />
                  </svg>
                  <span>{n.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="device-box">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 14 }}>{device?.name ?? DEVICE_ID}</span>
              <span className="row-center" style={{ fontSize: 12, color: isOnline ? "#8EEBC0" : "#C9B9A6" }}>
                <span className={isOnline ? "led on" : "led off"} />
                {isOnline ? "Online" : "Offline"}
              </span>
            </div>
            <div className="faint" style={{ fontSize: 12, lineHeight: 1.5 }}>
              {device?.last_seen
                ? `${device?.wifi_ssid ? device.wifi_ssid + ", d" : "D"}ata terakhir masuk pukul ${time(device.last_seen)}`
                : "Alat belum pernah mengirim data"}
            </div>
          </div>
          <div className="login-box">
            <button type="button" className="link-btn" onClick={replayIntro} style={{ marginBottom: 6 }}>Putar intro</button>
            {auth.user ? (
              <>
                <div className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{auth.user.email}</div>
                <div className="faint">{auth.isAdmin ? "Admin" : "Belum terdaftar sebagai admin"}</div>
                <button className="link-btn" onClick={() => supabase().auth.signOut()}>Keluar</button>
              </>
            ) : (
              <Link href="/login">Masuk sebagai admin</Link>
            )}
          </div>
        </nav>
        <main className="main">{children}</main>
      </div>
    </AuthCtx.Provider>
  );
}
