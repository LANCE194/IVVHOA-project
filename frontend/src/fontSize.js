const FONT_SIZE_CACHE_KEY = 'ivgva_font_size';

export const FONT_SIZE_PRESETS = [
  { label: 'S', value: '12', title: 'Small — 12px' },
  { label: 'M', value: '14', title: 'Default — 14px' },
  { label: 'L', value: '16', title: 'Large — 16px' },
  { label: 'XL', value: '18', title: 'Extra Large — 18px' }
];

export function applyFontSize(sizePx) {
  document.documentElement.style.setProperty('--ivgva-base-font-size', sizePx + 'px');
}

export function getCachedFontSize() {
  try {
    return localStorage.getItem(FONT_SIZE_CACHE_KEY);
  } catch {
    return null;
  }
}

export function cacheFontSize(sizePx) {
  try {
    localStorage.setItem(FONT_SIZE_CACHE_KEY, sizePx);
  } catch {
    // localStorage unavailable (private mode etc.) — non-fatal
  }
}

// Applies the cached size immediately, then syncs with the server value.
// Safe to call on any page — failures (logged out, network) are ignored and
// the cached size simply stays in effect.
export function initFontSize(api) {
  const cached = getCachedFontSize();
  if (cached) applyFontSize(cached);
  // Settings require a session; before login the cached size is enough.
  try {
    if (!localStorage.getItem('ivgva_token')) return;
  } catch {
    return;
  }

  api.getSettings()
    .then((d) => {
      if (d.settings?.ui_font_size) {
        applyFontSize(d.settings.ui_font_size);
        cacheFontSize(d.settings.ui_font_size);
      }
    })
    .catch(() => {});
}
