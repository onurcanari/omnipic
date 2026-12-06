# Omnipic

A Chrome/Edge extension (Manifest V3) that updates your profile photo on every platform from one place.

Pick your photo once. The extension crops it to a square (up to 1024×1024 JPEG) and:

| Platform | Method | Setup |
|---|---|---|
| Slack | Official API (`users.setPhoto`) | A user token from your own Slack app |
| Microsoft 365 (Teams, Outlook) | Microsoft Graph (`PUT /me/photo/$value`) | An Entra ID app registration (client ID) |
| Gravatar | Gravatar REST API v3 (`POST /v3/me/avatars`) | A Gravatar developer app (client ID) |
| Mastodon | Official API (`PATCH /api/v1/accounts/update_credentials`) | Server address + `write:accounts` token |
| Bluesky | AT Protocol (`uploadBlob` + profile record) | Handle + app password |
| LinkedIn, Facebook, Instagram, X, GitHub, Reddit, Pinterest, TikTok, Discord, WhatsApp Web, Google (YouTube, Gmail) | UI automation in your own signed-in session, **automatic in a tab** | None |
| Telegram | Opens the settings page and downloads the photo | None |

Available in 11 languages: English, Español, 简体中文, हिन्दी, العربية (right-to-left), Português (Brasil), Русский, 日本語, Deutsch, Français and Türkçe. It follows the browser's language by default; switch it any time from the language menu in the popup header or on the setup page.

No passwords are stored and there is no server. Tokens and the photo live only in the browser's `chrome.storage.local`.

## Install: set it up once, fixes arrive on their own

No zip needed. Clone the folder once; after that every fix arrives by itself and the extension reloads itself.

1. Clone (needs Git; on Windows paste into PowerShell):
   ```
   git clone https://github.com/onurcanari/omnipic.git $HOME\omnipic
   ```
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `omnipic` folder. You only do this once.
3. Double-click `omnipic\scripts\otomatik-guncelle.bat` (macOS/Linux: `scripts/otomatik-guncelle.sh`). While the window stays open it pulls new fixes from GitHub every 20 seconds.
4. When loaded unpacked, the extension checks its own files every few seconds and reloads itself when they change. You don't need to do anything; an open popup or setup page just closes and reopens.

Notes:
- Auto-reload only works for "Load unpacked" installs. It is off in the Chrome Web Store version.
- No reload happens while an "Update everywhere" run is in progress; it waits until the run ends.
- If you don't want to keep the window open, `git pull` in the folder does a one-off update.

> The extension ID depends on the folder path. Add a `key` to `manifest.json` to pin it; the Chrome Web Store version has a fixed ID too.

### Slack
1. At https://api.slack.com/apps choose **Create New App > From scratch**.
2. Under **OAuth & Permissions > User Token Scopes** add `users.profile:write`.
3. Click **Install to Workspace** and paste the **User OAuth Token** (starts with `xoxp-`) into the setup page.

### Microsoft 365
1. https://portal.azure.com > **App registrations > New registration**. Pick "any organizational directory" as the account type.
2. **Authentication > Add a platform > Web**: enter the extension's redirect URL as the redirect URI and tick **Access tokens (used for implicit flows)**.
3. Under **API permissions** add Microsoft Graph `User.ReadWrite` (delegated).
4. Paste the **Application (client) ID** into the setup page.

Note: Graph photo updates work for work/school accounts only, not personal Microsoft accounts. Some organizations block users from changing their photo by policy.

### Gravatar
1. Create a new application at https://gravatar.com/developers and add the extension's redirect URL.
2. Paste the Client ID into the setup page. Optionally enter the email address the photo should be assigned to.

### Mastodon
On your server go to **Preferences > Development > New application**, tick only `write:accounts`, then paste the access token and the server address into the setup page. The browser asks for permission to reach that server when you save.

### Bluesky
On bsky.app create a new password under **Settings > Privacy and security > App passwords** and enter it with your handle. Don't use your main password. Your display name, bio and banner are kept; only the avatar changes.

### Automated platforms (LinkedIn, Facebook, Instagram, X, GitHub, Reddit, Pinterest, TikTok, Discord, WhatsApp Web, Google)
No setup; you just need to be signed in to the site. The settings page opens in a tab, a small panel appears in the top right, and the extension opens the photo dialog, hands it the file and saves. The operating system's file picker never opens. If a step can't be found the panel says so and you can finish by hand.

Recipes match page structure only (data-testid, roles, input types, element order), never visible text, so they work whatever language the site is shown in.

## Usage
1. On first run, pick the platforms you use on the setup page. Those that need setup show their steps on the same page, saved as you type.
2. Click the Omnipic icon in the toolbar and choose or drag in your photo.
3. In the crop view drag to center, zoom with the slider and press **Save**. You get a warning if the photo is too small.
4. Press **Update everywhere**. API platforms update in parallel in the background. Automated platforms' tabs all load at once, then are brought to the front and updated one by one (sites stall in hidden tabs). Each tab closes when its upload finishes and the next one starts. If a site like Discord asks for a robot check, the panel brings the tab forward and waits for you to tick it. Press **Stop** in the popup to stop.
   Every time the popup opens, the sites you're signed in to are found (by checking for their sign-in cookie, without opening tabs) and added to the list; platforms you turned off stay off. **Find my accounts** in the automated list does the same check and also reads the photo each site shows now, in the background (it uploads nothing).
5. Each platform's status shows in the list: Up to date, Old photo, Uploading in tab, Update failed (with the reason).

## Risks and limits
- **Fragility:** Automation depends on each site's markup and breaks when a site changes. All site steps live in one file, `src/content/recipes.js`.
- **Terms of service:** The terms of LinkedIn, Facebook, Instagram, X, TikTok and others restrict automation. That's why the extension only opens tabs when you press **Update everywhere** and never touches a site on its own. This part may cause trouble in store review.
- **Telegram:** The official user API (MTProto) is heavy to use from a browser, so it's "open settings page" for now.
- **Tokens:** Slack and Mastodon tokens, the Bluesky app password and OAuth tokens are stored unencrypted in the browser (standard for Chrome extensions). Microsoft and Gravatar tokens are short-lived and ask you to sign in again when they expire.

## Development
```
npm test            # unit tests (Node 20+)
npm run test:e2e    # loads the extension in real Chromium against mock pages (needs Playwright)
npm run test:reload # checks that the unpacked extension reloads itself when files change
npm run zip         # builds omnipic.zip for the Chrome Web Store
npm run logo        # regenerates the procedural logo and icons (node scripts/logo.mjs [seed])
```

### Layout
```
manifest.json
src/background.js         service worker: sync, statuses, messages
src/lib/                  platform list, OAuth, storage, shared UI helpers, i18n
src/providers/            API providers + automation.js (opens tabs, injects scripts)
src/content/recipes.js    per-site automation steps
src/content/automation.js status panel + recipe engine
src/content/page-hook.js  stops the site from opening the file picker (MAIN world)
popup/  options/          UI (design tokens: src/lib/theme.css)
_locales/<lang>/          translations (Chrome's messages.json format, {name} placeholders; English is the fallback)
docs/                     logo, privacy policy, store listing and images
test/                     unit and end-to-end tests
```

### Adding a platform
- **Automation:** add a `kind: 'automation'` entry to `src/lib/platforms.js` (url, hosts), its steps to `src/content/recipes.js`, and the domain to `host_permissions` in `manifest.json`.
- **API:** write `src/providers/<id>.js` and register it in `API_PROVIDERS` in `src/background.js` and in `platforms.js`.

Next candidates: Zoom (`PUT /users/me/picture`), Threads, Snapchat, Twitch, Spotify, Steam, Telegram.
