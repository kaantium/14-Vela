# Vela

Windows 10/11 için IP yapılandırma yöneticisi. Arayüzü macOS tasarım dilinden ilham alıyor.

## Çalıştırma

```bash
git clone https://github.com/kaantium/14-Vela.git
cd 14-Vela
npm install
npm start
```

Ayarları değiştirmek için yönetici yetkisi gerekir. Uygulama yetkisiz açılırsa okuma modunda çalışır ve kenar çubuğunda **“Yönetici izni gerekli”** düğmesi çıkar. Bu düğme uygulamayı UAC onayıyla yeniden başlatır.

## Kurulum paketi (.exe)

```bash
npm run dist
```

`dist/<sürüm>/` klasöründe bir kurulum sihirbazı (NSIS) ve tek dosyalık taşınabilir sürüm oluşur. İkisi de her açılışta otomatik olarak yönetici izni ister.

## Özellikler

- **DHCP ⇄ statik** geçişi, kayan segment kontrolüyle
- **Çoklu IP**: aynı karta 2., 3., 4. … adres (16'ya kadar). Birincil adresi numarasına tıklayarak sen seçersin, sıra hatırlanır
- **Favori cihazlar**: PLC, kamera, switch gibi cihazları kaydet; seçince o bloktan bir adres mevcut yapılandırmaya eklenir, tek tıkla kaldırılır
- **Tanıtım turu**: ilk açılışta özellikleri canlandırmalarla anlatan kısa tur (Ctrl K → "Tanıtım" ile yeniden açılır)
- Canlı doğrulama ve alt ağ bilgisi (ağ, adres sayısı, aralık), `192.168.1.50/24` yapıştırma desteği, maske seçici, ağ geçidi önerisi
- Hazır DNS seçenekleri: Cloudflare, Google, Quad9, AdGuard, OpenDNS
- **Profiller**: 36 konulu simge (yerler, cihazlar, ağ) ve renkle kişiselleştirme, addan simge önerisi, favoriler, tek tıkla uygulama, JSON ile içe/dışa aktarma
- **Güvenli uygulama**: değişiklikten sonra bağlantı testi yapılır. Onaylamazsan önceki ayara otomatik dönülür.
- **IP çakışma kontrolü**: statik adres vermeden önce adresin ağda kullanılıp kullanılmadığına bakılır
- **Zaman çizelgesi**: ayar değişiklikleri (tek tıkla geri alınır), kesintiler, hız testleri, ağ değişimleri, yeni cihazlar ve görevler tek akışta, filtrelenebilir
- **Trafik**: canlı indirme/yükleme grafiği, günlük ve dönemlik toplamlar, aylık kota uyarısı (%80 / %100), internete bağlanan uygulamalar ve bağlandıkları kuruluşlar
- **Wi-Fi sinyal ve kanal analizi**: canlı sinyal (dBm), çevredeki ağların kanal grafiği, en sakin kanal önerisi
- **Ağ güvenliği**: şifresiz / WEP ağ uyarısı; güvenilen ağlar Özel, diğerleri kendiliğinden Ortak ağ (paylaşım kapalı)
- **Mini pencere**: her zaman üstte duran küçük kutu (anlık hız, ping, durum)
- **Ağ haritası**: cihazlar modemin çevresinde, gecikmeye göre renkli bağlantılarla
- **Zamanlanmış görevler**: belirli saat ve günlerde profil uygula, DNS temizle, IP yenile, hız testi
- **Güncelleme**: bir klasörden ya da adresten yeni sürümü bulup sessizce kurar
- **Dil**: Türkçe ve İngilizce
- **Komut paleti** (Ctrl+K): IP yazınca doğrudan düzenleyiciye alır
- **Sistem tepsisi**: favori profiller sağ tık menüsünde
- **Araçlar**: genel IP, ping, alt ağ hesaplayıcı, DNS önbelleği temizleme, DHCP yenileme, kartı aç/kapat
- Açık/koyu tema, Windows 11 Mica arka planı. Geniş ekranda iki sütun, orta genişlikte ikon şeridi, dar ekranda çekmece menü.

## Kısayollar

| Tuş | İşlev |
|---|---|
| Ctrl K | Komut paleti |
| Ctrl Enter | Uygula |
| Ctrl S | Profil olarak kaydet |
| Ctrl 1…9 | Favori profili uygula |
| Ctrl R | Yenile |

## Proje yapısı

```
src/
├─ main/                 Electron ana süreci
│  ├─ main.js            pencere, tepsi, IPC, yetki yükseltme, komut satırı sunucusu
│  ├─ preload.js         arayüze açılan güvenli köprü (window.api)
│  ├─ store.js           profiller, ayarlar, geçmiş (%APPDATA%Velaela-data.json)
│  ├─ updater.js         klasörden ya da adresten güncelleme
│  ├─ network/           ağ işlemleri
│  │  ├─ netops.js       PowerShell NetTCPIP/DnsClient işlemleri (kalıcı PowerShell süreci)
│  │  ├─ wifi.js         Wi-Fi ağları, sinyal, kanal
│  │  ├─ probe.js        bağlantı ve cihaz yoklamaları
│  │  ├─ traffic.js      trafik ve uygulama bağlantıları
│  │  ├─ speedtest.js    hız testi
│  │  ├─ security.js     ağ güvenliği denetimi
│  │  └─ geo.js          IP → ülke (assets/geo.bin)
│  └─ tools/             saha araçları
│     ├─ pingmon.js      Ping İzleyici motoru
│     ├─ fieldtools.js   Saha Kiti: cihaz bulma, LLDP/CDP, DHCP sunucusu, WoL, yol izleme…
│     ├─ webpanel.js     Vela içinde cihaz yönetim panelleri
│     └─ termhost.js     Vela terminali (ConPTY)
└─ renderer/             arayüz (çerçevesiz HTML/CSS/JS)
   ├─ index.html, app.js, styles.css, icons.js, netcalc.js
   ├─ i18n.js, i18n-en.js   çeviri motoru ve İngilizce sözlük
   ├─ mini/              her zaman üstte duran mini pencere
   ├─ images/            arayüzdeki logolar
   └─ vendor/            xterm.js (MIT)
assets/                  uygulama simgeleri, ülke verisi
scripts/                 geliştirme kısayolları
dist/<sürüm>/            npm run dist çıktısı (her sürüm kendi klasöründe)
```

Kullanıcı verisi PowerShell betiklerine metin olarak gömülmez, base64 JSON olarak aktarılır.

## Gizlilik

Vela hiçbir kişisel veri toplamaz ve uzak bir sunucuya göndermez. Ayarlar, konumlar ve geçmiş yalnızca bilgisayarında (`%APPDATA%\Vela`) tutulur. Uygulama yalnızca şu durumlarda dış adreslere bağlanır:

- **Genel IP**: `api.ipify.org`
- **Hız testi**: `speed.cloudflare.com`
- **Bağlantı denetimi**: `www.msftconnecttest.com` (Windows'un kendi kullandığı adres)
- **Güncelleme**: yalnızca Ayarlar'da kendin girdiğin klasör ya da adres

Ağ güvenliği denetimi yalnızca kendi modemine (ağ geçidine) bağlanır; dışarıdaki adresleri taramaz.

## Lisans

Kod [MIT Lisansı](LICENSE) ile dağıtılır. "Vela" adı ve logosu bu lisansın kapsamında değildir; çatallanan sürümlerde farklı bir ad ve logo kullanılmalıdır.

IP ülke verisi: [NRO](https://www.nro.net) · CC BY 4.0 (`assets/geo-LICENSE.txt`).
