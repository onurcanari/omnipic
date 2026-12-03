// Generic in-session upload engine. Injected (with recipes.js and the MAIN
// world page-hook.js) into a platform's settings page. It shows a confirmation
// panel and only runs the recipe after the user clicks "Yükle".
(() => {
  if (globalThis.imageSyncStart) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => el && el.getClientRects().length > 0;
  const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
  const CLICKABLE = 'button, [role="button"], [role="menuitem"], [role="tab"], a, label';
  const DIALOG = '[role="dialog"], .artdeco-modal, [aria-modal="true"]';

  async function waitFor(fn, timeoutMs = 10_000, stepMs = 250) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const v = fn();
      if (v || Date.now() >= end) return v || null;
      await sleep(stepMs);
    }
  }

  const lastDialog = () => [...document.querySelectorAll(DIALOG)].filter(visible).pop() || null;
  const enabled = (el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  function bySelectors(selectors = [], root = document) {
    for (const s of selectors) {
      const el = [...root.querySelectorAll(s)].find(visible);
      if (el) return el.closest(CLICKABLE) || el;
    }
    return null;
  }

  function byText(re, root = document) {
    if (!re) return null;
    return [...root.querySelectorAll(CLICKABLE)].find((el) => visible(el) && enabled(el) && re.test(label(el))) || null;
  }

  function findTarget(step, root) {
    const dialog = lastDialog();
    return bySelectors(step.click || step.selectors, root || document)
      || (dialog && byText(step.text || step.save, dialog))
      || byText(step.text || step.save, root || document);
  }

  function findFileInput(selector, pick = 'first') {
    const tagged = document.querySelector('input[type="file"][data-image-sync-target]');
    if (tagged) return tagged;
    const all = [...document.querySelectorAll(selector)].filter((el) => el.matches('input[type="file"]'));
    return pick === 'last' ? all.pop() || null : all[0] || null;
  }

  // Never let a click on a file input open the OS picker while we run.
  function blockPicker(ev) {
    const input = ev.target?.closest?.('input[type="file"]');
    if (!input) return;
    ev.preventDefault();
    document.querySelectorAll('[data-image-sync-target]').forEach((el) => el.removeAttribute('data-image-sync-target'));
    input.setAttribute('data-image-sync-target', '');
  }

  async function photoFile() {
    const { photo } = await chrome.storage.local.get('photo');
    if (!photo) throw new Error('Eklentide kayıtlı fotoğraf yok.');
    const blob = await (await fetch(photo.dataUrl)).blob();
    return { file: new File([blob], 'avatar.jpg', { type: blob.type || 'image/jpeg' }), dataUrl: photo.dataUrl };
  }

  async function runRecipe(recipe, file, setMsg) {
    const steps = recipe.steps;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (step.wait) { await sleep(step.wait); continue; }

      if (step.click) {
        if (step.untilFile) {
          const next = steps.slice(i + 1).find((s) => s.file);
          if (next && findFileInput(next.file, next.pick)) continue;
        }
        setMsg(`Adım ${i + 1}/${steps.length}…`);
        const el = await waitFor(() => findTarget(step), step.optional ? 3000 : 10_000);
        if (!el) {
          if (step.optional) continue;
          throw new Error(`Adım ${i + 1}: tıklanacak öğe bulunamadı.`);
        }
        el.click();
        await sleep(800);
        continue;
      }

      if (step.file) {
        setMsg('Fotoğraf seçiliyor…');
        const input = await waitFor(() => findFileInput(step.file, step.pick), 10_000);
        if (!input) throw new Error('Dosya alanı bulunamadı.');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.removeAttribute('data-image-sync-target');
        await sleep(1000);
        continue;
      }

      if (step.save) {
        setMsg('Kaydediliyor…');
        let clicked = 0;
        for (let n = 0; n < 4; n++) {
          const btn = await waitFor(() => {
            const root = step.scope === 'document' ? document : lastDialog() || document;
            const el = findTarget({ selectors: step.selectors, save: step.save }, root);
            return el && enabled(el) ? el : null;
          }, clicked ? 3000 : step.optional ? 6000 : 15_000);
          if (!btn) break;
          btn.click();
          clicked++;
          await sleep(1500);
        }
        if (!clicked && !step.optional) throw new Error('"Kaydet" düğmesi bulunamadı.');
      }
    }

    if ((recipe.done || 'dialog-closed') === 'dialog-closed') {
      const closed = await waitFor(() => !lastDialog(), 8000);
      if (!closed) throw new Error('Pencere kapanmadı, kaydetme doğrulanamadı.');
    }
  }

  function showPanel(id, name) {
    const recipe = globalThis.IMAGE_SYNC_RECIPES?.[id];
    const report = (ok, message) => chrome.runtime.sendMessage({ type: 'automationResult', id, ok, message });
    if (!recipe) { report(false, `Tarif bulunamadı: ${id}`); return; }

    document.getElementById('image-sync-panel')?.remove();
    const host = document.createElement('div');
    host.id = 'image-sync-panel';
    host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .card{font:14px/1.4 system-ui,sans-serif;background:#fff;color:#111;border-radius:12px;
              box-shadow:0 8px 30px rgba(0,0,0,.25);padding:16px;width:300px;border:1px solid #e5e7eb}
        .row{display:flex;gap:12px;align-items:center}
        img{width:56px;height:56px;border-radius:50%;object-fit:cover;flex:none}
        .btns{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}
        button{font:inherit;border-radius:8px;padding:6px 14px;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#111}
        .primary{background:#2563eb;color:#fff;border-color:#2563eb}
        .msg{margin-top:10px;color:#374151}
        .err{color:#b91c1c}
      </style>
      <div class="card">
        <div class="row"><img id="thumb" alt=""><div><b>Image Sync</b><br><span id="q"></span></div></div>
        <div class="msg" id="msg"></div>
        <div class="btns"><button id="cancel">İptal</button><button id="go" class="primary">Yükle</button></div>
      </div>`;
    document.documentElement.appendChild(host);
    const $ = (x) => shadow.getElementById(x);
    $('q').textContent = `Bu fotoğraf ${name} profiline yüklensin mi?`;
    const setMsg = (text, isErr = false) => { $('msg').textContent = text; $('msg').className = isErr ? 'msg err' : 'msg'; };

    photoFile().then(({ dataUrl }) => { $('thumb').src = dataUrl; }).catch((e) => setMsg(e.message, true));

    $('cancel').addEventListener('click', () => { report(false, 'Kullanıcı iptal etti.'); host.remove(); });
    $('go').addEventListener('click', async () => {
      $('go').disabled = true;
      $('cancel').disabled = true;
      document.documentElement.setAttribute('data-image-sync-armed', '');
      document.addEventListener('click', blockPicker, true);
      try {
        const { file } = await photoFile();
        await runRecipe(recipe, file, setMsg);
        setMsg('Fotoğraf yüklendi. Sayfada görünüyorsa işlem tamam.');
        report(true, `${name} fotoğrafı güncellendi.`);
        setTimeout(() => host.remove(), 3000);
      } catch (e) {
        setMsg(`${e.message} Fotoğrafı elle seçip kaydedebilirsin.`, true);
        report(false, `${name} otomasyonu: ${e.message}`);
        $('cancel').disabled = false;
        $('cancel').textContent = 'Kapat';
      } finally {
        document.documentElement.removeAttribute('data-image-sync-armed');
        document.removeEventListener('click', blockPicker, true);
      }
    });
  }

  globalThis.imageSyncStart = showPanel;
})();
