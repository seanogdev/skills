import { readFileSync } from 'node:fs';

export const systemProxy = () => process.env.HTTPS_PROXY;
export const systemCertificates = () => process.env.CA_FILE && readFileSync(process.env.CA_FILE, 'utf8');
