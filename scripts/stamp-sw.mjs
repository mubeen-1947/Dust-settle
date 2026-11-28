// Stamps the service worker cache name with the build time so every release refreshes the offline cache.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/sw.js', import.meta.url);
writeFileSync(file, readFileSync(file, 'utf8').replaceAll('__BUILD__', Date.now().toString(36)));
console.log('service worker stamped');
