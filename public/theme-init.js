try {
  var a = localStorage.getItem('syllabus-appearance') || 'system';
  var d = matchMedia('(prefers-color-scheme: dark)').matches;
  var t = a === 'system' ? (d ? 'dark' : 'light') : a;
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.style.colorScheme = t === 'light' ? 'light' : 'dark';
} catch (e) {}
