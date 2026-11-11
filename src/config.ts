import config from 'config';
import { configSchema } from './schemas/configSchema.ts';

export const appConfig = configSchema.parse(config);
