# Chrome Web Store listing

## Name
Omnipic

## Summary (≤132, same as manifest description)
Choose one profile photo, crop it, and update it across your accounts with a single click. No server, no tracking.

## Category
Productivity

## Language
English (default). The manifest name and summary are localized through _locales, so the store shows them in each supported language.

## Description
<!-- Store policy: no lists of brand names (rejected 0.4.0 for "excessive keywords"). -->
Pick your profile photo once, crop it, and update it everywhere you use it with one click.

How it updates your accounts
• Services with an official API are updated in the background after a one-time setup.
• Other sites are updated in a tab, in your own signed-in session: the extension opens the profile settings page, uploads the photo and closes the tab.
• Where neither is possible, it opens the settings page and downloads the photo so you can upload it yourself.
The setup page lists every supported service.

How it works
1. Choose your photo and crop it in the round preview.
2. The popup finds the accounts you're signed in to in this browser.
3. Press "Update everywhere": API platforms update in the background; the others open their settings page in your own session, the photo is uploaded automatically and the tab closes.
4. Next to each platform you see the photo that site shows right now.

Works whatever language the sites are shown in: the automation matches page structure, never visible text. The extension itself is available in English, Spanish, Chinese, Hindi, Arabic, Portuguese, Russian, Japanese, German, French and Turkish.

Privacy
• No server, no account. Your photo and connection details stay in this browser only.
• Your photo is uploaded only to the platforms you choose.
• The extension touches no site until you press a button.

Note: Automatic uploads depend on each site's page structure; if a site changes its design, that platform may not work until it is updated. Some sites may ask for a robot check when saving; the extension then waits for you to tick it. Automation may conflict with some platforms' terms of service; use it at your own discretion.

Source code: https://github.com/onurcanari/omnipic

## Privacy policy URL
https://github.com/onurcanari/omnipic/blob/main/docs/PRIVACY.md

## Single purpose
Upload one profile photo chosen by the user to the user's profiles on the platforms they select.

## Permission justifications
- storage / unlimitedStorage: Stores the chosen profile photo (a high-resolution image), platform choices, connection details and update statuses locally.
- cookies: Only checks whether each supported site's sign-in cookie exists, to show which sites the user is signed in to. Cookie values are never stored or sent.
- identity: Connects to Microsoft 365 and Gravatar through their official OAuth flow (chrome.identity.launchWebAuthFlow).
- scripting: For platforms without an API, injects the script that uploads the photo on that site's settings page, only after the user starts an update.
- tabs: Opens each platform's settings page for the update, brings it to the front in turn, and closes it when done.
- downloads: For platforms that can't be automated (Telegram), downloads the photo so the user can upload it by hand.
- alarms: Reloads the extension when its files change in an unpacked development install (does nothing in the store version).
- Host permissions: Upload the photo only to the listed platforms' official APIs (slack.com, graph.microsoft.com, api.gravatar.com, bsky.social, Mastodon) and to their settings pages in the user's own session; google.com is used only for the sign-in cookie check.
- Remote code: No. All code ships in the package.

## Data usage disclosures
- Collected by the developer: none. Leave every data type unchecked.
- Certify all three statements (not sold, not used for unrelated purposes, not used for creditworthiness).

## Assets
- Icon: icons/icon128.png
- Screenshots (1280×800): docs/store/store-1.png … store-4.png
- Small promo tile (440×280): docs/store/promo-small.png
