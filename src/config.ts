import config from 'config';
import { appConfigSchema } from './schemas/configSchema.ts';

export const appConfig = appConfigSchema.parse(config);
