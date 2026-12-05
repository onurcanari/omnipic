// Platform registry. kind:
//   api        – updated in the background through an official API
//   automation – the extension drives the settings page in the user's own session
//                (recipe in src/content/recipes.js), in a background tab
//   manual     – no safe automation yet: open settings + download the photo
//
// setup: what the setup page shows for platforms that need credentials.
// session: a cookie that exists only while you're signed in to the site, used
//   to find the accounts you're logged in to without opening any tab.
//   value: the cookie must also have this value (GitHub sets logged_in=no).
export const PLATFORMS = [
  { id: 'slack', name: 'Slack', kind: 'api', color: '#4A154B', needs: ['slackToken'],
    setup: {
      link: 'https://api.slack.com/apps',
      steps: [
        'api.slack.com/apps adresinde <b>Create New App → From scratch</b> de.',
        '<b>OAuth &amp; Permissions → User Token Scopes</b> altına <code>users.profile:write</code> ekle.',
        '<b>Install to Workspace</b> de ve <code>xoxp-</code> ile başlayan <b>User OAuth Token</b>’ı kopyala.',
      ],
      fields: [{ key: 'slackToken', label: 'User OAuth Token', type: 'password', placeholder: 'xoxp-…' }],
    } },
  { id: 'microsoft', name: 'Microsoft 365', hint: 'Teams, Outlook', kind: 'api', color: '#0078D4', needs: ['msClientId'],
    setup: {
      link: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
      note: 'Sadece iş veya okul hesaplarında çalışır.',
      steps: [
        'Azure portalında <b>App registrations → New registration</b> de.',
        '<b>Authentication → Add a platform → Web</b>, yönlendirme adresi olarak aşağıdakini gir ve <b>Access tokens (implicit)</b> kutusunu işaretle.',
        '<b>API permissions</b> altına Microsoft Graph <code>User.ReadWrite</code> ekle, <b>Application (client) ID</b>’yi kopyala.',
      ],
      redirect: true,
      fields: [{ key: 'msClientId', label: 'Application (client) ID', placeholder: '00000000-0000-0000-0000-000000000000' }],
    } },
  { id: 'gravatar', name: 'Gravatar', hint: 'WordPress ve birçok site', kind: 'api', color: '#1D4FC4', needs: ['gravatarClientId'],
    setup: {
      link: 'https://gravatar.com/developers',
      steps: [
        'gravatar.com/developers adresinde yeni uygulama oluştur.',
        'Yönlendirme adresi olarak aşağıdakini ekle ve <b>Client ID</b>’yi kopyala.',
      ],
      redirect: true,
      fields: [
        { key: 'gravatarClientId', label: 'Client ID' },
        { key: 'gravatarEmail', label: 'E-posta (isteğe bağlı)', type: 'email', placeholder: 'Fotoğraf bu adrese atanır', optional: true },
      ],
    } },
  { id: 'mastodon', name: 'Mastodon', kind: 'api', color: '#6364FF', needs: ['mastodonInstance', 'mastodonToken'],
    setup: {
      steps: [
        'Sunucunda <b>Tercihler → Geliştirme → Yeni uygulama</b> de.',
        'Sadece <code>write:accounts</code> iznini işaretle, kaydet ve <b>erişim token’ını</b> kopyala.',
      ],
      fields: [
        { key: 'mastodonInstance', label: 'Sunucu', placeholder: 'mastodon.social' },
        { key: 'mastodonToken', label: 'Erişim token’ı', type: 'password' },
      ],
    } },
  { id: 'bluesky', name: 'Bluesky', kind: 'api', color: '#0085FF', needs: ['bskyHandle', 'bskyAppPassword'],
    setup: {
      link: 'https://bsky.app/settings/app-passwords',
      steps: ['bsky.app’te <b>Ayarlar → Gizlilik ve güvenlik → Uygulama şifreleri</b> altından yeni şifre oluştur. Ana şifreni kullanma.'],
      fields: [
        { key: 'bskyHandle', label: 'Kullanıcı adı', placeholder: 'ad.bsky.social' },
        { key: 'bskyAppPassword', label: 'Uygulama şifresi', type: 'password', placeholder: 'xxxx-xxxx-xxxx-xxxx' },
        { key: 'bskyService', label: 'Sunucu (isteğe bağlı)', placeholder: 'https://bsky.social', optional: true },
      ],
    } },

  { id: 'linkedin', name: 'LinkedIn', kind: 'automation', color: '#0A66C2', url: 'https://www.linkedin.com/in/me/',
    session: { url: 'https://www.linkedin.com/', cookie: 'li_at' }, hosts: ['www.linkedin.com'], loginPattern: /\/(login|checkpoint|authwall)/ },
  { id: 'facebook', name: 'Facebook', kind: 'automation', color: '#0866FF', url: 'https://www.facebook.com/me',
    session: { url: 'https://www.facebook.com/', cookie: 'c_user' }, hosts: ['www.facebook.com', 'web.facebook.com', 'm.facebook.com'], loginPattern: /\/login/ },
  { id: 'instagram', name: 'Instagram', kind: 'automation', color: '#E1306C', url: 'https://www.instagram.com/accounts/edit/',
    session: { url: 'https://www.instagram.com/', cookie: 'sessionid' }, hosts: ['www.instagram.com'], loginPattern: /\/accounts\/login/ },
  { id: 'x', name: 'X', hint: 'Twitter', kind: 'automation', color: '#000000', url: 'https://x.com/settings/profile',
    session: { url: 'https://x.com/', cookie: 'auth_token' }, hosts: ['x.com', 'twitter.com'], loginPattern: /\/(i\/flow\/login|login)/ },
  { id: 'github', name: 'GitHub', kind: 'automation', color: '#24292F', url: 'https://github.com/settings/profile',
    session: { url: 'https://github.com/', cookie: 'logged_in', value: 'yes' }, hosts: ['github.com'], loginPattern: /\/(login|session)/ },
  { id: 'reddit', name: 'Reddit', kind: 'automation', color: '#FF4500', url: 'https://www.reddit.com/settings/profile',
    session: { url: 'https://www.reddit.com/', cookie: 'reddit_session' }, hosts: ['www.reddit.com', 'new.reddit.com'], loginPattern: /\/login/ },
  { id: 'pinterest', name: 'Pinterest', kind: 'automation', color: '#E60023', url: 'https://www.pinterest.com/settings/edit-profile',
    session: { url: 'https://www.pinterest.com/', cookie: '_auth', value: '1' }, hosts: ['www.pinterest.com', 'tr.pinterest.com'], loginPattern: /\/login/ },
  { id: 'tiktok', name: 'TikTok', kind: 'automation', color: '#111111', url: 'https://www.tiktok.com/profile',
    session: { url: 'https://www.tiktok.com/', cookie: 'sessionid' }, hosts: ['www.tiktok.com'], loginPattern: /\/login/ },
  { id: 'discord', name: 'Discord', kind: 'automation', color: '#5865F2', url: 'https://discord.com/channels/@me',
    hosts: ['discord.com'], loginPattern: /\/login/ },
  { id: 'whatsapp', name: 'WhatsApp', hint: 'Web', kind: 'automation', color: '#25D366', url: 'https://web.whatsapp.com/',
    hosts: ['web.whatsapp.com'] },

  { id: 'google', name: 'Google', hint: 'YouTube, Gmail', kind: 'automation', color: '#4285F4', url: 'https://myaccount.google.com/personal-info',
    session: { url: 'https://www.google.com/', cookie: 'SID' }, hosts: ['myaccount.google.com'], loginPattern: /\/(ServiceLogin|signin)/ },
  { id: 'telegram', name: 'Telegram', kind: 'manual', color: '#26A5E4', url: 'https://web.telegram.org/k/' },
];

export const KIND_LABEL = {
  api: 'Otomatik',
  automation: 'Sekmede otomatik',
  manual: 'Elle',
};

export const KIND_HELP = {
  api: 'Resmi API ile arka planda güncellenir. Bir kerelik kurulum gerekir.',
  automation: 'Sitede oturumun açıkken ayar sayfası açılır, fotoğraf otomatik yüklenir.',
  manual: 'Ayar sayfası açılır ve fotoğraf indirilir, yüklemeyi sen yaparsın.',
};

export function getPlatform(id) {
  return PLATFORMS.find((p) => p.id === id);
}

export function missingSetup(platform, settings) {
  return (platform.needs || []).filter((key) => !settings[key]);
}

export function isEnabled(platform, settings) {
  return settings.enabled?.[platform.id] === true;
}
