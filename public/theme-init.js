try {
  var p = (location.pathname || '/').replace(/\/+$/, '') || '/';
  var d = matchMedia('(prefers-color-scheme: dark)').matches;
  var t;
  if (p === '/' && !location.hash) {
    t = 'light';
  } else if (p === '/login' || p === '/register') {
    t = d ? 'dark' : 'light';
  } else {
    var a = localStorage.getItem('syllabus-appearance') || 'system';
    t = a === 'system' ? (d ? 'dark' : 'light') : a;
  }
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.style.colorScheme = t === 'light' ? 'light' : 'dark';
} catch (e) {}
