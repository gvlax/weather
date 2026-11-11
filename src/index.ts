import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { app } from './app.ts';
import { appConfig } from './config.ts';

const { port, tls } = appConfig;

createServer({
  key: readFileSync(tls.keyFile),
  cert: readFileSync(tls.certFile),
}, app).listen(port, () => {
  console.log(`Weather server listening on https://localhost:${port}`);
});
