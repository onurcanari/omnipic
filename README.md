# Image Sync

Profil fotoğrafını tek yerden bütün platformlarda güncelleyen Chrome/Edge eklentisi (Manifest V3).

Fotoğrafı bir kere seçersin. Eklenti onu kare olarak kırpar (en fazla 1024×1024 JPEG) ve:

| Platform | Yöntem | Kurulum |
|---|---|---|
| Slack | Resmi API (`users.setPhoto`) | Kendi Slack uygulamanın user token'ı |
| Microsoft 365 (Teams, Outlook) | Microsoft Graph (`PUT /me/photo/$value`) | Entra ID uygulama kaydı (client ID) |
| Gravatar | Gravatar REST API v3 (`POST /v3/me/avatars`) | Gravatar geliştirici uygulaması (client ID) |
| LinkedIn | Açık oturumunda arayüz otomasyonu, **tek tık onaylı** | Gerekmez |
| GitHub, Google, X, Facebook, Instagram | Ayar sayfasını açar ve fotoğrafı indirir | Gerekmez |

Şifre saklanmaz, sunucu yoktur. Token'lar ve fotoğraf sadece tarayıcının `chrome.storage.local` alanında durur.

## Kurulum (geliştirici modu)

1. Bu klasörü indir.
2. Chrome'da `chrome://extensions` (Edge'de `edge://extensions`) adresini aç.
3. Sağ üstten **Geliştirici modu**nu aç.
4. **Paketlenmemiş öğe yükle** ile bu klasörü seç (içinde `manifest.json` olan klasör).
5. Ayarlar sayfası kendiliğinden açılır. En üstte yazan **yönlendirme adresini** (`https://<eklenti-id>.chromiumapp.org/`) kopyala, aşağıdaki OAuth uygulamalarında kullanacaksın.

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

### LinkedIn
Kurulum yok. LinkedIn'de oturumun açık olmalı. Popup'ta **Senkronla** deyince profilin yeni sekmede açılır, sağ üstte bir panel çıkar. **Yükle**'ye bastığında eklenti fotoğraf penceresini açar, dosyayı seçer ve kaydeder. Bir adım bulunamazsa panel bunu söyler, işlemi elle bitirebilirsin.

## Kullanım
1. Araç çubuğundaki Image Sync simgesine tıkla, **Fotoğraf seç**.
2. **API'leri senkronla** Slack, Microsoft ve Gravatar'ı aynı anda günceller.
3. LinkedIn için satırındaki **Senkronla**, diğerleri için **Aç** düğmesini kullan.

## Riskler ve sınırlar
- **Kırılganlık:** LinkedIn otomasyonu sayfanın HTML yapısına bağlıdır. LinkedIn arayüzü değişince bozulur. Seçiciler `src/content/linkedin.js` dosyasının başındaki `SEL` nesnesinde toplu durur.
- **Kullanım şartları:** LinkedIn, Facebook ve Instagram'ın kullanım şartları otomasyonu kısıtlar. Bu yüzden eklenti her yüklemeden önce kullanıcıdan tek tık onay alır ve arka planda kendiliğinden işlem yapmaz. Facebook ve Instagram'da şimdilik otomasyon yok, sadece ayar sayfası açılıyor.
- **Token'lar:** Slack token'ı ve OAuth token'ları tarayıcıda şifrelenmeden saklanır (Chrome eklentilerinde standart durum). Microsoft ve Gravatar token'ları kısa ömürlüdür, süre dolunca yeniden giriş istenir.
- **Chrome Web Store:** Yayınlarken `tabs`, `scripting`, `downloads` ve LinkedIn host izninin gerekçesini mağaza formunda açıklaman gerekir. Gizlilik politikası sayfası da istenir.

## Geliştirme
```
npm test          # sağlayıcı birim testleri (Node 20+)
npm run test:e2e  # gerçek Chromium'da eklentiyi yükler, popup ve LinkedIn akışını sahte sayfada test eder (Playwright gerekir)
npm run zip       # mağazaya yüklenecek zip
```

### Klasör yapısı
```
manifest.json
src/background.js        servis çalışanı: senkron, durumlar, mesajlar
src/lib/                 platform listesi, OAuth, depolama
src/providers/           slack, microsoft, gravatar, linkedin
src/content/linkedin.js  LinkedIn sayfasına enjekte edilen onay paneli + otomasyon
popup/  options/         arayüz
test/                    birim ve uçtan uca testler
```

### Yeni platform eklemek
1. `src/lib/platforms.js` içine kayıt ekle (`api`, `automation` veya `manual`).
2. API veya otomasyon için `src/providers/<id>.js` yaz ve `src/background.js` içindeki `PROVIDERS`'a ekle.
3. Gerekirse `manifest.json` içindeki `host_permissions`'a alan adını ekle.

Sıradaki adaylar: Zoom (`PUT /users/me/picture`), Mastodon (`PATCH /api/v1/accounts/update_credentials`), Bluesky (`uploadBlob` + `putRecord`), Telegram, X (ücretli API katmanı gerekebilir).
