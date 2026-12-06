// Per-site automation recipes, run by automation.js in the user's own
// logged-in session. Sites change their markup often: when a platform breaks,
// this is the only file that should need an edit.
//
// Every step finds elements by structure only (data-testid, roles, input
// types, image sources, element order), never by visible text or localized
// aria-labels, so a recipe works whatever language the site is shown in.
//
// Step types:
//   { click: [css...], pick: 'first'|'last', scope: 'dialog', optional, untilFile }
//        click the first (or last) visible match of the first selector that matches
//        untilFile: skip this step if the file input of the next file step already exists
//   { file: css, pick: 'first'|'last' }  put the photo into a file input
//   { save: [css...], pick, when: css, scope: 'dialog'|'document', max, optional }
//        click a confirm button (crop "Apply", then "Save", ...); default root is
//        the top dialog. when: wait until this element shows (the right screen is up).
//   { frame: css }  continue inside this same-origin iframe
//   { wait: ms }
// Shadow DOM (open roots) is searched too.
// avatar: css selectors for the signed-in user's current photo (<img> or SVG
//   <image>); shown in the popup so you can see what each site has now.
// done: how success is judged: 'dialog-closed' (default) or 'none'.
globalThis.OMNIPIC_RECIPES = {
  linkedin: {
    // Checked on the live site on 2026-12-05: the top-card photo link
    // (componentkey) opens a native <dialog>; its first link is "Update", which
    // opens a dialog whose last plain button is "Upload photo" (input.click(),
    // caught by page-hook); then the editor (rotate buttons by data-testid)
    // whose last button is "Save changes".
    hosts: ['www.linkedin.com'],
    avatar: ['a[componentkey="topcard-logo-image-referencekey"] img', 'img.pv-top-card-profile-picture__image--show',
      'img.global-nav__me-photo'],
    steps: [
      { click: ['a[componentkey="topcard-logo-image-referencekey"]', 'button.pv-top-card-profile-picture__container'], untilFile: true },
      { click: ['dialog[open] a[href]'], scope: 'dialog', untilFile: true },
      { click: ['dialog[open] button[type="button"]:not([data-dialog-dismiss])'], scope: 'dialog', pick: 'last', untilFile: true },
      { file: 'input[type="file"]' },
      { save: ['dialog[open] button[type="button"]:not([data-testid]):not([data-dialog-dismiss])'], pick: 'last',
        when: '[data-testid="rotate-left-button"]', max: 1 },
      { wait: 3000 },
    ],
    done: 'none',
  },
  facebook: {
    // Checked on the live site on 2026-12-05: the profile photo is a
    // role=button with aria-haspopup=menu around an SVG <image>; its menu's
    // item without href is "Choose profile picture", which opens a dialog with
    // a file input; the crop dialog (has sliders) ends with Cancel, Save.
    hosts: ['www.facebook.com', 'web.facebook.com', 'm.facebook.com'],
    avatar: ['[role="button"][aria-haspopup="menu"]:has(svg image) svg image', '[role="button"][aria-haspopup="dialog"]:has(svg image) svg image'],
    steps: [
      { click: ['[role="button"][aria-haspopup="menu"]:has(svg image)'], untilFile: true },
      { click: ['[role="menu"] [role="menuitem"]:not([href])'], untilFile: true },
      { file: '[role="dialog"] input[type="file"]' },
      { save: ['[role="dialog"] [role="button"]'], pick: 'last', when: '[role="slider"]', max: 1 },
    ],
    doneTimeout: 30000,
  },
  instagram: {
    // Checked on the live site on 2026-12-05: the avatar button on the edit
    // page opens a dialog whose first button is "Upload photo" (input.click(),
    // caught by page-hook); Instagram saves as soon as the file changes.
    hosts: ['www.instagram.com'],
    avatar: ['main button:has(img) img'],
    steps: [
      { click: ['main button:has(img)'], untilFile: true },
      { click: ['[role="dialog"] button'], scope: 'dialog', untilFile: true, optional: true },
      { file: 'form[enctype="multipart/form-data"] input[type="file"], input[type="file"][accept*="image/jpeg"]' },
      { wait: 5000 },
    ],
    done: 'none',
  },
  x: {
    // Checked on the live site on 2026-12-03 (up to Apply). Uses data-testid only.
    hosts: ['x.com', 'twitter.com'],
    avatar: ['[data-testid="SideNav_AccountSwitcher_Button"] img', '[data-testid^="UserAvatar-Container"] img'],
    steps: [
      { click: ['a[href="/settings/profile"]', '[data-testid="editProfileButton"]'], untilFile: true, optional: true },
      // The edit-profile modal has two inputs: banner first, avatar second.
      { file: '[role="dialog"] [data-testid="fileInput"]', pick: 'last' },
      { save: ['[data-testid="applyButton"]'], max: 1 },
      { save: ['[data-testid="Profile_Save_Button"]'], scope: 'document', max: 1 },
    ],
  },
  github: {
    // File input checked on 2026-12-05 (#avatar_upload). After the upload
    // GitHub shows a crop form posting to /settings/avatars/<id>.
    hosts: ['github.com'],
    avatar: ['img.avatar-user', '.AppHeader-user img.avatar', 'summary img.avatar'],
    steps: [
      { file: '#avatar_upload, input[type="file"][name="avatar"]' },
      { save: ['form[action*="/settings/avatars"] button[type="submit"]', 'dialog[open] form button[type="submit"]',
        '[role="dialog"] form button[type="submit"]'], scope: 'document', max: 1 },
    ],
  },
  reddit: {
    // Not checked live (the browser tool cannot open Reddit). Reddit's
    // settings are web components, so the engine searches shadow roots.
    hosts: ['www.reddit.com', 'new.reddit.com'],
    avatar: ['#expand-user-drawer-button img', 'faceplate-tracker[noun="user_drawer"] img'],
    steps: [
      { click: ['[data-testid="avatar-upload"]', 'button[slot="trigger"]:has(img)', 'faceplate-dropdown-menu button:has(img)'], untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"], input[type="file"]' },
      { save: ['button[type="submit"]'], when: 'img[src^="blob:"], img[src^="data:"]', max: 1, optional: true },
    ],
    done: 'none',
  },
  pinterest: {
    // Checked on the live site on 2026-12-05: the only button in the
    // edit-profile form is "Change" (picture); it opens a dialog that already
    // has the file input; the page's Save is [data-test-id="done-button"].
    hosts: ['www.pinterest.com', 'tr.pinterest.com'],
    avatar: ['[data-test-id="edit-profile-form"] [data-test-id="gestalt-avatar-svg"] img', '[data-test-id="header-profile"] img'],
    steps: [
      { click: ['[data-test-id="edit-profile-form"] button'], untilFile: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"]' },
      { wait: 1500 },
      { save: ['[data-test-id="done-button"] button'], scope: 'document', max: 1 },
      { wait: 2000 },
    ],
    done: 'none',
  },
  tiktok: {
    // Not checked live (not signed in). data-e2e attributes only.
    hosts: ['www.tiktok.com'],
    avatar: ['[data-e2e="profile-icon"] img', '[data-e2e="nav-profile"] img'],
    steps: [
      { click: ['[data-e2e="edit-profile-entrance"]'], untilFile: true },
      { file: '[role="dialog"] input[type="file"], input[type="file"][accept*="image"]' },
      { save: ['[data-e2e="edit-profile-avatar-edit-modal-apply"]', '[role="dialog"] button[type="submit"]'], max: 1, optional: true },
      { save: ['[data-e2e="edit-profile-save"]'], scope: 'document', max: 1 },
    ],
  },
  discord: {
    // Checked on the live site on 2026-12-05: the settings gear is the last
    // button of the user panel (section.panels_*); the settings dialog's
    // [role=link] with the avatar opens the profile editor; the avatar tile is
    // the square fieldset holding the /avatars/ image; its dialog has the file
    // input; crop "Apply" is the dialog action bar's primary button; the
    // editor's unsaved-changes bar has the primary "Save". Saving may raise an
    // hCaptcha (the engine waits for the user to tick it).
    hosts: ['discord.com'],
    avatar: ['section[class*="panels_"] img[src*="/avatars/"]', 'section[class*="panels_"] img'],
    steps: [
      { click: ['section[class*="panels_"] button'], pick: 'last', untilFile: true },
      { click: ['[role="dialog"] [role="link"]:has([class*="avatar"])'], untilFile: true },
      { click: ['fieldset[class*="square_"]:has(img[src*="/avatars/"]) [role="button"]'], untilFile: true },
      { file: '[role="dialog"] input[type="file"]', pick: 'last' },
      { save: ['[role="dialog"] [class*="actionBar"] button[data-mana-component="button"][class*="primary_"]'], max: 1 },
      { save: ['[class*="actions_"] > button[data-mana-component="button"][class*="primary_"]'], scope: 'document', max: 1 },
      { wait: 2000 },
    ],
    done: 'none',
  },
  google: {
    // Checked on the live site on 2026-12-05: the profile-picture row is the
    // button holding the googleusercontent avatar; it opens a same-origin
    // iframe (/profile-picture). Inside: "Upload from device" (jsname NBieKd,
    // input.click() caught by page-hook, injected there by the manifest),
    // then "Next" (yTKzd), then "Save as profile picture" (WCwAu).
    hosts: ['myaccount.google.com'],
    avatar: ['img.gbii', 'button img[src*="googleusercontent.com"]'],
    steps: [
      { click: ['button:has(img[src*="googleusercontent.com"])'] },
      { frame: 'iframe[src*="/profile-picture"]' },
      { click: ['button[jsname="NBieKd"]'] },
      { file: 'input[type="file"]' },
      { save: ['button[jsname="yTKzd"]'], scope: 'document', max: 1 },
      { save: ['button[jsname="WCwAu"]'], scope: 'document', max: 1 },
      { wait: 3000 },
    ],
    done: 'none',
  },
  whatsapp: {
    // Not checked live (not linked). data-icon attributes only.
    hosts: ['web.whatsapp.com'],
    avatar: ['header img[draggable]', '#app header img'],
    steps: [
      { click: ['header [role="button"]:has(img)', 'header img'], untilFile: true },
      { click: ['[data-icon="camera"]', '[data-icon="add-photo"]'], untilFile: true, optional: true },
      { click: ['[role="application"] [role="button"]', '[role="menu"] [role="button"]', 'ul [role="button"]'], untilFile: true, optional: true },
      { file: 'input[type="file"][accept*="image"]' },
      { save: ['[data-icon="checkmark-large"]', '[data-icon="checkmark"]', '[data-icon="send"]'], scope: 'document', max: 1 },
    ],
    done: 'none',
  },
};
