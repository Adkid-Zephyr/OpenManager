import { defineTool } from '@deepseek-ai/dsh-tools';

export const name = 'openmanager-tools';
export const inject = ['tools', 'openManager'];

const MUTATING_TOOLS = new Set([
  'openmanager_create_task',
  'openmanager_complete_task',
  'openmanager_update_focus',
  'openmanager_propose_memory'
]);

const PROJECT_PARAMETER = {
  type: 'string',
  required: true,
  description: 'Exact OpenManager project name.'
};

const JSON_OUTPUT = {
  schema: { type: 'json' },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }]
};

function register(ctx, definition) {
  ctx.tools.register(defineTool(definition));
}

export function apply(ctx) {
  register(ctx, {
    name: 'openmanager_read_pulse',
    description: 'Read an OpenManager project pulse: outcome, next action, blocker, pending tasks, recent work, and memory inbox. This is read-only.',
    parameters: { project: PROJECT_PARAMETER },
    output: JSON_OUTPUT,
    timeoutMs: 15000,
    isConcurrencySafe: () => true,
    execute: (args, exec) => ctx.openManager.readPulse(args.project, exec.signal)
  });

  register(ctx, {
    name: 'openmanager_create_task',
    description: 'Commit one new actionable task to an OpenManager project. This is an external persistent write and requires user approval.',
    parameters: {
      project: PROJECT_PARAMETER,
      description: { type: 'string', required: true, description: 'Clear task description, at most 500 characters.' },
      idempotencyKey: { type: 'string', required: true, description: 'Stable unique key for this intended task commit; reuse it when retrying.' }
    },
    output: JSON_OUTPUT,
    timeoutMs: 15000,
    execute: (args, exec) => ctx.openManager.createTask(args.project, args.description, args.idempotencyKey, exec.signal)
  });

  register(ctx, {
    name: 'openmanager_complete_task',
    description: 'Mark an existing OpenManager task complete. Repeating the same completion is safe. This is an external persistent write and requires user approval.',
    parameters: {
      project: PROJECT_PARAMETER,
      taskId: { type: 'integer', required: true, description: 'Numeric task id returned by the project pulse.' }
    },
    output: JSON_OUTPUT,
    timeoutMs: 15000,
    execute: (args, exec) => ctx.openManager.completeTask(args.project, args.taskId, exec.signal)
  });

  register(ctx, {
    name: 'openmanager_update_focus',
    description: 'Commit the project outcome, single next action, and current blocker to OpenManager. This is an external persistent write and requires user approval.',
    parameters: {
      project: PROJECT_PARAMETER,
      outcome: { type: 'string', required: true, description: 'Desired result for the current stage.' },
      nextAction: { type: 'string', required: true, description: 'Exactly one most important next action.' },
      blocker: { type: 'string', required: true, description: 'Current blocker, or an empty string.' }
    },
    output: JSON_OUTPUT,
    timeoutMs: 15000,
    execute: (args, exec) => ctx.openManager.updateFocus(args.project, {
      outcome: args.outcome,
      nextAction: args.nextAction,
      blocker: args.blocker
    }, exec.signal)
  });

  register(ctx, {
    name: 'openmanager_propose_memory',
    description: 'Submit a possible long-term project fact to the OpenManager memory inbox. It is not durable shared memory until the user approves it. This external write requires approval.',
    parameters: {
      project: PROJECT_PARAMETER,
      type: {
        type: 'string',
        required: true,
        enum: ['decision', 'constraint', 'todo', 'preference', 'context'],
        description: 'Kind of memory candidate.'
      },
      text: { type: 'string', required: true, description: 'Concise candidate fact, at most 240 characters.' },
      idempotencyKey: { type: 'string', required: true, description: 'Stable unique key for this candidate; reuse it when retrying.' }
    },
    output: JSON_OUTPUT,
    timeoutMs: 15000,
    execute: (args, exec) => ctx.openManager.proposeMemory(args.project, {
      type: args.type,
      text: args.text,
      sourceSession: String(exec.agent?.session?.header?.id || exec.rootCallId || exec.callId),
      sourceName: 'DeepSeek Harness',
      idempotencyKey: args.idempotencyKey
    }, exec.signal)
  });

  ctx.on('tools/pre-execute', async (exec, next) => {
    if (!MUTATING_TOOLS.has(exec.name)) return next();
    return {
      kind: 'ask',
      reason: `${exec.name} commits data outside the Cordis-revertible runtime boundary. Confirm this persistent OpenManager write.`
    };
  });
}
