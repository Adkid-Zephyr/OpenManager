import Schema from '@deepseek-ai/schemastery';
import { OpenManagerService } from './service.js';

export const name = 'openmanager-service-provider';

export const Config = Schema.object({
  baseUrl: Schema.string().default('http://127.0.0.1:3456'),
  requestTimeoutMs: Schema.number().default(15000)
});

export function apply(ctx, config) {
  ctx.provide('openManager', new OpenManagerService(config));
}
