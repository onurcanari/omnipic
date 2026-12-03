// Runs in the page's MAIN world. While Image Sync is armed, a site calling
// input.click() / showPicker() on a file input does not open the OS file
// picker; the input is tagged so the automation can fill it instead.
(() => {
  if (window.__imageSyncHook) return;
  window.__imageSyncHook = true;
  const armed = () => document.documentElement.hasAttribute('data-image-sync-armed');
  const capture = (input) => {
    document.querySelectorAll('[data-image-sync-target]').forEach((el) => el.removeAttribute('data-image-sync-target'));
    input.setAttribute('data-image-sync-target', '');
    if (!input.isConnected) {
      input.style.display = 'none';
      document.body.appendChild(input);
    }
  };
  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function click() {
    if (this.type === 'file' && armed()) return capture(this);
    return origClick.call(this);
  };
  const origPicker = HTMLInputElement.prototype.showPicker;
  if (origPicker) {
    HTMLInputElement.prototype.showPicker = function showPicker() {
      if (this.type === 'file' && armed()) return capture(this);
      return origPicker.call(this);
    };
  }
})();
