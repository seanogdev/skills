export function notice({ action, text, title }) {
  return `<section><h2>${title}</h2><p>${text}</p><button>${action}</button></section>`;
}
