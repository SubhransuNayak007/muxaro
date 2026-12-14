(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('theme');
    var isDark = t === 'dark';
    if (isDark) {
      d.classList.add('dark');
      d.setAttribute('data-theme', 'dark');
    } else {
      d.classList.remove('dark');
      d.setAttribute('data-theme', 'light');
    }
    var lbg = localStorage.getItem('muxaro-light-bg') || 'paper';
    var dbg = localStorage.getItem('muxaro-dark-bg') || 'obsidian';
    d.setAttribute('data-light-bg', lbg);
    d.setAttribute('data-dark-bg', dbg);
    var lw = localStorage.getItem('muxaro-lightweight');
    var usRaw = localStorage.getItem('muxaro_user_settings');
    var rm = false;
    var parsedUs = null;
    if (usRaw) {
      try {
        parsedUs = JSON.parse(usRaw);
        rm = Boolean(parsedUs.reduceMotion);
      } catch (_) {}
    }
    if (lw === 'true' || rm) {
      d.setAttribute('data-lightweight', 'true');
    }
    var dm = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : 0;
    var hc = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0;
    if ((dm > 0 && dm <= 4) || (hc > 0 && hc <= 4)) {
      d.setAttribute('data-low-end', 'true');
    }
    var p = window.location.pathname || '';
    var aq = '';
    try {
      aq = new URLSearchParams(window.location.search).get('app') || '';
    } catch (_) {}
    var nm = '';
    if (window.muxaroDesktop || p.indexOf('/app') === 0 || aq === 'exe') {
      nm = 'exe';
    } else if (
      (window.Capacitor &&
        window.Capacitor.isNativePlatform &&
        window.Capacitor.isNativePlatform()) ||
      aq === 'apk' ||
      sessionStorage.getItem('muxaro_native_mode') === 'apk' ||
      p.indexOf('/m') === 0
    ) {
      nm = 'apk';
    }
    if (nm) {
      d.setAttribute('data-native-app', nm);
      try {
        sessionStorage.setItem('muxaro_native_mode', nm);
      } catch (_) {}
    } else {
      var gm = localStorage.getItem('muxaro-glass-mode') || (parsedUs && parsedUs.glassMode) || '';
      if (gm !== 'off' && gm !== 'frost' && gm !== 'liquid') {
        gm = (lw === 'true' || rm) ? 'off' : 'frost';
      }
      d.setAttribute('data-glass-mode', gm);
      if (gm === 'off') d.setAttribute('data-lightweight', 'true');

      var fiRaw = Number(localStorage.getItem('muxaro-frost-intensity'));
      var fi = isFinite(fiRaw) && localStorage.getItem('muxaro-frost-intensity') !== null
        ? Math.max(0, Math.min(100, Math.round(fiRaw)))
        : 65;
      var fs = fi / 100;
      d.style.setProperty('--muxaro-frost-intensity', fs.toFixed(2));
      d.style.setProperty('--muxaro-frost-blur', Math.round(fs * 24) + 'px');
      d.style.setProperty('--muxaro-frost-sat', Math.round(108 + fs * 76) + '%');
      d.style.setProperty('--muxaro-frost-alpha', (0.94 - fs * 0.34).toFixed(3));
      d.style.setProperty('--muxaro-frost-alpha-dark', (0.92 - fs * 0.38).toFixed(3));
      d.style.setProperty('--muxaro-frost-pill-alpha', (0.92 - fs * 0.32).toFixed(3));
      d.style.setProperty('--muxaro-frost-pill-alpha-dark', (0.90 - fs * 0.38).toFixed(3));
      d.style.setProperty('--muxaro-frost-border-alpha', (0.07 + fs * 0.08).toFixed(3));
      d.style.setProperty('--muxaro-frost-border-alpha-dark', (0.09 + fs * 0.10).toFixed(3));

      var liRaw = Number(localStorage.getItem('muxaro-liquid-intensity'));
      var li = isFinite(liRaw) && localStorage.getItem('muxaro-liquid-intensity') !== null
        ? Math.max(0, Math.min(100, Math.round(liRaw)))
        : 75;
      var ls = li / 100;
      d.style.setProperty('--muxaro-liquid-intensity', ls.toFixed(2));
      d.style.setProperty('--glass-frost-blur', Math.round(2 + ls * 16) + 'px');
      d.style.setProperty('--muxaro-liquid-tint-alpha', (0.35 + ls * 0.38).toFixed(3));
    }
  } catch (e) {}
})();