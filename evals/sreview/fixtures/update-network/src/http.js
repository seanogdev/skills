import { ProxyAgent } from 'undici';
import { systemProxy, systemCertificates } from './system.js';

export function request(url, options = {}) {
  const proxy = systemProxy();
  const dispatcher = proxy ? new ProxyAgent({ uri: proxy, requestTls: { ca: systemCertificates() } }) : undefined;
  return fetch(url, { ...options, dispatcher });
}
