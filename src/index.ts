import config from 'config';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { app } from './app.ts';

const port = config.get<number>('port');
const tls = config.get<{ keyFile: string; certFile: string }>('tls');

createServer({
  key: readFileSync(tls.keyFile),
  cert: readFileSync(tls.certFile),
}, app).listen(port, () => {
  console.log(`Weather server listening on https://localhost:${port}`);
});