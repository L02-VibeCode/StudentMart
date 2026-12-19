const { copyFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');

const destination = resolve(__dirname, '../dist/shared/http');
mkdirSync(destination, { recursive: true });
copyFileSync(
  resolve(__dirname, '../../docs/contracts/accounts.openapi.yaml'),
  resolve(destination, 'accounts.openapi.yaml'),
);

copyFileSync(resolve(__dirname, '../../docs/contracts/listings.openapi.yaml'), resolve(destination, 'listings.openapi.yaml'));
copyFileSync(resolve(__dirname, '../../docs/contracts/chat.openapi.yaml'), resolve(destination, 'chat.openapi.yaml'));
copyFileSync(resolve(__dirname, '../../docs/contracts/school-verification.openapi.yaml'), resolve(destination, 'school-verification.openapi.yaml'));
copyFileSync(resolve(__dirname, '../../docs/contracts/moderation.openapi.yaml'), resolve(destination, 'moderation.openapi.yaml'));
copyFileSync(resolve(__dirname, '../../docs/contracts/notifications.openapi.yaml'), resolve(destination, 'notifications.openapi.yaml'));
