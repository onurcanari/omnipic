// Platform registry. kind:
//   api        – updated in the background through an official API
//   automation – the extension drives the settings page in the user's own session
//   manual     – no safe automation yet: open settings + download the photo
export const PLATFORMS = [
  { id: 'slack', name: 'Slack', kind: 'api', needs: ['slackToken'] },
  { id: 'microsoft', name: 'Microsoft 365 (Teams, Outlook)', kind: 'api', needs: ['msClientId'] },
  { id: 'gravatar', name: 'Gravatar', kind: 'api', needs: ['gravatarClientId'] },
  { id: 'linkedin', name: 'LinkedIn', kind: 'automation', needs: [] },
  { id: 'github', name: 'GitHub', kind: 'manual', url: 'https://github.com/settings/profile' },
  { id: 'google', name: 'Google', kind: 'manual', url: 'https://myaccount.google.com/personal-info' },
  { id: 'x', name: 'X (Twitter)', kind: 'manual', url: 'https://x.com/settings/profile' },
  { id: 'facebook', name: 'Facebook', kind: 'manual', url: 'https://www.facebook.com/me' },
  { id: 'instagram', name: 'Instagram', kind: 'manual', url: 'https://www.instagram.com/accounts/edit/' },
];

export function getPlatform(id) {
  return PLATFORMS.find((p) => p.id === id);
}

export function missingSetup(platform, settings) {
  return (platform.needs || []).filter((key) => !settings[key]);
}
