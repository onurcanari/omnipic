// Per-site automation recipes, run by automation.js in the user's own
// logged-in session. Sites change their markup often: when a platform breaks,
// this is the only file that should need an edit.
//
// Step types:
//   { click: [css...], text: /re/, optional, untilFile }  click the first visible match
//        untilFile: skip this step if the file input of the next file step already exists
//   { file: css, pick: 'first'|'last' }  put the photo into a file input
//   { save: /re/, selectors: [css...], scope: 'dialog'|'document', optional }
//        click matching buttons repeatedly (crop "Apply", then "Save", ...)
//   { wait: ms }
// avatar: css selectors for the signed-in user's current photo (<img> or SVG
//   <image>); shown in the popup so you can see what each site has now.
// done: how success is judged: 'dialog-closed' (default) or 'none'.
globalThis.OMNIPIC_RECIPES = {
  linkedin: {
    // Checked against the live site (English UI) on 2026-12-03: the avatar is
    // a link that opens a native <dialog>; "Update" → "Upload photo" (opens the
    // picker via input.click(), caught by page-hook) → "Edit image" → "Save changes".
    hosts: ['www.linkedin.com'],
    avatar: ['img.pv-top-card-profile-picture__image--show', 'img.pv-top-card-profile-picture__image', '.pv-top-card__photo img', 'img.global-nav__me-photo'],
    steps: [
      { click: ['a[aria-label="Profile photo"]', 'a[aria-label="Profil fotoğrafı"]', 'button.pv-top-card-profile-picture__container',
        '.pv-top-card__edit-photo-button', 'button[aria-label*="profile photo" i]', 'button[aria-label*="profil fotoğraf" i]'], untilFile: true },
      { click: [], text: /^(update|change photo|güncelle|fotoğrafı değiştir)$/i, untilFile: true, optional: true },
      { click: [], text: /^(upload photo|add photo|fotoğraf yükle|fotoğraf ekle)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"], input[type="file"]' },
      { save: /^(save changes|save|save photo|apply|değişiklikleri kaydet|kaydet|uygula)$/i, max: 1 },
      { wait: 3000 },
    ],
    done: 'none',
  },
  facebook: {
    // Checked against the live site (Turkish UI) on 2026-12-03: the camera
    // button opens a menu, "Profil resmi seç" opens the picker dialog with a
    // file input, then a crop dialog with "Kaydet".
    hosts: ['www.facebook.com', 'web.facebook.com', 'm.facebook.com'],
    avatar: ['[aria-label="Profil resmi işlemleri"] image', '[aria-label="Profile picture actions"] image', '[aria-label="Profiliniz"] image', '[aria-label="Your profile"] image'],
    steps: [
      { click: ['[role="button"][aria-label="Profil resmi işlemleri"]', '[role="button"][aria-label="Profile picture actions"]',
        '[aria-label="Update profile picture"]', '[aria-label="Profil resmini güncelle"]'], untilFile: true },
      { click: [], text: /^(choose profile picture|update profile picture|profil resmi seç|profil resmini güncelle)$/i, untilFile: true, optional: true },
      { click: [], text: /^(upload photo|fotoğraf yükle)$/i, untilFile: true, optional: true },
      { file: '[role="dialog"] input[type="file"]' },
      { save: /^(save|kaydet)$/i, max: 1 },
    ],
    doneTimeout: 30000,
  },
  instagram: {
    // Checked against the live site on 2026-12-03: "Change photo" opens a menu,
    // "Upload photo" calls input.click() on one of two hidden inputs (page-hook
    // tags the right one), and Instagram saves as soon as the file changes.
    hosts: ['www.instagram.com'],
    avatar: ['img[alt*="profile picture" i]', 'img[alt*="profil fotoğraf" i]', 'img[alt*="profil resm" i]'],
    steps: [
      { click: [], text: /^(change photo|change profile photo|fotoğrafı değiştir|profil fotoğrafını değiştir)$/i },
      { click: [], text: /^(upload photo|fotoğraf yükle)$/i, optional: true },
      { file: 'form[enctype="multipart/form-data"] input[type="file"], input[type="file"][accept*="image/jpeg"]' },
      { wait: 5000 },
    ],
    done: 'none',
  },
  x: {
    // Checked against the live site on 2026-12-03 (up to Apply).
    hosts: ['x.com', 'twitter.com'],
    avatar: ['[data-testid="SideNav_AccountSwitcher_Button"] img', '[data-testid^="UserAvatar-Container"] img'],
    steps: [
      { click: ['a[href="/settings/profile"]', '[data-testid="editProfileButton"]'], untilFile: true, optional: true },
      // The edit-profile modal has two inputs: banner first, avatar second.
      { file: '[role="dialog"] [data-testid="fileInput"]', pick: 'last' },
      { save: /^(apply|save|uygula|kaydet)$/i, selectors: ['[data-testid="applyButton"]', '[data-testid="Profile_Save_Button"]'] },
    ],
  },
  github: {
    // Checked against the live site on 2026-12-03 (up to "Set new profile picture").
    hosts: ['github.com'],
    avatar: ['img.avatar-user', '.AppHeader-user img.avatar', 'summary img.avatar', 'img.avatar[alt^="@"]'],
    steps: [
      { file: '#avatar_upload, input[type="file"][name="avatar"]' },
      { save: /^(set new profile picture|update profile picture)$/i },
    ],
  },
  reddit: {
    hosts: ['www.reddit.com', 'new.reddit.com'],
    avatar: ['#expand-user-drawer-button img', 'img[alt="User Avatar"]', 'img[alt*="avatar" i]'],
    steps: [
      { click: ['[aria-label*="avatar" i][role="button"]', 'button[aria-label*="profile picture" i]'],
        text: /^(upload|upload image|change avatar|edit avatar|profile picture|avatar|yükle|avatarı değiştir)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"]' },
      { save: /^(save|apply|done|kaydet|uygula|bitti)$/i, optional: true },
    ],
    done: 'none',
  },
  pinterest: {
    hosts: ['www.pinterest.com', 'tr.pinterest.com'],
    avatar: ['[data-test-id="header-profile"] img', '[data-test-id="header-avatar"] img', 'img[alt*="profile" i]'],
    steps: [
      { click: [], text: /^(change|değiştir)$/i, untilFile: true, optional: true },
      { click: [], text: /^(choose photo|upload|fotoğraf seç|yükle)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"]' },
      { save: /^(done|bitti)$/i, optional: true },
      { save: /^(save|kaydet)$/i, scope: 'document', optional: true },
    ],
    done: 'none',
  },
  tiktok: {
    hosts: ['www.tiktok.com'],
    avatar: ['[data-e2e="profile-icon"] img', '[data-e2e="user-avatar"] img', '[data-e2e="nav-profile"] img'],
    steps: [
      { click: ['[data-e2e="edit-profile-entrance"]'], text: /^(edit profile|profili düzenle)$/i, untilFile: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"]' },
      { save: /^(apply|save|uygula|kaydet)$/i },
    ],
  },
  discord: {
    hosts: ['discord.com'],
    avatar: ['section[aria-label="User area"] img', 'section[aria-label="Kullanıcı alanı"] img', '[class*="panels"] [class*="avatar"] img'],
    steps: [
      { click: ['button[aria-label="User Settings"]', 'button[aria-label="Kullanıcı Ayarları"]'] },
      { click: ['[data-tab-id="Profile Customization"]'], text: /^(profiles|profile|profiller|profil)$/i },
      { click: [], text: /^(change avatar|avatarı değiştir)$/i, untilFile: true },
      { click: [], text: /^(upload image|görsel yükle|resim yükle)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"]' },
      { save: /^(apply|uygula)$/i },
      { save: /^(save changes|değişiklikleri kaydet)$/i, scope: 'document' },
    ],
    done: 'none',
  },
  whatsapp: {
    hosts: ['web.whatsapp.com'],
    avatar: ['header img[draggable]', 'header [role="button"] img'],
    steps: [
      { click: ['header [role="button"] img', 'button[aria-label="Profile"]', 'button[aria-label="Profil"]'], untilFile: true },
      { click: ['[aria-label="profile photo"]', '[aria-label="profil fotoğrafı"]'], untilFile: true, optional: true },
      { click: [], text: /^(upload photo|change profile photo|fotoğraf yükle|profil fotoğrafını değiştir)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"]' },
      { save: /^(submit image|resmi gönder|gönder)$/i, selectors: ['[aria-label="Submit image"]', '[aria-label="Resmi gönder"]'] },
    ],
    done: 'none',
  },
};
