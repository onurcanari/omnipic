// Generic in-session upload engine. Injected (with recipes.js and the MAIN
// world page-hook.js) into a platform's settings page. It shows a status panel
// and runs the recipe on its own after a short pause; "Vazgeç" stops it before
// it starts.
(() => {
  if (globalThis.omnipicStart) return;

  const AUTO_START_MS = 1500;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => el && el.getClientRects().length > 0;
  // Recipes find elements only by structure (CSS selectors on attributes like
  // data-testid, roles, types, image sources), never by visible text, so they
  // work in every UI language.
  const CLICKABLE = 'button, [role="button"], [role="menuitem"], [role="tab"], [role="link"], a, label';
  // The document the recipe works in. A { frame } step switches it to a
  // same-origin iframe (Google's photo editor lives in one).
  let doc = document;
  const docs = new Set([document]);
  const arm = (d) => { d.documentElement.setAttribute('data-omnipic-armed', ''); d.addEventListener('click', blockPicker, true); docs.add(d); };
  const DIALOG = '[role="dialog"], dialog[open], details-dialog, .artdeco-modal, [aria-modal="true"]';

  async function waitFor(fn, timeoutMs = 10_000, stepMs = 250) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const v = fn();
      if (v || Date.now() >= end) return v || null;
      await sleep(stepMs);
    }
  }

  // querySelectorAll that also looks inside open shadow roots (Reddit builds
  // its settings out of web components).
  function qsa(root, selector) {
    const out = [...root.querySelectorAll(selector)];
    const walk = (node) => {
      for (const el of node.querySelectorAll('*')) {
        if (el.shadowRoot) { out.push(...el.shadowRoot.querySelectorAll(selector)); walk(el.shadowRoot); }
      }
    };
    walk(root);
    return out;
  }

  const lastDialog = () => qsa(doc, DIALOG).filter(visible).pop() || null;
  const enabled = (el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  // First (or last, with pick: 'last') visible match of the first selector
  // that matches anything.
  function bySelectors(selectors = [], root = doc, pick = 'first') {
    for (const s of selectors) {
      const all = qsa(root, s).filter(visible);
      const el = pick === 'last' ? all.pop() : all[0];
      if (el) return el.closest(CLICKABLE) || el;
    }
    return null;
  }

  function findFileInput(selector, pick = 'first') {
    const tagged = qsa(doc, 'input[type="file"][data-omnipic-target]')[0];
    if (tagged) return tagged;
    const all = qsa(doc, selector).filter((el) => el.matches('input[type="file"]'));
    return pick === 'last' ? all.pop() || null : all[0] || null;
  }

  // Never let a click on a file input open the OS picker while we run.
  function blockPicker(ev) {
    const input = ev.target?.closest?.('input[type="file"]');
    if (!input) return;
    ev.preventDefault();
    doc.querySelectorAll('[data-omnipic-target]').forEach((el) => el.removeAttribute('data-omnipic-target'));
    input.setAttribute('data-omnipic-target', '');
  }

  // The signed-in user's current profile photo on this page, from the
  // recipe's avatar selectors (an <img>, or an SVG <image> as on Facebook).
  function avatarUrl(recipe) {
    for (const s of recipe?.avatar || []) {
      for (const el of qsa(doc, s)) {
        if (!visible(el)) continue;
        const src = el.currentSrc || el.src || el.href?.baseVal || el.getAttribute('xlink:href') || el.getAttribute('href');
        if (src && /^https:/.test(src)) return src;
      }
    }
    return null;
  }

  // Some sites (Discord) ask for a CAPTCHA when saving. We never solve it:
  // bring the tab forward, ask the user to tick it, and wait.
  const CAPTCHA = 'iframe[src*="hcaptcha.com"], iframe[src*="recaptcha"], iframe[src*="challenges.cloudflare.com"], iframe[title*="captcha" i]';
  const captchaShown = () => [...document.querySelectorAll(CAPTCHA)].some(visible);
  async function waitCaptcha(setMsg) {
    if (!captchaShown()) return;
    setMsg('Site robot doğrulaması istiyor. Kutucuğu sen işaretle, sonra otomatik devam edeceğim.', 'warn');
    chrome.runtime.sendMessage({ type: 'focusMe' }).catch(() => {});
    const gone = await waitFor(() => !captchaShown(), 180_000, 500);
    if (!gone) throw new Error('Robot doğrulaması tamamlanmadı.');
    setMsg('Doğrulama tamam, kaydediliyor…', 'run');
    await sleep(2500);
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

      if (step.frame) {
        setMsg('Fotoğraf penceresi açılıyor…', 'run', i / steps.length);
        const frameDoc = await waitFor(() => {
          const f = [...doc.querySelectorAll(step.frame)].find(visible);
          const d = f && f.contentDocument;
          return d && d.readyState !== 'loading' && d.body && d.body.childElementCount ? d : null;
        }, 15_000);
        if (!frameDoc) throw new Error('Fotoğraf penceresi açılmadı.');
        doc = frameDoc;
        arm(doc);
        await sleep(800);
        continue;
      }

      if (step.click) {
        if (step.untilFile) {
          const next = steps.slice(i + 1).find((s) => s.file);
          if (next && findFileInput(next.file, next.pick)) continue;
        }
        setMsg('Fotoğraf penceresi açılıyor…', 'run', i / steps.length);
        const el = await waitFor(() => {
          const root = step.scope === 'dialog' ? lastDialog() : doc;
          return root && bySelectors(step.click, root, step.pick);
        }, step.optional ? 3000 : 10_000);
        if (!el) {
          if (step.optional) continue;
          throw new Error(`Adım ${i + 1}: tıklanacak öğe bulunamadı.`);
        }
        el.click();
        await sleep(800);
        continue;
      }

      if (step.file) {
        setMsg('Fotoğraf seçiliyor…', 'run', i / steps.length);
        const input = await waitFor(() => findFileInput(step.file, step.pick), 10_000);
        if (!input) throw new Error('Dosya alanı bulunamadı.');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.removeAttribute('data-omnipic-target');
        await sleep(1000);
        continue;
      }

      if (step.save) {
        setMsg('Kaydediliyor…', 'run', i / steps.length);
        let clicked = 0;
        for (let n = 0; n < (step.max || 4); n++) {
          const btn = await waitFor(() => {
            const root = step.scope === 'document' ? doc : lastDialog() || doc;
            // when: wait until the screen that has this button is showing.
            if (step.when && !qsa(root, step.when).some(visible)) return null;
            const el = bySelectors(step.save, root, step.pick);
            return el && enabled(el) ? el : null;
          }, clicked ? 3000 : step.optional ? 6000 : 15_000);
          if (!btn) break;
          btn.click();
          clicked++;
          await sleep(1500);
          await waitCaptcha(setMsg);
        }
        if (!clicked && !step.optional) throw new Error('"Kaydet" düğmesi bulunamadı.');
      }
    }

    await waitCaptcha(setMsg);
    if ((recipe.done || 'dialog-closed') === 'dialog-closed') {
      const closed = await waitFor(() => !lastDialog(), recipe.doneTimeout || 8000);
      if (!closed) throw new Error('Pencere kapanmadı, kaydetme doğrulanamadı.');
    }
  }

  // autoStart: false keeps the panel waiting until the extension calls
  // omnipicGo() (tabs are pre-loaded together, then run one by one in front).
  function showPanel(id, name, { autoStart = true } = {}) {
    const recipe = globalThis.OMNIPIC_RECIPES?.[id];
    const report = (ok, message) => chrome.runtime.sendMessage({ type: 'automationResult', id, ok, message });
    if (!recipe) { report(false, `Tarif bulunamadı: ${id}`); return; }

    document.getElementById('omnipic-panel')?.remove();
    const host = document.createElement('div');
    host.id = 'omnipic-panel';
    host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .card { --accent:#4f46e5; --fg:#18181b; --fg2:#52525b; --bg:#fff; --line:#e4e4e7; --soft:#f4f4f5;
          font:14px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; color:var(--fg); background:var(--bg);
          width:320px; border-radius:14px; border:1px solid var(--line); box-shadow:0 12px 40px rgba(0,0,0,.18);
          overflow:hidden; animation:in .18s ease-out; }
        @media (prefers-color-scheme: dark) { .card { --accent:#818cf8; --fg:#f4f4f5; --fg2:#c4c4cc; --bg:#1a1a1e; --line:#2e2e34; --soft:#232328; } }
        @keyframes in { from { opacity:0; transform:translateY(-6px); } }
        @media (prefers-reduced-motion: reduce) { .card, .bar i { animation:none; transition:none; } }
        .head { display:flex; align-items:center; justify-content:space-between; padding:10px 12px 0 16px; font-size:12px; font-weight:600; color:var(--fg2); }
        .x { all:unset; cursor:pointer; width:28px; height:28px; display:grid; place-items:center; border-radius:8px; color:var(--fg2); font-size:18px; }
        .x:hover { background:var(--soft); }
        .main { display:flex; gap:14px; align-items:center; padding:8px 16px 0; }
        img { width:56px; height:56px; border-radius:50%; object-fit:cover; flex:none; background:var(--soft); }
        .q { font-weight:600; font-size:15px; line-height:1.3; }
        .sub { color:var(--fg2); font-size:13px; margin-top:2px; }
        .bar { height:4px; background:var(--soft); margin:14px 16px 0; border-radius:4px; overflow:hidden; display:none; }
        .bar i { display:block; height:100%; width:0; background:var(--accent); transition:width .3s; }
        .msg { margin:10px 16px 0; font-size:13px; color:var(--fg2); min-height:0; }
        .msg:empty { display:none; }
        .err { color:#b91c1c; } @media (prefers-color-scheme: dark) { .err { color:#f87171; } }
.warn { color:#b45309; } @media (prefers-color-scheme: dark) { .warn { color:#fbbf24; } }
        .ok { color:#15803d; } @media (prefers-color-scheme: dark) { .ok { color:#4ade80; } }
        .btns { display:flex; gap:8px; padding:14px 16px 16px; justify-content:flex-end; }
        button.b { all:unset; box-sizing:border-box; height:36px; padding:0 16px; border-radius:8px; cursor:pointer; font-weight:500;
          border:1px solid var(--line); display:inline-flex; align-items:center; color:var(--fg); }
        button.b:hover { background:var(--soft); }
        button.b:focus-visible, .x:focus-visible { box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent); }
        button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
        button.primary:hover { filter:brightness(1.08); background:var(--accent); }
        button[disabled] { opacity:.5; cursor:default; }
      </style>
      <div class="card" role="dialog" aria-labelledby="q" aria-describedby="sub">
        <div class="head"><span>Omnipic</span><button class="x" id="x" aria-label="Kapat">×</button></div>
        <div class="main"><img id="thumb" alt=""><div><div class="q" id="q"></div><div class="sub" id="sub"></div></div></div>
        <div class="bar" id="bar"><i id="fill"></i></div>
        <div class="msg" id="msg" role="status" aria-live="polite"></div>
        <div class="btns"><button class="b" id="cancel">Vazgeç</button><button class="b primary" id="go" hidden>Yükle</button></div>
      </div>`;
    document.documentElement.appendChild(host);
    const $ = (x) => shadow.getElementById(x);
    $('q').textContent = `${name} fotoğrafını güncelle`;
    $('sub').textContent = 'Fotoğrafın bu hesaba yüklenecek.';
    let finished = false;
    const setMsg = (text, kind = 'run', fraction) => {
      $('msg').textContent = text;
      $('msg').className = `msg ${kind === 'error' ? 'err' : kind === 'ok' ? 'ok' : kind === 'warn' ? 'warn' : ''}`;
      if (fraction != null) { $('bar').style.display = 'block'; $('fill').style.width = `${Math.max(8, fraction * 100)}%`; }
    };
    const close = () => { host.remove(); document.removeEventListener('keydown', onKey, true); };
    const cancel = () => { if (!finished) report(false, 'cancelled'); finished = true; close(); };
    const onKey = (e) => { if (e.key === 'Escape' && !$('go').disabled) cancel(); };
    document.addEventListener('keydown', onKey, true);

    photoFile().then(({ dataUrl }) => { $('thumb').src = dataUrl; }).catch((e) => setMsg(e.message, 'error'));
    $('cancel').addEventListener('click', () => (finished ? close() : cancel()));
    $('x').addEventListener('click', () => (finished ? close() : cancel()));
    setTimeout(() => $('cancel').focus(), 50);

    let started = false;
    const start = async () => {
      if (started || finished) return;
      started = true;
      $('go').disabled = true;
      $('cancel').disabled = true;
      $('go').textContent = 'Yükleniyor…';
      doc = document;
      arm(document);
      try {
        const { file } = await photoFile();
        await runRecipe(recipe, file, setMsg);
        finished = true;
        setMsg('Fotoğrafın güncellendi.', 'ok', 1);
        $('sub').textContent = 'Değişikliğin sayfada görünmesi birkaç saniye sürebilir.';
        $('go').style.display = 'none';
        $('cancel').disabled = false;
        $('cancel').textContent = 'Kapat';
        // Give the page a moment to show the new photo, then remember it.
        // The extension closes this tab once it gets the result.
        await sleep(2500);
        const avatar = avatarUrl(recipe);
        chrome.runtime.sendMessage({ type: 'automationResult', id, ok: true, message: `${name} fotoğrafı güncellendi.`, avatar });
        setTimeout(close, 3500);
      } catch (e) {
        finished = true;
        setMsg(`${e.message} Sayfa tasarımı değişmiş olabilir. Fotoğrafı elle seçip kaydedebilirsin.`, 'error');
        report(false, `Otomatik yükleme tamamlanamadı: ${e.message}`);
        $('go').style.display = 'none';
        $('cancel').disabled = false;
        $('cancel').textContent = 'Kapat';
      } finally {
        for (const d of docs) {
          d.documentElement?.removeAttribute('data-omnipic-armed');
          d.removeEventListener('click', blockPicker, true);
        }
        doc = document;
      }
    };
    $('go').addEventListener('click', start);

    if (autoStart) {
      // Start on its own once the page has had a moment to settle.
      setMsg('Birazdan otomatik başlayacak…', 'run');
      setTimeout(start, AUTO_START_MS);
    } else {
      setMsg('Sırada bekliyor, birazdan başlayacak…', 'run');
      globalThis.omnipicGo = () => { setTimeout(start, AUTO_START_MS); return true; };
    }
  }

  globalThis.omnipicStart = showPanel;
  globalThis.omnipicPeek = async (id) => {
    const recipe = globalThis.OMNIPIC_RECIPES?.[id];
    return waitFor(() => avatarUrl(recipe), 12_000, 400);
  };
})();
