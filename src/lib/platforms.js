// Platform registry. kind:
//   api        – updated in the background through an official API
//   automation – the extension drives the settings page in the user's own session
//                (recipe in src/content/recipes.js), after a one-click confirmation
//   manual     – no safe automation yet: open settings + download the photo
export const PLATFORMS = [
  { id: 'slack', name: 'Slack', kind: 'api', needs: ['slackToken'] },
  { id: 'microsoft', name: 'Microsoft 365 (Teams, Outlook)', kind: 'api', needs: ['msClientId'] },
  { id: 'gravatar', name: 'Gravatar', kind: 'api', needs: ['gravatarClientId'] },
  { id: 'mastodon', name: 'Mastodon', kind: 'api', needs: ['mastodonInstance', 'mastodonToken'] },
  { id: 'bluesky', name: 'Bluesky', kind: 'api', needs: ['bskyHandle', 'bskyAppPassword'] },

  { id: 'linkedin', name: 'LinkedIn', kind: 'automation', url: 'https://www.linkedin.com/in/me/',
    hosts: ['www.linkedin.com'], loginPattern: /\/(login|checkpoint|authwall)/ },
  { id: 'facebook', name: 'Facebook', kind: 'automation', url: 'https://www.facebook.com/me',
    hosts: ['www.facebook.com', 'web.facebook.com', 'm.facebook.com'], loginPattern: /\/login/ },
  { id: 'instagram', name: 'Instagram', kind: 'automation', url: 'https://www.instagram.com/accounts/edit/',
    hosts: ['www.instagram.com'], loginPattern: /\/accounts\/login/ },
  { id: 'x', name: 'X (Twitter)', kind: 'automation', url: 'https://x.com/settings/profile',
    hosts: ['x.com', 'twitter.com'], loginPattern: /\/(i\/flow\/login|login)/ },
  { id: 'github', name: 'GitHub', kind: 'automation', url: 'https://github.com/settings/profile',
    hosts: ['github.com'], loginPattern: /\/(login|session)/ },
  { id: 'reddit', name: 'Reddit', kind: 'automation', url: 'https://www.reddit.com/settings/profile',
    hosts: ['www.reddit.com', 'new.reddit.com'], loginPattern: /\/login/ },
  { id: 'pinterest', name: 'Pinterest', kind: 'automation', url: 'https://www.pinterest.com/settings/edit-profile',
    hosts: ['www.pinterest.com', 'tr.pinterest.com'], loginPattern: /\/login/ },
  { id: 'tiktok', name: 'TikTok', kind: 'automation', url: 'https://www.tiktok.com/profile',
    hosts: ['www.tiktok.com'], loginPattern: /\/login/ },
  { id: 'discord', name: 'Discord', kind: 'automation', url: 'https://discord.com/channels/@me',
    hosts: ['discord.com'], loginPattern: /\/login/ },
  { id: 'whatsapp', name: 'WhatsApp Web', kind: 'automation', url: 'https://web.whatsapp.com/',
    hosts: ['web.whatsapp.com'] },

  { id: 'google', name: 'Google (YouTube, Gmail)', kind: 'manual', url: 'https://myaccount.google.com/personal-info' },
  { id: 'telegram', name: 'Telegram', kind: 'manual', url: 'https://web.telegram.org/k/' },
];

export function getPlatform(id) {
  return PLATFORMS.find((p) => p.id === id);
}

export function missingSetup(platform, settings) {
  return (platform.needs || []).filter((key) => !settings[key]);
}
