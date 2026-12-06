# Chrome Web Store listing

## Name
Omnipic

## Summary (≤132)
Profil fotoğrafını tek yerden Slack, Microsoft 365, Gravatar, Bluesky, LinkedIn, Facebook, Instagram, X, GitHub ve daha fazlasında güncelle.

## Category
Productivity (Verimlilik)

## Language
Türkçe

## Description
Profil fotoğrafını bir kere seç, kırp ve kullandığın her yerde tek tıkla güncelle.

Desteklenen platformlar
• Resmi API ile arka planda: Slack, Microsoft 365 (Teams, Outlook), Gravatar, Mastodon, Bluesky
• Kendi oturumunda, sekmede otomatik: LinkedIn, Facebook, Instagram, X, GitHub, Reddit, Pinterest, TikTok, Discord, WhatsApp Web, Google (YouTube, Gmail)
• Elle: Telegram (ayar sayfası açılır, fotoğraf indirilir)

Nasıl çalışır
1. Fotoğrafını seç ve dairesel önizlemede kırp.
2. Popup, tarayıcında oturumun açık olduğu hesapları kendiliğinden bulur.
3. "Her yerde güncelle"ye bas: API'li platformlar arka planda güncellenir; diğerlerinin ayar sayfaları kendi oturumunda açılır, fotoğraf otomatik yüklenir ve sekme kapanır.
4. Her platformun yanında, o sitede şu an görünen profil fotoğrafını görürsün.

Gizlilik
• Sunucu yok, hesap yok. Fotoğrafın ve bağlantı bilgilerin yalnızca bu tarayıcıda saklanır.
• Fotoğraf yalnızca seçtiğin platformlara yüklenir.
• Eklenti, sen düğmeye basmadan hiçbir siteye dokunmaz.

Not: Sitelerde otomatik yükleme, o sitelerin sayfa yapısına bağlıdır; bir site tasarımını değiştirirse ilgili platform güncellenene kadar çalışmayabilir. Bazı siteler kaydederken robot doğrulaması isteyebilir, bu durumda eklenti senin işaretlemeni bekler. Otomasyon, bazı platformların kullanım şartlarıyla çelişebilir; kullanım sorumluluğu sana aittir.

Kaynak kodu: https://github.com/onurcanari/omnipic

## Privacy policy URL
https://github.com/onurcanari/omnipic/blob/ui-redesign/docs/PRIVACY.md

## Single purpose
Kullanıcının seçtiği tek bir profil fotoğrafını, seçtiği platformlardaki profillerine yüklemek.

## Permission justifications
- storage / unlimitedStorage: Seçilen profil fotoğrafını (yüksek çözünürlüklü görsel), platform seçimlerini, bağlantı bilgilerini ve güncelleme durumlarını yerelde saklamak için.
- cookies: Hangi sitelerde oturumun açık olduğunu anlamak için yalnızca o sitelerin giriş çerezinin var olup olmadığını kontrol eder; çerez değerleri saklanmaz veya gönderilmez.
- identity: Microsoft 365 ve Gravatar'a resmi OAuth ile bağlanmak için (chrome.identity.launchWebAuthFlow).
- scripting: API'si olmayan platformlarda, kullanıcı güncellemeyi başlattığında o sitenin ayar sayfasına fotoğrafı yükleyen betiği eklemek için.
- tabs: Güncelleme için platformun ayar sayfasını açmak, sırayla öne almak ve bitince kapatmak için.
- downloads: Otomatik desteklenmeyen platformlarda (Telegram) fotoğrafı kullanıcının elle yükleyebilmesi için indirmek.
- alarms: Paketlenmemiş geliştirme kurulumunda dosya değişince yeniden yükleme (mağaza kurulumunda çalışmaz).
- Host permissions: Fotoğrafı yalnızca listelenen platformların resmi API'lerine (slack.com, graph.microsoft.com, api.gravatar.com, bsky.social, Mastodon) ve kullanıcının kendi oturumundaki ayar sayfalarına yüklemek; google.com yalnızca oturum çerezi kontrolü için.
- Remote code: Hayır. Tüm kod pakette.

## Data usage disclosures (for the developer to certify)
- Collected by the developer: none.
- Handled locally: personally identifiable info? No. Authentication info: tokens the user enters, stored locally only. Website content: the extension reads page structure on the platforms' settings pages to upload the photo.
- Not sold, not used for unrelated purposes, not used for creditworthiness.

## Assets
- Icon: icons/icon128.png
- Screenshots (1280×800): docs/store/store-1.png … store-4.png
- Small promo tile (440×280): docs/store/promo-small.png
