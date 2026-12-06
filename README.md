# Omnipic

Profil fotoğrafını tek yerden bütün platformlarda güncelleyen Chrome/Edge eklentisi (Manifest V3).

Fotoğrafı bir kere seçersin. Eklenti onu kare olarak kırpar (en fazla 1024×1024 JPEG) ve:

| Platform | Yöntem | Kurulum |
|---|---|---|
| Slack | Resmi API (`users.setPhoto`) | Kendi Slack uygulamanın user token'ı |
| Microsoft 365 (Teams, Outlook) | Microsoft Graph (`PUT /me/photo/$value`) | Entra ID uygulama kaydı (client ID) |
| Gravatar | Gravatar REST API v3 (`POST /v3/me/avatars`) | Gravatar geliştirici uygulaması (client ID) |
| Mastodon | Resmi API (`PATCH /api/v1/accounts/update_credentials`) | Sunucu adresi + `write:accounts` token'ı |
| Bluesky | AT Protocol (`uploadBlob` + profil kaydı) | Kullanıcı adı + uygulama şifresi |
| LinkedIn, Facebook, Instagram, X, GitHub, Reddit, Pinterest, TikTok, Discord, WhatsApp Web, Google (YouTube, Gmail) | Açık oturumunda arayüz otomasyonu, **sekmede otomatik** | Gerekmez |
| Telegram | Ayar sayfasını açar ve fotoğrafı indirir | Gerekmez |

Şifre saklanmaz, sunucu yoktur. Token'lar ve fotoğraf sadece tarayıcının `chrome.storage.local` alanında durur.

## Kurulum: bir kere kur, düzeltmeler kendiliğinden gelsin

Zip indirmene gerek yok. Klasörü bir kere klonlarsın, sonra her düzeltme kendiliğinden gelir ve eklenti kendini yeniler.

1. Klonla (Git gerekir; Windows'ta PowerShell'e yapıştır):
   ```
   git clone -b ui-redesign https://github.com/onurcanari/omnipic.git $HOME\omnipic
   ```
   PR birleştikten sonra `main` dalına geçmek için: `git -C $HOME\omnipic checkout main`.
2. Chrome'da `chrome://extensions` sayfasını aç, **Geliştirici modu**nu aç, **Paketlenmemiş öğe yükle** deyip `omnipic` klasörünü seç. Bunu sadece bir kere yaparsın.
3. `omnipic\scripts\otomatik-guncelle.bat` dosyasına çift tıkla (macOS/Linux: `scripts/otomatik-guncelle.sh`). Pencere açık kaldıkça her 20 saniyede bir GitHub'daki yeni düzeltmeleri çeker.
4. Eklenti, paketlenmemiş yüklendiğinde kendi dosyalarını birkaç saniyede bir kontrol eder. Dosyalar değişince kendini yeniden yükler. Senin bir şey yapmana gerek kalmaz, açık popup veya ayar sayfası varsa sadece kapanıp yeniden açılır.

Notlar:
- Otomatik yenileme sadece "Paketlenmemiş öğe yükle" ile kurulduğunda çalışır. Chrome Web Store sürümünde kapalıdır.
- Bir "Her yerde güncelle" işlemi sürerken yenileme yapılmaz, işlem bitince yapılır.
- Pencereyi açık tutmak istemezsen tek seferlik güncelleme için klasörde `git pull` yeterli.

> Eklenti kimliği klasör yoluna göre değişir. Kimliği sabitlemek için `manifest.json` içine bir `key` ekleyebilirsin; Chrome Web Store'a yükleyince de kimlik sabit olur.

### Slack
1. https://api.slack.com/apps adresinde **Create New App > From scratch**.
2. **OAuth & Permissions > User Token Scopes** altına `users.profile:write` ekle.
3. **Install to Workspace** de, `xoxp-` ile başlayan **User OAuth Token**'ı ayarlara yapıştır.

### Microsoft 365
1. https://portal.azure.com > **App registrations > New registration**. Hesap türü olarak “any organizational directory” seç.
2. **Authentication > Add a platform > Web**, redirect URI olarak eklentinin yönlendirme adresini gir ve **Access tokens (used for implicit flows)** kutusunu işaretle.
3. **API permissions** altına Microsoft Graph `User.ReadWrite` (delegated) ekle.
4. **Application (client) ID**'yi ayarlara yapıştır.

Not: Graph'ta fotoğraf güncelleme iş/okul hesaplarında çalışır, kişisel Microsoft hesaplarında çalışmaz. Bazı şirketler kullanıcıların fotoğraf değiştirmesini politika ile kapatır.

### Gravatar
1. https://gravatar.com/developers adresinde yeni uygulama oluştur, redirect URL olarak eklentinin yönlendirme adresini ekle.
2. Client ID'yi ayarlara yapıştır. İstersen fotoğrafın atanacağı e-posta adresini de gir.

### Mastodon
Sunucunda **Tercihler > Geliştirme > Yeni uygulama**, sadece `write:accounts` iznini seç, erişim token'ını ve sunucu adresini ayarlara yapıştır. Kaydederken tarayıcı o sunucuya erişim izni ister.

### Bluesky
bsky.app'te **Ayarlar > Gizlilik ve güvenlik > Uygulama şifreleri** ile yeni bir şifre oluştur. Kullanıcı adınla birlikte ayarlara gir. Ana şifreni kullanma. Profilindeki isim, açıklama ve kapak fotoğrafı korunur, sadece avatar değişir.

### Otomasyonlu platformlar (LinkedIn, Facebook, Instagram, X, GitHub, Reddit, Pinterest, TikTok, Discord, WhatsApp Web)
Kurulum yok, sadece o sitede oturumun açık olmalı. Popup'ta **Senkronla** deyince ilgili ayar sayfası yeni sekmede açılır, sağ üstte bir panel çıkar. **Yükle**'ye bastığında eklenti fotoğraf penceresini açar, dosyayı seçer ve kaydeder. İşletim sisteminin dosya seçme penceresi açılmaz, eklenti dosyayı doğrudan verir. Bir adım bulunamazsa panel bunu söyler, işlemi elle bitirebilirsin.

## Kullanım
1. İlk kurulumda açılan sayfada kullandığın platformları seç. Kurulum isteyenlerin adımları aynı sayfada açılır, yazdıkça kaydedilir.
2. Araç çubuğundaki Omnipic simgesine tıkla, fotoğrafını seç ya da sürükleyip bırak.
3. Kırpma ekranında fotoğrafı sürükleyerek ortala, kaydırıcıyla yakınlaştır, **Kaydet** de. Fotoğraf çok küçükse uyarı çıkar.
4. **Her yerde güncelle**’ye bas. API’li platformlar arka planda aynı anda güncellenir. Otomasyonlu olanların sekmeleri hepsi birden arka planda yüklenir, sonra sırayla öne alınıp güncellenir (siteler gizli sekmede yarıda takılıyor). Fotoğraf yüklenince sekme kendiliğinden kapanır ve sıradaki başlar. Discord gibi bir site robot doğrulaması isterse panel sekmeyi öne getirip senin işaretlemeni bekler. Durdurmak için popup’taki **Durdur**’a bas.
   Popup her açıldığında tarayıcıda oturumun açık olduğu siteler (giriş çerezine bakarak, sekme açmadan) bulunur ve listeye eklenir; kendin kapattığın platformlar kapalı kalır. Otomasyonlu platformların listesindeki **Hesaplarımı bul**, aynı kontrolü yapıp her sitede şu an görünen profil fotoğrafını da arka planda okuyup listede gösterir (fotoğraf yüklemez).
5. Her platformun durumu listede görünür: Güncel, Eski fotoğraf, Sekmede yükleniyor, Güncellenemedi (nedeniyle birlikte).

| Fotoğraf seç | Kırp | Güncelleniyor | Hepsi güncel | Koyu tema |
|---|---|---|---|---|
| ![](docs/screenshots/popup-empty.png) | ![](docs/screenshots/popup-crop.png) | ![](docs/screenshots/popup-running.png) | ![](docs/screenshots/popup-done.png) | ![](docs/screenshots/popup-dark.png) |

Kurulum sayfası ve sitede çıkan durum paneli:

![](docs/screenshots/setup.png)
![](docs/screenshots/panel.png)

## Riskler ve sınırlar
- **Kırılganlık:** Otomasyon sitelerin HTML yapısına bağlıdır ve site arayüzü değişince bozulur. Bütün site adımları tek dosyada, `src/content/recipes.js` içinde durur. Tarifler sahte sayfalarla test edildi, gerçek sitelerde ilk kullanımda ayar gerekebilir.
- **Kullanım şartları:** LinkedIn, Facebook, Instagram, X, TikTok ve diğerlerinin kullanım şartları otomasyonu kısıtlar. Bu yüzden eklenti yalnızca sen **Her yerde güncelle**’ye bastığında sekmeleri açar ve arka planda kendiliğinden hiçbir siteye dokunmaz. Mağaza incelemesinde bu kısım sorun çıkarabilir.
- **Telegram:** Resmi kullanıcı API'si (MTProto) tarayıcıdan kullanmak için ağır, şimdilik "ayar sayfasını aç" modunda. Google'ın fotoğraf penceresi aynı alan adındaki bir iframe; motor { frame } adımıyla oraya geçiyor.
- **Token'lar:** Slack, Mastodon token'ları, Bluesky uygulama şifresi ve OAuth token'ları tarayıcıda şifrelenmeden saklanır (Chrome eklentilerinde standart durum). Microsoft ve Gravatar token'ları kısa ömürlüdür, süre dolunca yeniden giriş istenir.
- **Chrome Web Store:** Yayınlarken `tabs`, `scripting`, `downloads` ve LinkedIn host izninin gerekçesini mağaza formunda açıklaman gerekir. Gizlilik politikası sayfası da istenir.

## Geliştirme
```
npm test          # sağlayıcı birim testleri (Node 20+)
npm run test:e2e  # gerçek Chromium'da eklentiyi yükler; kurulum, kırpma, "Her yerde güncelle" sırası ve iptal akışını LinkedIn, Facebook, X, GitHub sahte sayfalarında test eder, docs/screenshots'ı yeniler (Playwright gerekir)
npm run test:reload # paketlenmemiş modda dosya değişince eklentinin kendini yenilediğini test eder
npm run zip       # mağazaya yüklenecek zip
```

### Klasör yapısı
```
manifest.json
src/background.js        servis çalışanı: senkron, durumlar, mesajlar
src/lib/                 platform listesi, OAuth, depolama
src/providers/           API sağlayıcıları + automation.js (sekme açıp betikleri enjekte eder)
src/content/recipes.js   site başına otomasyon adımları
src/content/automation.js durum paneli + tarif motoru
src/content/page-hook.js sitenin dosya seçiciyi açmasını engeller (MAIN world)
popup/  options/         arayüz (ortak tasarım değişkenleri: src/lib/theme.css, yardımcılar: src/lib/ui.js)
test/                    birim ve uçtan uca testler
```

### Yeni platform eklemek
- **Otomasyon:** `src/lib/platforms.js` içine `kind: 'automation'` kaydı (url, hosts), `src/content/recipes.js` içine adımları ekle, alan adını `manifest.json` > `host_permissions`'a yaz.
- **API:** `src/providers/<id>.js` yaz, `src/background.js` içindeki `API_PROVIDERS`'a ve `platforms.js`'e ekle.

Sıradaki adaylar: Zoom (`PUT /users/me/picture`), Threads, Snapchat, Twitch, Spotify, Steam, Telegram.
