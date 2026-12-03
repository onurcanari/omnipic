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
// done: how success is judged: 'dialog-closed' (default) or 'none'.
globalThis.IMAGE_SYNC_RECIPES = {
  linkedin: {
    hosts: ['www.linkedin.com'],
    steps: [
      { click: ['button.pv-top-card-profile-picture__container', '.pv-top-card__edit-photo-button',
        'button[aria-label*="profile photo" i]', 'button[aria-label*="profil fotoğraf" i]',
        'img.pv-top-card-profile-picture__image--show', 'img.pv-top-card-profile-picture__image'], untilFile: true },
      { click: [], text: /^(upload photo|add photo|change photo|edit|fotoğraf yükle|fotoğraf ekle|fotoğrafı değiştir|düzenle)$/i, untilFile: true, optional: true },
      { file: 'input[type="file"]' },
      { save: /^(save|save photo|apply|done|kaydet|fotoğrafı kaydet|uygula|bitti)$/i },
    ],
  },
  facebook: {
    hosts: ['www.facebook.com', 'web.facebook.com', 'm.facebook.com'],
    steps: [
      { click: ['[aria-label="Update profile picture"]', '[aria-label="Profil resmini güncelle"]',
        '[aria-label*="profile picture" i][role="button"]', '[aria-label*="profil resmi" i][role="button"]'], untilFile: true },
      { click: [], text: /^(upload photo|fotoğraf yükle)$/i, untilFile: true, optional: true },
      { file: '[role="dialog"] input[type="file"]' },
      { save: /^(save|kaydet)$/i },
    ],
  },
  instagram: {
    hosts: ['www.instagram.com'],
    steps: [
      { click: [], text: /^(change photo|change profile photo|fotoğrafı değiştir|profil fotoğrafını değiştir)$/i, untilFile: true, optional: true },
      { click: [], text: /^(upload photo|fotoğraf yükle)$/i, untilFile: true, optional: true },
      // Instagram keeps a hidden upload form on the edit page and saves on change.
      { file: 'form[enctype="multipart/form-data"] input[type="file"], input[type="file"][accept*="image/jpeg"]' },
      { wait: 4000 },
    ],
    done: 'none',
  },
  x: {
    hosts: ['x.com', 'twitter.com'],
    steps: [
      { click: ['a[href="/settings/profile"]', '[data-testid="editProfileButton"]'], untilFile: true, optional: true },
      // The edit-profile modal has two inputs: banner first, avatar second.
      { file: '[role="dialog"] [data-testid="fileInput"]', pick: 'last' },
      { save: /^(apply|save|uygula|kaydet)$/i, selectors: ['[data-testid="applyButton"]', '[data-testid="Profile_Save_Button"]'] },
    ],
  },
  github: {
    hosts: ['github.com'],
    steps: [
      { file: '#avatar_upload, input[type="file"][name="avatar"]' },
      { save: /^(set new profile picture|update profile picture)$/i },
    ],
  },
  reddit: {
    hosts: ['www.reddit.com', 'new.reddit.com'],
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
    steps: [
      { click: ['[data-e2e="edit-profile-entrance"]'], text: /^(edit profile|profili düzenle)$/i, untilFile: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"]' },
      { save: /^(apply|save|uygula|kaydet)$/i },
    ],
  },
  discord: {
    hosts: ['discord.com'],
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
