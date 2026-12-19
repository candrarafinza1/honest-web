"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { supabase, DEVICE_ID } from "@/lib/supabase";
import { time } from "@/lib/format";

const AuthCtx = createContext({ user: null, isAdmin: false, ready: false });
export const useAuth = () => useContext(AuthCtx);

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/riwayat", label: "Riwayat pengujian" },
  { href: "/database", label: "Database madu" },
  { href: "/tanya-ai", label: "Tanya AI" },
  { href: "/pengaturan", label: "Pengaturan alat" },
];

function online(lastSeen) {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 15 * 60 * 1000;
}

export default function Shell({ children }) {
  const path = usePathname();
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

  return (
    <AuthCtx.Provider value={auth}>
      <div className="layout">
        <nav className="side" aria-label="Menu utama">
          <div className="brand">
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <path d="M18 2 L32 10 L32 26 L18 34 L4 26 L4 10 Z" fill="#F2A93B" />
              <path d="M13 12 V24 M23 12 V24 M13 18 H23" stroke="#16202A" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <div>
              <div className="brand-name">HONEST</div>
              <div className="brand-sub">Honey Electrical Sensing Tool</div>
            </div>
          </div>
          <div className="nav">
            {NAV.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className={active ? "nav-item active" : "nav-item"}>
                  <span className="dot" />
                  <span>{n.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="device-box">
            <div className="muted-light small">Alat terhubung</div>
            <div className="mono">{device?.name ?? DEVICE_ID}</div>
            <div className="row-center small">
              <span className={isOnline ? "led on" : "led off"} />
              <span>
                {isOnline ? "Online" : "Offline"}
                {device?.wifi_ssid ? " · " + device.wifi_ssid : ""}
              </span>
            </div>
            <div className="muted-light small">
              {device?.last_seen ? "Terakhir kirim data " + time(device.last_seen) : "Belum pernah mengirim data"}
            </div>
          </div>
          <div className="login-box small">
            {auth.user ? (
              <>
                <div className="muted-light">{auth.user.email}</div>
                <div className="muted-light">{auth.isAdmin ? "Admin" : "Belum terdaftar sebagai admin"}</div>
                <button className="link-btn" onClick={() => supabase().auth.signOut()}>
                  Keluar
                </button>
              </>
            ) : (
              <Link href="/login" className="link-light">
                Masuk sebagai admin
              </Link>
            )}
          </div>
        </nav>
        <main className="main">{children}</main>
      </div>
    </AuthCtx.Provider>
  );
}
