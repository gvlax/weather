import config from 'config';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { app } from './app.ts';
import { serverConfigSchema } from './schemas/configSchema.ts';

const { port, tls } = serverConfigSchema.parse(config);

createServer({
  key: readFileSync(tls.keyFile),
  cert: readFileSync(tls.certFile),
}, app).listen(port, () => {
  console.log(`Weather server listening on https://localhost:${port}`);
});
