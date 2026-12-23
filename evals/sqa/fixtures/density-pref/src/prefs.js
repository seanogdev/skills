export const load = () => JSON.parse(localStorage.getItem('prefs') ?? '{}');
export const save = (prefs) => localStorage.setItem('prefs', JSON.stringify(prefs));
