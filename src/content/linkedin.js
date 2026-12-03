// Injected into linkedin.com/in/<me>/ by the extension. Shows a confirmation
// panel; only after the user clicks "Yükle" does it drive LinkedIn's photo UI.
// All selectors live in SEL so they are easy to fix when LinkedIn changes.
(() => {
  if (window.__imageSyncInjected) return;
  window.__imageSyncInjected = true;

  const SEL = {
    openEditor: [
      'button.pv-top-card-profile-picture__container',
      '.pv-top-card__edit-photo-button',
      'button[aria-label*="profile photo" i]',
      'button[aria-label*="profil fotoğraf" i]',
      'button[aria-label*="photo" i] img',
      'img.pv-top-card-profile-picture__image--show',
      'img.pv-top-card-profile-picture__image',
    ],
    dialog: '[role="dialog"], .artdeco-modal',
    fileInput: 'input[type="file"]',
    uploadText: /^(upload photo|add photo|change photo|edit|fotoğraf yükle|fotoğraf ekle|fotoğrafı değiştir|düzenle)$/i,
    saveText: /^(save|save photo|apply|done|kaydet|fotoğrafı kaydet|uygula|bitti)$/i,
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const label = (el) => (el.innerText || el.getAttribute('aria-label') || '').trim();

  async function waitFor(fn, timeoutMs = 10_000, stepMs = 250) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(stepMs);
    }
    return null;
  }

  function findButtonByText(re, root = document) {
    return [...root.querySelectorAll('button, [role="button"]')].find((b) => re.test(label(b)) && !b.disabled);
  }

  function clickable(el) {
    return el.closest('button, a, [role="button"]') || el;
  }

  function report(ok, message) {
    chrome.runtime.sendMessage({ type: 'automationResult', id: 'linkedin', ok, message });
  }

  async function photoFile() {
    const { photo } = await chrome.storage.local.get('photo');
    if (!photo) throw new Error('Eklentide kayıtlı fotoğraf yok.');
    const blob = await (await fetch(photo.dataUrl)).blob();
    return { file: new File([blob], 'avatar.jpg', { type: blob.type || 'image/jpeg' }), dataUrl: photo.dataUrl };
  }

  // ---- UI -----------------------------------------------------------------
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      .card{font:14px/1.4 system-ui,sans-serif;background:#fff;color:#111;border-radius:12px;
            box-shadow:0 8px 30px rgba(0,0,0,.25);padding:16px;width:300px;border:1px solid #e5e7eb}
      .row{display:flex;gap:12px;align-items:center}
      img{width:56px;height:56px;border-radius:50%;object-fit:cover}
      .btns{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}
      button{font:inherit;border-radius:8px;padding:6px 14px;cursor:pointer;border:1px solid #d1d5db;background:#fff}
      .primary{background:#2563eb;color:#fff;border-color:#2563eb}
      .msg{margin-top:10px;color:#374151}
      .err{color:#b91c1c}
    </style>
    <div class="card">
      <div class="row"><img id="thumb" alt=""><div><b>Image Sync</b><br>Bu fotoğraf LinkedIn profiline yüklensin mi?</div></div>
      <div class="msg" id="msg"></div>
      <div class="btns"><button id="cancel">İptal</button><button id="go" class="primary">Yükle</button></div>
    </div>`;
  document.documentElement.appendChild(host);
  const $ = (id) => shadow.getElementById(id);
  const setMsg = (text, isErr = false) => { $('msg').textContent = text; $('msg').className = isErr ? 'msg err' : 'msg'; };
  const close = (delay = 0) => setTimeout(() => host.remove(), delay);

  photoFile().then(({ dataUrl }) => { $('thumb').src = dataUrl; }).catch((e) => setMsg(e.message, true));

  $('cancel').addEventListener('click', () => { report(false, 'Kullanıcı iptal etti.'); close(); });
  $('go').addEventListener('click', async () => {
    $('go').disabled = true;
    $('cancel').disabled = true;
    try {
      await run();
      setMsg('Fotoğraf güncellendi.');
      report(true, 'LinkedIn fotoğrafı güncellendi.');
      close(2500);
    } catch (e) {
      setMsg(`${e.message} Fotoğrafı elle seçip kaydedebilirsin.`, true);
      report(false, `LinkedIn otomasyonu: ${e.message}`);
      $('cancel').disabled = false;
      $('cancel').textContent = 'Kapat';
    }
  });

  // ---- Automation ---------------------------------------------------------
  async function run() {
    const { file } = await photoFile();

    setMsg('Fotoğraf düzenleyici açılıyor…');
    let input = document.querySelector(`${SEL.dialog} ${SEL.fileInput}`);
    if (!input) {
      const trigger = await waitFor(() => SEL.openEditor.map((s) => document.querySelector(s)).find(Boolean), 8000);
      if (!trigger) throw new Error('Profil fotoğrafı düğmesi bulunamadı.');
      clickable(trigger).click();
      const dialog = await waitFor(() => document.querySelector(SEL.dialog), 8000);
      if (!dialog) throw new Error('Fotoğraf penceresi açılmadı.');
      input = await waitFor(() => document.querySelector(SEL.fileInput), 2500);
      if (!input) {
        const uploadBtn = await waitFor(() => findButtonByText(SEL.uploadText, dialog), 5000);
        if (!uploadBtn) throw new Error('"Fotoğraf yükle" düğmesi bulunamadı.');
        // Prevent the native file picker; we only need the input to appear.
        const block = (ev) => { if (ev.target.matches?.(SEL.fileInput)) ev.preventDefault(); };
        document.addEventListener('click', block, true);
        uploadBtn.click();
        input = await waitFor(() => document.querySelector(SEL.fileInput), 5000);
        setTimeout(() => document.removeEventListener('click', block, true), 500);
      }
    }
    if (!input) throw new Error('Dosya alanı bulunamadı.');

    setMsg('Fotoğraf yükleniyor…');
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    // LinkedIn may show a crop step ("Apply") and then a "Save" step.
    setMsg('Kaydediliyor…');
    let clicked = 0;
    for (let i = 0; i < 4; i++) {
      const btn = await waitFor(() => {
        const d = [...document.querySelectorAll(SEL.dialog)].pop();
        return d && findButtonByText(SEL.saveText, d);
      }, clicked ? 4000 : 15000);
      if (!btn) break;
      btn.click();
      clicked++;
      await sleep(1500);
    }
    if (!clicked) throw new Error('"Kaydet" düğmesi bulunamadı.');
    const stillOpen = await waitFor(() => !document.querySelector(SEL.dialog), 8000);
    if (!stillOpen) throw new Error('Pencere kapanmadı, kaydetme doğrulanamadı.');
  }
})();
