// Override locally with localStorage.setItem('flag:<name>', 'on' | 'off').
export const flag = (name) => localStorage.getItem(`flag:${name}`) === 'on';
