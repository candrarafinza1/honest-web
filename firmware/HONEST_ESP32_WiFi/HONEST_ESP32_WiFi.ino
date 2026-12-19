/*
  HONEST - Honey Electrical Sensing Tool
  Versi ESP32 + WiFi (mengirim hasil ke dashboard web)

  Sama dengan versi offline, ditambah:
  - Setiap hasil dikirim ke database Supabase lewat WiFi.
  - Kurva kalibrasi dan batas diambil dari halaman "Pengaturan alat" di web,
    lalu disimpan di memori ESP32 (tetap ada walau listrik mati).
  - Kalau WiFi tidak ada, alat tetap bekerja seperti biasa memakai kalibrasi terakhir.

  Library (Library Manager):
  - LiquidCrystal I2C  (Frank de Brabander)
  - OneWire            (Paul Stoffregen)
  - DallasTemperature  (Miles Burton)
  - ArduinoJson        (Benoit Blanchon), versi 7
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <ArduinoJson.h>

// ================== WIFI DAN SERVER (WAJIB DIISI) ==================
const char *WIFI_SSID     = "ISI_NAMA_WIFI";
const char *WIFI_PASSWORD = "ISI_PASSWORD_WIFI";
const char *DEVICE_ID     = "HONEST-01";
const char *DEVICE_KEY    = "ISI_KUNCI_ALAT";   // kunci rahasia alat, jangan dibagikan
const char *INGEST_URL    = "https://ijriowavewfxsfjimnkr.supabase.co/functions/v1/ingest";
const char *FIRMWARE      = "v1.1-wifi";

// ================== PIN ==================
const int PIN_A        = 25;  // penggerak A, lewat resistor 10k
const int PIN_B        = 26;  // penggerak B, langsung ke elektroda 2
const int PIN_UKUR     = 34;  // titik ukur (ADC1, aman dipakai bersama WiFi)
const int PIN_SUHU     = 4;   // data DS18B20 (pull-up 4,7k ke 3V3)
const int TOMBOL_MULAI = 18;
const int TOMBOL_RESET = 19;
const int LED_HIJAU    = 32;
const int LED_MERAH    = 33;
const int PIN_SDA      = 21;
const int PIN_SCL      = 22;

// ================== PENGATURAN TETAP ==================
const float R_REF           = 10000.0; // ohm, isi hasil ukur multimeter
const float VCC_MV          = 3300.0;  // mV, isi hasil ukur pin 3V3
const int   JUMLAH_SIKLUS   = 400;
const int   JUMLAH_BACAAN   = 10;
const float ALFA            = 0.02;
const float BATAS_KERING_MV = 3050.0;

// ================== KALIBRASI (bisa diubah dari web) ==================
const int MAKS_TITIK = 10;
float kurvaPersen[MAKS_TITIK] = {0, 20, 50, 100};
float kurvaG[MAKS_TITIK]      = {1200.0, 1037.5, 590.4, 21.6};
int   nKurva       = 4;
float batasAsli    = 3.0;
float batasEncer   = 1.10;
int   versiKalibrasi = 0;

LiquidCrystal_I2C lcd(0x27, 16, 2);  // kalau LCD kosong, coba 0x3F
OneWire oneWire(PIN_SUHU);
DallasTemperature sensorSuhu(&oneWire);
Preferences memori;

// ================== TAMPILAN ==================
void tulisLCD(const char *b1, const char *b2) {
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(b1);
  lcd.setCursor(0, 1); lcd.print(b2);
}

void lampu(bool hijau, bool merah) {
  digitalWrite(LED_HIJAU, hijau ? HIGH : LOW);
  digitalWrite(LED_MERAH, merah ? HIGH : LOW);
}

void kedip(int pinLed, int kali) {
  for (int i = 0; i < kali; i++) {
    digitalWrite(pinLed, HIGH); delay(200);
    digitalWrite(pinLed, LOW);  delay(200);
  }
}

bool tombolDitekan(int pin) {
  if (digitalRead(pin) == LOW) {
    delay(50);
    if (digitalRead(pin) == LOW) {
      while (digitalRead(pin) == LOW) delay(10);
      return true;
    }
  }
  return false;
}

void layarAwal() {
  lampu(false, false);
  tulisLCD("HONEST siap", WiFi.status() == WL_CONNECTED ? "Tekan MULAI  web" : "Tekan MULAI");
}

// ================== MEMORI KALIBRASI ==================
void simpanKalibrasi() {
  memori.begin("honest", false);
  memori.putInt("n", nKurva);
  memori.putBytes("p", kurvaPersen, sizeof(kurvaPersen));
  memori.putBytes("g", kurvaG, sizeof(kurvaG));
  memori.putFloat("asli", batasAsli);
  memori.putFloat("encer", batasEncer);
  memori.putInt("versi", versiKalibrasi);
  memori.end();
}

void bacaKalibrasi() {
  memori.begin("honest", true);
  if (memori.isKey("n")) {
    nKurva = memori.getInt("n", nKurva);
    memori.getBytes("p", kurvaPersen, sizeof(kurvaPersen));
    memori.getBytes("g", kurvaG, sizeof(kurvaG));
    batasAsli = memori.getFloat("asli", batasAsli);
    batasEncer = memori.getFloat("encer", batasEncer);
    versiKalibrasi = memori.getInt("versi", 0);
  }
  memori.end();
}

// Baca bagian "config" dari jawaban server. Kembalikan true kalau kalibrasi berubah.
bool terapkanConfig(JsonVariant cfg) {
  if (cfg.isNull()) return false;
  int versi = cfg["version"] | 0;
  if (versi == versiKalibrasi) return false;
  JsonArray kurva = cfg["curve"].as<JsonArray>();
  int n = 0;
  for (JsonObject t : kurva) {
    if (n >= MAKS_TITIK) break;
    kurvaPersen[n] = t["p"] | 0.0f;
    kurvaG[n] = t["g"] | 0.0f;
    n++;
  }
  if (n < 2) return false;
  nKurva = n;
  batasAsli = cfg["batas_asli"] | batasAsli;
  batasEncer = cfg["batas_encer"] | batasEncer;
  versiKalibrasi = versi;
  simpanKalibrasi();
  Serial.printf("Kalibrasi baru dari web (versi %d, %d titik)\n", versiKalibrasi, nKurva);
  return true;
}

// ================== WIFI DAN KIRIM DATA ==================
void sambungWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long mulai = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - mulai < 10000) delay(250);
  Serial.println(WiFi.status() == WL_CONNECTED ? "WiFi tersambung" : "WiFi gagal, lanjut offline");
}

// method "GET" = ambil kalibrasi saja; "POST" = kirim hasil.
bool hubungiServer(const char *method, const String &body) {
  sambungWiFi();
  if (WiFi.status() != WL_CONNECTED) return false;

  WiFiClientSecure klien;
  klien.setInsecure();  // sederhana untuk lomba; koneksi tetap terenkripsi
  HTTPClient http;
  if (!http.begin(klien, INGEST_URL)) return false;
  http.setTimeout(10000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-key", DEVICE_KEY);
  http.addHeader("x-firmware", FIRMWARE);
  http.addHeader("x-wifi", WIFI_SSID);

  int kode = (strcmp(method, "GET") == 0) ? http.GET() : http.POST(body);
  String jawaban = http.getString();
  http.end();
  Serial.printf("Server menjawab %d: %s\n", kode, jawaban.c_str());
  if (kode != 200) return false;

  JsonDocument doc;
  if (deserializeJson(doc, jawaban) == DeserializationError::Ok) {
    terapkanConfig(doc["config"]);
  }
  return true;
}

bool kirimHasil(const char *kategori, float suhu, bool suhuOK, float v, float rx, float g, float g25, float sirup, float kemurnian, bool adaPersen) {
  JsonDocument doc;
  doc["category"] = kategori;
  doc["temp_c"] = suhu;
  doc["temp_ok"] = suhuOK;
  doc["v_mv"] = v;
  if (rx > 0) doc["rx_ohm"] = rx;
  if (g > 0) doc["g_us"] = g;
  if (g25 > 0) doc["g25_us"] = g25;
  if (adaPersen) {
    doc["syrup_pct"] = sirup;
    doc["purity_pct"] = kemurnian;
  }
  String body;
  serializeJson(doc, body);
  return hubungiServer("POST", body);
}

// ================== PENGUKURAN ==================
float bacaSuhu() {
  sensorSuhu.requestTemperatures();
  return sensorSuhu.getTempCByIndex(0);
}

float bacaTegangan() {
  unsigned long jumlah = 0;
  for (int i = 0; i < JUMLAH_SIKLUS; i++) {
    digitalWrite(PIN_B, LOW);
    digitalWrite(PIN_A, HIGH);
    delayMicroseconds(250);
    jumlah += analogReadMilliVolts(PIN_UKUR);
    delayMicroseconds(200);

    digitalWrite(PIN_A, LOW);
    digitalWrite(PIN_B, HIGH);
    delayMicroseconds(250);
    analogReadMilliVolts(PIN_UKUR);
    delayMicroseconds(200);
  }
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  return jumlah / (float)JUMLAH_SIKLUS;
}

float hitungPersenSirup(float g25) {
  if (g25 >= kurvaG[0]) return 0.0;
  for (int i = 0; i < nKurva - 1; i++) {
    float gAtas = kurvaG[i], gBawah = kurvaG[i + 1];
    if (g25 <= gAtas && g25 >= gBawah) {
      return kurvaPersen[i] + (gAtas - g25) / (gAtas - gBawah) * (kurvaPersen[i + 1] - kurvaPersen[i]);
    }
  }
  return kurvaPersen[nKurva - 1];
}

// Tampilkan pesan singkat soal pengiriman, lalu kembalikan layar hasil.
void infoKirim(bool berhasil, const char *b1, const char *b2) {
  tulisLCD(b1, berhasil ? "Terkirim ke web" : "Gagal kirim web");
  delay(1500);
  tulisLCD(b1, b2);
}

void jalankanPengujian() {
  char baris[17];
  lampu(false, false);

  // ---- Tahap 1: suhu ----
  tulisLCD("Tahap 1: suhu", "Membaca...");
  float suhu = bacaSuhu();
  bool suhuOK = (suhu > -50.0 && suhu < 85.0);
  if (!suhuOK) {
    tulisLCD("Sensor suhu", "tak terbaca");
    delay(2000);
    tulisLCD("Pakai suhu", "anggap 25 C");
    suhu = 25.0;
    delay(1500);
  } else {
    snprintf(baris, sizeof(baris), "Suhu %.1f C", suhu);
    tulisLCD("Tahap 1: suhu", baris);
    delay(1500);
  }

  // ---- Tahap 2: daya hantar listrik ----
  float totalMv = 0;
  for (int i = 0; i < JUMLAH_BACAAN; i++) {
    snprintf(baris, sizeof(baris), "Mengukur %d/%d", i + 1, JUMLAH_BACAAN);
    tulisLCD("Tahap 2: madu", baris);
    totalMv += bacaTegangan();
    if (tombolDitekan(TOMBOL_RESET)) { layarAwal(); return; }
  }
  float v = totalMv / JUMLAH_BACAAN;

  if (v > BATAS_KERING_MV) {
    lampu(false, true);
    tulisLCD("PROBE KERING", "Celup ke madu");
    kirimHasil("PROBE_KERING", suhu, suhuOK, v, 0, 0, 0, 0, 0, false);
    tulisLCD("PROBE KERING", "Celup ke madu");
    return;
  }
  if (v < 5.0) {
    lampu(false, true);
    tulisLCD("CEK PROBE", "Elektroda nempel");
    kirimHasil("CEK_PROBE", suhu, suhuOK, v, 0, 0, 0, 0, 0, false);
    tulisLCD("CEK PROBE", "Elektroda nempel");
    return;
  }

  float rx  = R_REF * v / (VCC_MV - v);
  float g   = 1000000.0 / rx;
  float g25 = g / (1.0 + ALFA * (suhu - 25.0));
  Serial.printf("Suhu %.1f C | V %.1f mV | Rx %.1f ohm | G %.1f uS | G25 %.1f uS\n", suhu, v, rx, g, g25);

  // ---- Tahap 3: hasil ----
  if (g25 > kurvaG[0] * batasEncer) {
    tulisLCD("MADU ENCER", "Terlalu encer");
    kedip(LED_MERAH, 3);
    lampu(false, true);
    infoKirim(kirimHasil("ENCER", suhu, suhuOK, v, rx, g, g25, 0, 0, false), "MADU ENCER", "Terlalu encer");
    return;
  }

  if (g25 < kurvaG[nKurva - 1]) {
    tulisLCD("TIDAK DIKENALI", "Perlu uji lab");
    for (int i = 0; i < 3; i++) { lampu(true, true); delay(200); lampu(false, false); delay(200); }
    lampu(true, true);
    infoKirim(kirimHasil("TIDAK_DIKENALI", suhu, suhuOK, v, rx, g, g25, 0, 0, false), "TIDAK DIKENALI", "Perlu uji lab");
    return;
  }

  float sirup = hitungPersenSirup(g25);
  if (sirup < 0) sirup = 0;
  if (sirup > 100) sirup = 100;
  float kemurnian = 100.0 - sirup;
  Serial.printf("Sirup %.1f %% | Kemurnian %.1f %%\n", sirup, kemurnian);

  if (sirup <= batasAsli) {
    tulisLCD("MADU ASLI", "Kemurnian 100%");
    kedip(LED_HIJAU, 3);
    lampu(true, false);
    infoKirim(kirimHasil("ASLI", suhu, suhuOK, v, rx, g, g25, sirup, 100.0, true), "MADU ASLI", "Kemurnian 100%");
  } else {
    snprintf(baris, sizeof(baris), "Kemurnian %d%%", (int)(kemurnian + 0.5));
    tulisLCD("MADU CAMPURAN", baris);
    kedip(LED_MERAH, 3);
    lampu(false, true);
    infoKirim(kirimHasil("CAMPURAN", suhu, suhuOK, v, rx, g, g25, sirup, kemurnian, true), "MADU CAMPURAN", baris);
  }
}

// ================== SETUP & LOOP ==================
void setup() {
  Serial.begin(115200);
  pinMode(PIN_A, OUTPUT);
  pinMode(PIN_B, OUTPUT);
  digitalWrite(PIN_A, LOW);
  digitalWrite(PIN_B, LOW);
  pinMode(TOMBOL_MULAI, INPUT_PULLUP);
  pinMode(TOMBOL_RESET, INPUT_PULLUP);
  pinMode(LED_HIJAU, OUTPUT);
  pinMode(LED_MERAH, OUTPUT);
  analogReadResolution(12);

  Wire.begin(PIN_SDA, PIN_SCL);
  lcd.init();
  lcd.backlight();
  sensorSuhu.begin();
  sensorSuhu.setResolution(12);

  bacaKalibrasi();
  tulisLCD("HONEST", "Sambung WiFi...");
  bool ok = hubungiServer("GET", "");
  tulisLCD("HONEST", ok ? "Web tersambung" : "Mode offline");
  delay(1500);
  layarAwal();
  Serial.println("HONEST siap. Tekan MULAI.");
}

void loop() {
  if (tombolDitekan(TOMBOL_MULAI)) jalankanPengujian();
  if (tombolDitekan(TOMBOL_RESET)) { layarAwal(); Serial.println("Reset."); }
}
