'use strict';
// Profiller, ayarlar ve geçmiş — kullanıcı verisi klasöründe tek bir JSON dosyası.

const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  theme: 'light',         // system | light | dark
  safeMode: true,         // uygulama sonrası onay sayacı + otomatik geri alma
  safeSeconds: 20,
  conflictCheck: true,    // statik IP uygulamadan önce ağda çakışma kontrolü
  closeToTray: false,
  showVirtual: false,
  lastAdapter: null,
  notify: true,                        // bağlantı kopması / otomatik profil bildirimleri
  hotkey: 'CommandOrControl+Alt+I',
  cli: true,              // vela komut satırı erişimi    // genel kısayol ('off' = kapalı)
  newDevAlert: true,                   // ağa yeni cihaz katılınca bildir
  autoSpeed: 'off',                    // otomatik hız testi aralığı (saat) ya da 'off'
  zoom: 1,                             // yazı boyutu (arayüz ölçeği)
  quotaGB: 0,                          // aylık internet kotası (0 = yok)
  quotaDay: 1,                         // kota döneminin başladığı gün
  mini: false,                         // köşedeki mini pencere
  autoShare: false,                    // tanımadığım ağlarda paylaşımı kapat (Ortak ağ yap)
  trustedNets: [],                     // paylaşımın açık kalacağı (Özel) ağlar
  insecureAlert: true,                 // şifresiz / WEP ağlarda uyar
  lang: 'tr',                          // arayüz dili
  autoUpdate: true,                    // güncellemeleri kendiliğinden denetle
  updateSource: '',                    // güncelleme klasörü ya da adresi
  sound: false,                        // kesinti başlayınca ve bitince kısa ses
  compact: false,                      // sık yerleşim (küçük ekranlar)
  weeklySummary: true,                 // pazar akşamı haftalık özet bildirimi
  openWifiGuard: true,                 // şifresiz ağda paylaşımı kendiliğinden kapat
  gwWatch: true,                       // modemin kimliği değişirse uyar (sahte modem)
};
const EXTRA = ['inbox', 'hourly', 'health', 'wifiSeen', 'sigmap', 'connSeen', 'ipOrder', 'favDevs', 'pingmon', 'field', 'book'];

const SEED_PROFILES = [
  {
    id: 'seed-dhcp',
    name: 'Otomatik (DHCP)',
    emoji: '🌐',
    color: 'green',
    favorite: true,
    mode: 'dhcp',
    ips: [],
    gateway: '',
    metric: '',
    dnsMode: 'auto',
    dns: [],
    created: Date.now(),
  },
];

let file = null;
let data = null;

function init(dir, legacy = []) {
  file = path.join(dir, 'vela-data.json');
  // Eski adı (IP Pilot) ile kaydedilmiş verileri bir kez taşı
  if (!fs.existsSync(file)) {
    const old = [path.join(dir, 'ip-pilot-data.json'), ...legacy].find((p) => fs.existsSync(p));
    if (old) {
      try { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(old, file); } catch (_) { /* yeni veriyle devam */ }
    }
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    data = {
      profiles: Array.isArray(raw.profiles) ? raw.profiles : [],
      history: Array.isArray(raw.history) ? raw.history : [],
      speed: Array.isArray(raw.speed) ? raw.speed : [],
      outages: Array.isArray(raw.outages) ? raw.outages : [],
      devices: raw.devices && typeof raw.devices === 'object' ? raw.devices : {},
      traffic: raw.traffic && typeof raw.traffic === 'object' ? raw.traffic : {},
      events: Array.isArray(raw.events) ? raw.events : [],
      schedules: Array.isArray(raw.schedules) ? raw.schedules : [],
      ui: raw.ui && typeof raw.ui === 'object' ? raw.ui : {},
      secReport: raw.secReport && typeof raw.secReport === 'object' ? raw.secReport : {},
      settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    };
    for (const k of EXTRA) data[k] = raw[k] && typeof raw[k] === 'object' ? raw[k] : undefined;
  } catch (_) {
    data = { profiles: SEED_PROFILES, history: [], speed: [], outages: [], devices: {}, traffic: {}, events: [], schedules: [], ui: {}, settings: { ...DEFAULT_SETTINGS } };
    write();
  }
}

function write() {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

const get = () => data;

function set(key, value) {
  if (!['profiles', 'history', 'settings', 'speed', 'outages', 'devices', 'traffic', 'events', 'schedules', 'ui', 'secReport', ...EXTRA].includes(key)) return false;
  data[key] = key === 'settings' ? { ...DEFAULT_SETTINGS, ...value } : value;
  write();
  return true;
}

module.exports = { init, get, set };
