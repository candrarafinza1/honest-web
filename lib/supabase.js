import { createClient } from "@supabase/supabase-js";

// Kunci ini memang publik (publishable). Keamanan data diatur oleh Row Level Security di Supabase.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ijriowavewfxsfjimnkr.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_rPrYgBiWTBd-9YoSyOgwAA_NdeyHXxu";

export const DEVICE_ID = "HONEST-01";

let client;
export function supabase() {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
