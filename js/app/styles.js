/** Styles of screens that are not on the first page load. `await styles('learn')` at the top of the module: css/app/learn.css, once. */
const asked = new Map();

export function styles(name) {
  if (!asked.has(name)) {
    asked.set(name, new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL(`../../css/app/${name}.css`, import.meta.url).href;
      link.onload = link.onerror = resolve; // without its styles a screen still works
      const last = [...document.querySelectorAll('link[rel="stylesheet"][href*="css/app/"]')].at(-1); // the page's own styles stay the later ones
      if (last) last.after(link); else document.head.append(link);
    }));
  }
  return asked.get(name);
}
