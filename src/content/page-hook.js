// Runs in the page's MAIN world. While Omnipic is armed, a site calling
// input.click() / showPicker() on a file input does not open the OS file
// picker; the input is tagged so the automation can fill it instead.
(() => {
  if (window.__omnipicHook) return;
  window.__omnipicHook = true;
  const armed = () => document.documentElement.hasAttribute('data-omnipic-armed');
  const capture = (input) => {
    document.querySelectorAll('[data-omnipic-target]').forEach((el) => el.removeAttribute('data-omnipic-target'));
    input.setAttribute('data-omnipic-target', '');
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
