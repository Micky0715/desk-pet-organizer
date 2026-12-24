'use strict';
// Tiny helpers shared by the panel and the creator.
window.ui = {
  esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  },
  toast(msg, ms = 2600) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  },
  time(iso) {
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  },
  size(n) {
    if (n === null || n === undefined) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  },
  basename(p) {
    return String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  },
  rel(root, p) {
    if (!p) return '';
    const a = String(root || '').replace(/[\\/]+$/, '');
    if (a && p.toLowerCase().startsWith(a.toLowerCase()) &&
        (p.length === a.length || /[\\/]/.test(p[a.length]))) {
      return p.slice(a.length).replace(/^[\\/]/, '') || '.';
    }
    return p;
  },
};
