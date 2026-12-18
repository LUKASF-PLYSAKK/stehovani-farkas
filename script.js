// Stěhování Farkaš – interaktivita navigace a přístupná validace formuláře
(() => {
  const TARGET_EMAIL = 'martinfarkas5783@gmail.com';

  // 1. Podmíněný polyfill pro Popover API na starších prohlížečích
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
  }

  // 2. Adaptivní navigace (Modern Web Guidance: navbar)
  const header = document.getElementById('site-header');
  const headerInner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const menuButton = header?.querySelector('.menu-button');
  const navLinks = menu ? Array.from(menu.querySelectorAll('a')) : [];

  let lastMeasuredWidth = 0;

  const syncHeaderLayout = () => {
    if (!header || !headerInner || !menu) return;

    const currentWidth = headerInner.clientWidth;
    const isCurrentlyWide = header.classList.contains('is-wide');
    if (!isCurrentlyWide && currentWidth <= lastMeasuredWidth && lastMeasuredWidth > 0) {
      return;
    }
    lastMeasuredWidth = currentWidth;

    const wasOpen = menu.matches(':popover-open');

    header.classList.add('is-measuring');
    header.classList.add('is-wide');
    menu.removeAttribute('popover');

    const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;

    if (!fitsInline) {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      if (wasOpen && typeof menu.showPopover === 'function') {
        try {
          menu.showPopover();
        } catch {
          // Ignorovat, pokud popover nelze znovu otevřít
        }
      }
    } else if (menuButton) {
      menuButton.setAttribute('aria-expanded', 'false');
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  };

  if (menu && menuButton) {
    menu.addEventListener('toggle', (e) => {
      menuButton.setAttribute('aria-expanded', String(e.newState === 'open'));
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        if (!header.classList.contains('is-wide') && typeof menu.hidePopover === 'function') {
          try {
            menu.hidePopover();
          } catch {
            // Ignorovat
          }
        }
      });
    });
  }

  if (header && headerInner && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => syncHeaderLayout());
    ro.observe(header);
    if (menu) ro.observe(menu);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        lastMeasuredWidth = 0;
        syncHeaderLayout();
      });
    }
    syncHeaderLayout();
  }

  // Zvýraznění aktivní sekce při scrollování (scrollspy)
  const sections = navLinks
    .map((a) => {
      const id = a.getAttribute('href')?.slice(1);
      return id ? { link: a, el: document.getElementById(id) } : null;
    })
    .filter((item) => item && item.el);

  if (sections.length && typeof IntersectionObserver !== 'undefined') {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            sections.forEach(({ link, el }) => {
              if (el === entry.target) link.setAttribute('aria-current', 'true');
              else link.removeAttribute('aria-current');
            });
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0 }
    );
    sections.forEach(({ el }) => sectionObserver.observe(el));
  }

  // 3. Přístupná validace formuláře (Modern Web Guidance: validate-input-after-interaction + accessible-error-announcement)
  const form = document.getElementById('poptavka-form');
  if (!form) return;

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);

  let announceTimer;
  let announcedField;

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
      n.replaceWith(`${n.getAttribute('aria-label')}: `);
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 500);
  };

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();

  const isFieldInvalid = (el) => {
    if (supportsUserInvalid) return el.matches(':user-invalid');
    return el.classList.contains('user-invalid-fallback');
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;
    const invalid = isFieldInvalid(el);
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  const updateFallbackState = (el) => {
    if (supportsUserInvalid || !el.checkValidity) return;
    const valid = el.validity.valid;
    el.classList.toggle('user-invalid-fallback', !valid);
    el.classList.toggle('user-valid-fallback', valid);
  };

  const controls = Array.from(form.querySelectorAll('input, select, textarea'));
  controls.forEach((el) => syncAria(el));

  form.addEventListener('blur', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(el, state);
      if (state.hasInteracted) updateFallbackState(el);
    }
    syncAria(el, true);
  }, true);

  form.addEventListener('input', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(el, state);
      if (state.hasBlurred) updateFallbackState(el);
    }
    if (el.hasAttribute('aria-invalid')) syncAria(el);
  });

  form.addEventListener('change', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(el, state);
      if (state.hasBlurred) updateFallbackState(el);
    }
    syncAria(el, true);
  }, true);

  form.addEventListener('invalid', (e) => {
    const el = e.target;
    dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
    updateFallbackState(el);
    announced.add(el);
    syncAria(el);
  }, true);

  form.addEventListener('reset', () => {
    setTimeout(() => {
      controls.forEach((el) => {
        dirtyState.delete(el);
        el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        syncAria(el);
      });
    });
  });

  const resultBox = document.getElementById('form-result');
  const mailtoFallback = document.getElementById('mailto-fallback');
  const copyBtn = document.getElementById('copy-inquiry');
  const previewEl = document.getElementById('inquiry-preview');

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    if (!form.checkValidity()) {
      controls.forEach((el) => {
        if (!el.validity.valid) {
          dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
          updateFallbackState(el);
          syncAria(el);
        }
      });
      const firstInvalid = form.querySelector(':invalid');
      firstInvalid?.focus();
      return;
    }

    const data = new FormData(form);
    const jmeno = String(data.get('jmeno') || '').trim();
    const telefon = String(data.get('telefon') || '').trim();
    const odkud = String(data.get('odkud') || '').trim();
    const kam = String(data.get('kam') || '').trim();
    const termin = String(data.get('termin') || '').trim();
    const poznamka = String(data.get('poznamka') || '').trim();

    const lines = [
      'Dobrý den, pane Farkaši,',
      '',
      'mám zájem o nezávaznou kalkulaci stěhování:',
      `Jméno: ${jmeno}`,
      `Telefon: ${telefon}`,
      `Odkud: ${odkud}`,
      `Kam: ${kam}`,
      termin ? `Předpokládaný termín: ${termin}` : 'Předpokládaný termín: dle domluvy',
      poznamka ? `Poznámka: ${poznamka}` : null,
      '',
      'Děkuji za odpověď.'
    ].filter((line) => line !== null);

    const bodyText = lines.join('\n');
    const subject = `Poptávka stěhování: ${odkud} -> ${kam}`;
    const mailtoHref = `mailto:${TARGET_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;

    if (previewEl) previewEl.textContent = bodyText;
    if (mailtoFallback) mailtoFallback.href = mailtoHref;
    if (resultBox) {
      resultBox.hidden = false;
      resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    window.location.href = mailtoHref;
  });

  if (copyBtn && previewEl) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(previewEl.textContent || '');
        const original = copyBtn.textContent;
        copyBtn.textContent = 'Zkopírováno';
        setTimeout(() => {
          copyBtn.textContent = original;
        }, 2000);
      } catch {
        copyBtn.textContent = 'Zkopírujte text ručně níže';
      }
    });
  }
})();
