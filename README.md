<a name="top"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/hero-dark.svg">
  <img alt="Vela — Bloğa gir, cihaza ulaş. Electron 45 · PowerShell NetTCPIP · ConPTY · xterm.js" src=".github/readme/assets/hero-light.svg" width="100%">
</picture>

<p align="center">
<a href="#genel"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/nav-genel-dark.svg"><img alt="01 Genel Bakış" src=".github/readme/assets/nav-genel-light.svg"></picture></a>
<a href="#nasil"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/nav-nasil-dark.svg"><img alt="02 Nasıl Çalışır" src=".github/readme/assets/nav-nasil-light.svg"></picture></a>
<a href="#kurulum"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/nav-kurulum-dark.svg"><img alt="03 Kurulum" src=".github/readme/assets/nav-kurulum-light.svg"></picture></a>
<a href="#saha"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/nav-saha-dark.svg"><img alt="04 Saha Araçları" src=".github/readme/assets/nav-saha-light.svg"></picture></a>
<a href="#gelistirme"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/nav-gelistirme-dark.svg"><img alt="05 Geliştirme" src=".github/readme/assets/nav-gelistirme-light.svg"></picture></a>
</p>

<br>

<a name="genel"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/sec-genel-dark.svg">
  <img alt="01 — Genel Bakış" src=".github/readme/assets/sec-genel-light.svg" width="100%">
</picture>

**Vela**, Windows 10 ve 11 için yazılmış bir IP ve ağ yöneticisi. Ağ kartını seçersin, adresi, maskeyi, ağ geçidini ve DNS'i yazarsın. Vela ayarı uygular ve bağlantıyı test eder. Onay vermezsen önceki ayara kendiliğinden döner.

Sahada çalışan biri için yazıldı. Aynı karta farklı bloklardan birden çok adres eklenebilir. Böylece `192.168.1.x` bloğundaki kameraya, `192.168.35.x` bloğundaki PLC'ye ve `10.0.0.x` bloğundaki switch'e kart ayarını değiştirmeden aynı anda ulaşılır. Fabrika ayarlı cihazı bulmak, switch portunu öğrenmek, modem yokken DHCP dağıtmak ya da cihazın web paneline girmek için başka bir programa geçmek gerekmez.

Hesap, bulut ya da sunucu yok. Profiller, cihaz defteri ve geçmiş yalnızca bilgisayarında durur. Cihaz şifreleri Windows DPAPI ile şifrelenir.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/stats-dark.svg">
  <img alt="Tek karta 16 IP · Saha Kiti'nde 9 araç · onaylanmayan ayar 20 saniyede geri döner · sunucu yok" src=".github/readme/assets/stats-light.svg" width="100%">
</picture>

<div align="right"><sub><a href="#top">↑ BAŞA DÖN</a></sub></div>

<a name="nasil"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/sec-nasil-dark.svg">
  <img alt="02 — Nasıl Çalışır" src=".github/readme/assets/sec-nasil-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/flow-dark.svg">
  <img alt="Bir ayarın yolculuğu: Arayüz → preload → main.js → netops (PowerShell) → Windows ağ kartı → bağlantı testi → onay → geçmiş. Onay gelmezse önceki ayar geri yüklenir." src=".github/readme/assets/flow-light.svg" width="100%">
</picture>

<table>
<tr>
<td width="50%" valign="top">

**Sayfalar**

| Sayfa | İşlev |
|:--|:--|
| <kbd>Ana Sayfa</kbd> | Bağlantı durumu, ağ sağlığı puanı, kartlar |
| <kbd>Wi-Fi Ağları</kbd> | Sinyal (dBm), kanal grafiği, en sakin kanal |
| <kbd>Ağdaki Cihazlar</kbd> | Tarama, ağ haritası, yeni cihaz bildirimi |
| <kbd>Ping İzleyici</kbd> | Birçok adresi aynı anda canlı izleme |
| <kbd>Saha Kiti</kbd> | 9 saha aracı, bkz. `04` |
| <kbd>Cihaz Defteri</kbd> | Cihaz, adres ve şifre kayıtları |
| <kbd>Paneller</kbd> | Cihaz web panelleri Vela içinde, sekmeli |
| <kbd>Terminal</kbd> | PowerShell, cmd, SSH, Telnet |
| <kbd>Güvenlik</kbd> | Modem ve ağ güvenliği denetimi |
| <kbd>Profiller</kbd> | Kayıtlı yapılandırmalar, tek tıkla uygulanır |
| <kbd>Araçlar</kbd> | Genel IP, ping, alt ağ hesabı, DNS temizleme |
| <kbd>Zaman Çizelgesi</kbd> | Değişiklikler, kesintiler ve testler tek akışta |

</td>
<td width="50%" valign="top">

**Kısayollar**

| Tuş | İşlev |
|:--|:--|
| <kbd>Ctrl</kbd> <kbd>K</kbd> | Komut paleti. IP yazınca doğrudan düzenleyiciye alır |
| <kbd>Ctrl</kbd> <kbd>Enter</kbd> | Uygula |
| <kbd>Ctrl</kbd> <kbd>S</kbd> | Profil olarak kaydet |
| <kbd>Ctrl</kbd> <kbd>1</kbd>…<kbd>9</kbd> | Favori profili uygula |
| <kbd>Ctrl</kbd> <kbd>R</kbd> | Yenile |

**Güvenli uygulama**

| Adım | Ne olur |
|:--|:--|
| <kbd>çakışma</kbd> | Statik adres vermeden önce adresin ağda boş olduğu denetlenir |
| <kbd>test</kbd> | Uygulamadan sonra ağ geçidi, internet erişimi ve DNS denenir |
| <kbd>onay</kbd> | Süre içinde onaylamazsan eski ayar geri gelir |
| <kbd>geri al</kbd> | Her değişiklik Zaman Çizelgesi'nden tek tıkla geri alınır |

</td>
</tr>
</table>

<details>
<summary><code>02.1</code> <b>Adres yapılandırması</b> <sub>· DHCP · statik · çoklu IP · profiller</sub></summary>
<br>

| Özellik | Ayrıntı |
|:--|:--|
| DHCP ⇄ statik | Kayan segment kontrolüyle geçiş |
| Çoklu IP | Aynı karta 16'ya kadar adres. Birincil adresi numarasına tıklayarak sen seçersin, sıra hatırlanır |
| Favori cihazlar | PLC, kamera, switch gibi cihazları kaydet. Seçince o bloktan bir adres mevcut yapılandırmaya eklenir, tek tıkla kaldırılır |
| Canlı doğrulama | Ağ, adres sayısı ve aralık bilgisi; `192.168.1.50/24` yapıştırma, maske seçici, ağ geçidi önerisi |
| DNS | Hazır seçenekler: Cloudflare, Google, Quad9, AdGuard, OpenDNS |
| Profiller | 36 konulu simge ve renk, addan simge önerisi, favoriler, JSON ile içe ve dışa aktarma |
| Zamanlanmış görevler | Belirli saat ve günlerde profil uygulama, DNS temizleme, IP yenileme, hız testi |

</details>

<details>
<summary><code>02.2</code> <b>İzleme ve analiz</b> <sub>· trafik · Wi-Fi · güvenlik · mini pencere</sub></summary>
<br>

| Özellik | Ayrıntı |
|:--|:--|
| Trafik | Canlı indirme ve yükleme grafiği, günlük ve dönemlik toplamlar, aylık kota uyarısı (%80 ve %100), internete bağlanan uygulamalar ve bağlandıkları kuruluşlar |
| Wi-Fi | Canlı sinyal, çevredeki ağların kanal grafiği, en sakin kanal önerisi |
| Ağ güvenliği | Şifresiz ve WEP ağ uyarısı. Güvenilen ağlar Özel, diğerleri kendiliğinden Ortak ağ olur (paylaşım kapalı) |
| Ağ haritası | Cihazlar modemin çevresinde, gecikmeye göre renkli bağlantılarla |
| Mini pencere | Her zaman üstte duran küçük kutu: anlık hız, ping, durum |
| Sistem tepsisi | Favori profiller sağ tık menüsünde |

</details>

<details>
<summary><code>02.3</code> <b>Gizlilik</b> <sub>· hangi adreslere, ne zaman bağlanır</sub></summary>
<br>

Vela kişisel veri toplamaz ve uzak bir sunucuya göndermez. Ayarlar, cihaz defteri, fotoğraflar ve geçmiş yalnızca `%APPDATA%\Vela` altında tutulur. Uygulama yalnızca şu durumlarda dış adreslere bağlanır:

| Ne zaman | Adres |
|:--|:--|
| Genel IP gösterilirken | `api.ipify.org` |
| Hız testinde | `speed.cloudflare.com` |
| Bağlantı denetiminde | `www.msftconnecttest.com` (Windows'un kendi kullandığı adres) |
| Güncellemede | Yalnızca Ayarlar'da kendin girdiğin klasör ya da `https://` adresi |

Ağ güvenliği denetimi yalnızca kendi modemine bağlanır, dışarıdaki adresleri taramaz. Kendinden imzalı sertifika istisnası yalnızca özel IP adreslerindeki ve yerel adlardaki cihaz panellerine uygulanır.

</details>

<div align="right"><sub><a href="#top">↑ BAŞA DÖN</a></sub></div>

<a name="kurulum"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/sec-kurulum-dark.svg">
  <img alt="03 — Kurulum" src=".github/readme/assets/sec-kurulum-light.svg" width="100%">
</picture>

**İndir ve kur.** Hazır kurulum dosyası [**Releases**](https://github.com/kaantium/14-Vela/releases/latest) sayfasında. Node.js ya da başka bir şey gerekmez.

| Dosya | Ne zaman |
|:--|:--|
| <kbd>Vela-Setup-<i>sürüm</i>.exe</kbd> | Önerilen. Vela'yı kurar, Başlat menüsüne ve masaüstüne ekler |
| <kbd>Vela-<i>sürüm</i>-Portable.exe</kbd> | Kurmadan çalıştırmak için, ör. USB bellekten |

1. Kurulum dosyasını indir ve çift tıkla. Sihirbaz açılır, istersen kurulum klasörünü değiştirebilirsin. Vela yönetici izni ister, çünkü ağ ayarlarını değiştirmek bunu gerektirir.
2. **Windows bilgisayarınızı korudu** uyarısı çıkarsa **Ek bilgi → Yine de çalıştır**'a tıkla. Vela dijital olarak imzalı olmadığı için Windows SmartScreen bu uyarıyı gösterir.
3. Kurulum bitince Vela açılır. Sonraki sürümleri kendiliğinden almak için `03.1`'e bak.

**Kaynaktan çalıştırmak** isteyen geliştiriciler için:

<table>
<tr>
<td width="33%" valign="top">

**`1` Gereksinimler**

Windows 10 ya da 11 (x64).<br>
Node.js **20+** ve npm.<br>
Ayar değiştirmek için yönetici hesabı.

</td>
<td width="33%" valign="top">

**`2` Kur ve çalıştır**

```bash
git clone https://github.com/kaantium/14-Vela.git
cd 14-Vela
npm install
npm start
```

</td>
<td width="33%" valign="top">

**`3` Paketle**

```bash
npm run dist
```

`dist/<sürüm>/` altında kurulum sihirbazı (NSIS) ve tek dosyalık taşınabilir sürüm oluşur.

</td>
</tr>
</table>

Vela yetkisiz açılırsa okuma modunda çalışır ve kenar çubuğunda **Yönetici izni gerekli** düğmesi çıkar. Bu düğme uygulamayı UAC onayıyla yeniden başlatır. Paketlenmiş sürümler her açılışta yönetici izni ister.

<details>
<summary><code>03.1</code> <b>Güncelleme</b> <sub>· klasörden ya da https adresinden</sub></summary>
<br>

Ayarlar'da bir güncelleme kaynağı girilir: paylaşılan bir ağ klasörü (`\\sunucu\vela`) ya da electron-builder'ın `latest.yml` dosyasını sunan bir `https://` adresi. Vela yeni sürümü bulur, indirir ve `sha512` özetini doğrular. Sonra kendini kapatıp yeni sürümü sessizce kurar.

Bu repodaki sürümleri takip etmek için kaynağa şunu yaz:

```text
https://github.com/kaantium/14-Vela/releases/latest/download
```

| Kural | Neden |
|:--|:--|
| Yalnızca `https://` | Düz `http`'de araya giren biri kurulum dosyasını ve özetini birlikte değiştirebilir |
| `sha512` zorunlu | Özetsiz `latest.yml` kabul edilmez |
| Dijital imza | Çalışan Vela imzalıysa kurulum dosyasının da aynı yayıncıyla imzalı olması aranır |

</details>

<details>
<summary><code>03.2</code> <b>Sorun giderme</b> <sub>· 3 yaygın durum</sub></summary>
<br>

| Durum | Çözüm |
|:--|:--|
| Ayarlar gri, değiştirilemiyor | Vela yönetici olarak çalışmıyor. Kenar çubuğundaki **Yönetici izni gerekli** düğmesine bas |
| `npm install` terminal modülünde hata veriyor | `@lydell/node-pty` hazır derlenmiş gelir. Node sürümünü 20+ yap, `node_modules` klasörünü silip yeniden kur |
| `vela` komutu bulunamıyor | Ayarlar'da **vela komutu** satırından kur, sonra yeni bir komut penceresi aç |

</details>

<div align="right"><sub><a href="#top">↑ BAŞA DÖN</a></sub></div>

<a name="saha"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/sec-saha-dark.svg">
  <img alt="04 — Saha Araçları" src=".github/readme/assets/sec-saha-light.svg" width="100%">
</picture>

**Saha Kiti**, kurulum ve arıza sırasında en çok gereken işleri tek sayfada toplar. Her araç seçili ağ kartı üzerinden çalışır.

| Araç | Ne işe yarar |
|:--|:--|
| <kbd>Fabrika ayarlı cihaz</kbd> | IP'sini bilmediğin yeni cihazı bulur. Markaların fabrika bloklarını hızlıca dener |
| <kbd>Switch portu</kbd> | Kablonun hangi switch'in hangi portunda olduğunu LLDP ve CDP ile gösterir |
| <kbd>Kablo ve port</kbd> | Bağlantı hızı, kopmalar, hatalı paketler |
| <kbd>Çakışma bekçisi</kbd> | Aynı IP'yi kullanan cihazları yakalar |
| <kbd>DHCP sunucusu</kbd> | Modem yokken cihazlara IP dağıtır |
| <kbd>Yol izleme</kbd> | Paketin nerede takıldığını adım adım gösterir |
| <kbd>Uzaktan bağlan</kbd> | SSH, Telnet, Uzak Masaüstü, Web |
| <kbd>Uyandır</kbd> | Kapalı cihazı ağ üzerinden açar (Wake-on-LAN) |
| <kbd>Saha raporu</kbd> | Yapılan işi fotoğraflarla birlikte PDF olarak teslim eder |

<details>
<summary><code>04.1</code> <b>Cihaz Defteri ve Paneller</b> <sub>· şifreli kayıt · otomatik giriş</sub></summary>
<br>

**Cihaz Defteri** her cihazın adını, adresini, kullanıcı adını ve şifresini tutar. Excel ya da CSV'den içe aktarılır. Şifreler Windows DPAPI ile şifrelenir ve dışa aktarılan CSV'ye yazılmaz. Kopyalanan şifre 30 saniye sonra panodan silinir.

**Paneller**, cihazların web arayüzlerini Vela içinde sekmeler halinde açar. Cihaz HTTP kimlik doğrulaması isterse bilgiler defterden doldurulur. Panellerin çerezleri ve oturumları uygulamanın geri kalanından ayrı tutulur.

</details>

<details>
<summary><code>04.2</code> <b>Terminal</b> <sub>· PowerShell · cmd · SSH · Telnet</sub></summary>
<br>

Vela'nın içinde sekmeli bir terminal var (ConPTY + xterm.js). PowerShell 7 kuruluysa onu, değilse Windows PowerShell'i açar. SSH oturumunda cihazın şifresi defterden panoya kopyalanır. Terminal sayfa değiştirince kapanmaz ve `vela` komutu her terminal sekmesinde hazırdır.

</details>

<details>
<summary><code>04.3</code> <b>Komut satırı</b> <sub>· vela … · 13 komut</sub></summary>
<br>

Ayarlar'dan **vela komutu** kurulunca her komut penceresinden Vela'ya ulaşılır. Komutlar çalışan Vela'ya yalnızca bu bilgisayar içinden (`127.0.0.1`), her açılışta değişen bir anahtarla iletilir.

```text
vela durum                          Bağlantı ve IP özetini göster
vela kartlar                        Ağ kartlarını listele
vela profiller                      Kayıtlı profilleri listele
vela profil "Ad" [kart]             Profili uygula
vela ekle <kart> <ip/önek> ...      Karta IP ekle
vela çıkar <kart> <ip> ...          Karttan IP çıkar
vela sabit <kart> <ip/önek>[,...] [gw <ip>] [dns <ip,ip>]
vela dhcp <kart>                    Kartı otomatik (DHCP) yap
vela geri                           Son değişikliği geri al
vela ping <adres> [adet]            Ping at
vela izle <ip> [ip ...]             Ping İzleyici'ye ekle ve başlat
vela defter [aranan]                Cihaz Defterinde ara (şifreler gösterilmez)
vela aç <ip | ad>                   Yönetim panelini Vela içinde aç
```

Örnek: `vela ekle "Ethernet 3" 192.168.35.154/24`

</details>

<div align="right"><sub><a href="#top">↑ BAŞA DÖN</a></sub></div>

<a name="gelistirme"></a>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/sec-gelistirme-dark.svg">
  <img alt="05 — Geliştirme" src=".github/readme/assets/sec-gelistirme-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/specs-dark.svg">
  <img alt="Teknik özellikler: Windows 10 · 11 x64, Electron 45, HTML · CSS · JavaScript arayüz, PowerShell NetTCPIP, ConPTY ve xterm.js 6 terminal, yönetici yetkisi, Windows DPAPI şifreleme, NSIS ve taşınabilir paket, Türkçe ve İngilizce, MIT lisansı" src=".github/readme/assets/specs-light.svg" width="100%">
</picture>

<details>
<summary><code>05.1</code> <b>Proje yapısı</b></summary>
<br>

```
src/
├─ main/                 Electron ana süreci
│  ├─ main.js            pencere, tepsi, IPC, yetki yükseltme, komut satırı sunucusu
│  ├─ preload.js         arayüze açılan güvenli köprü (window.api)
│  ├─ store.js           profiller, ayarlar, geçmiş (%APPDATA%\Vela\vela-data.json)
│  ├─ updater.js         klasörden ya da https adresinden güncelleme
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
.github/readme/          bu sayfanın görselleri
dist/<sürüm>/            npm run dist çıktısı (her sürüm kendi klasöründe)
```

</details>

<details>
<summary><code>05.2</code> <b>Tasarım ilkeleri</b> <sub>· güvenlik · arayüz</sub></summary>
<br>

| İlke | Uygulama |
|:--|:--|
| Betiğe metin gömülmez | Kullanıcı verisi PowerShell'e base64 JSON olarak aktarılır |
| Arayüz yalıtılmış | Pencereler `contextIsolation` ve `sandbox` ile açılır. Arayüz yalnızca `window.api` köprüsünü görür |
| Geri dönüş her zaman var | Her ayar değişikliği test edilir ve geçmişe yazılır |
| Görünüm | macOS tasarım dilinden ilham alır. Açık ve koyu tema, Windows 11 Mica arka planı. Geniş ekranda iki sütun, orta genişlikte ikon şeridi, dar ekranda çekmece menü |
| Dil | Türkçe ve İngilizce |

</details>

<details>
<summary><code>05.3</code> <b>Lisans</b> <sub>· MIT · ad ve logo hariç</sub></summary>
<br>

Kod [MIT Lisansı](LICENSE) ile dağıtılır. "Vela" adı ve logosu bu lisansın kapsamında değildir. Çatallanan sürümlerde farklı bir ad ve logo kullanılmalıdır.

| Bileşen | Kaynak · lisans |
|:--|:--|
| IP ülke verisi | [NRO](https://www.nro.net) · CC BY 4.0 (`assets/geo-LICENSE.txt`) |
| Terminal | [xterm.js](https://xtermjs.org) · MIT (`src/renderer/vendor/LICENSE-xterm.txt`) |

</details>

<div align="right"><sub><a href="#top">↑ BAŞA DÖN</a></sub></div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/assets/footer-dark.svg">
  <img alt="KAANTIUM — Her proje bir element. Ve-14 · Vela" src=".github/readme/assets/footer-light.svg" width="100%">
</picture>
