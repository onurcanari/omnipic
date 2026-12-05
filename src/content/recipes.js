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
    // Checked against the live site (English UI) on 2026-12-05: "Change"
    // (aria-label "Change profile picture") opens "Change your picture" with a
    // file input already in the dialog; the page's "Save" button commits.
    hosts: ['www.pinterest.com', 'tr.pinterest.com'],
    avatar: ['img[alt="User profile picture"]', '[data-test-id="header-profile"] img', '[data-test-id="header-avatar"] img', 'img[alt*="profile" i]'],
    steps: [
      { click: ['button[aria-label="Change profile picture"]', 'button[aria-label="Profil resmini değiştir"]', 'button[aria-label="Profil fotoğrafını değiştir"]'],
        text: /^(change|değiştir)$/i, untilFile: true },
      { click: [], text: /^(choose photo|upload|fotoğraf seç|yükle)$/i, untilFile: true, optional: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"]' },
      { save: /^(done|bitti)$/i, optional: true, max: 1 },
      { wait: 1500 },
      { save: /^(save|kaydet)$/i, scope: 'document', max: 1 },
      { wait: 2000 },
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
    // Checked against the live site (Turkish UI) on 2026-12-05: settings is a
    // modal whose header link "Profilleri Düzenle" opens the profile editor;
    // "Avatarını Değiştir" opens "Bir Görsel Seç" with a file input whose
    // accept list has extensions only (no "image/"). Then crop "Uygula" and a
    // plain "Kaydet" button in the editor, after which Discord may show an
    // hCaptcha (the engine waits for the user to tick it).
    hosts: ['discord.com'],
    avatar: ['section[aria-label="User Status and Settings"] img', 'section[aria-label="Kullanıcı Durumu ve Ayarlar"] img',
      'section[aria-label="User area"] img', 'section[aria-label="Kullanıcı alanı"] img',
      // Language-independent: the panel that holds the settings gear.
      'section:has(button[aria-label="User Settings"]) img', 'section:has(button[aria-label="Kullanıcı Ayarları"]) img'],
    steps: [
      { click: ['button[aria-label="User Settings"]', 'button[aria-label="Kullanıcı Ayarları"]'], untilFile: true },
      { click: ['[data-tab-id="Profile Customization"]'], text: /(^|\n)(edit profiles?|profilleri düzenle|profiles|profiller)$/i, untilFile: true },
      { click: ['[role="button"][aria-label="Change Avatar"]', '[role="button"][aria-label="Avatarını Değiştir"]'],
        text: /^(change avatar|avatarı değiştir|avatarını değiştir)$/i, untilFile: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"], input[type="file"][accept*=".png"]', pick: 'last' },
      { save: /^(apply|uygula)$/i },
      { save: /^(save|save changes|kaydet|değişiklikleri kaydet)$/i, scope: 'document', max: 1 },
      { wait: 2000 },
    ],
    done: 'none',
  },
  google: {
    // Checked against the live site (English UI) on 2026-12-05: "Profile
    // picture" opens a same-origin iframe (/profile-picture). "Upload from
    // Device" calls input.click() on a detached file input, caught by
    // page-hook (injected into that iframe through the manifest).
    hosts: ['myaccount.google.com'],
    avatar: ['img.gbii', 'a[aria-label^="Google Account"] img', 'a[aria-label^="Google Hesabı"] img'],
    steps: [
      { click: ['button[aria-label="Profile picture"]', 'button[aria-label="Profil resmi"]', 'button[aria-label="Profil fotoğrafı"]'],
        text: /^(profile picture|profil resmi|profil fotoğrafı)$/i },
      { frame: 'iframe[src*="/profile-picture"]' },
      { click: ['button[aria-label="Upload from Device"]', 'button[aria-label="Upload from computer"]', 'button[aria-label="Cihazdan yükle"]',
        'button[aria-label="Bilgisayardan yükle"]'], text: /(upload from (device|computer)|cihazdan yükle|bilgisayardan yükle)$/i },
      { file: 'input[type="file"]' },
      { save: /^(next|ileri|sonraki)$/i, scope: 'document', max: 1, optional: true },
      { save: /^(save as profile picture|save|profil resmi olarak kaydet|profil fotoğrafı olarak kaydet|kaydet)$/i, scope: 'document', max: 1 },
      { wait: 3000 },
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
