// For the screens not yet moved to api.js.
export function send(url, done) {
  const xhr = new XMLHttpRequest();
  xhr.open('GET', url);
  xhr.onload = () => (xhr.status < 400 ? done(null, JSON.parse(xhr.responseText)) : done(new Error(xhr.statusText)));
  xhr.onerror = () => done(new Error('Network error'));
  xhr.send();
}
