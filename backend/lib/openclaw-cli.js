import { spawn } from 'node:child_process';

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

export async function runCommand(command, args, { cwd, env, input, timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const stdout = [];
    const stderr = [];
    let outputBytes = 0;
    let settled = false;

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      finish(reject, new Error(`${command} timed out after ${timeout}ms`));
    }, timeout);

    const collect = (target) => (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        child.kill('SIGTERM');
        finish(reject, new Error(`${command} produced too much output`));
        return;
      }
      target.push(chunk);
    };
    child.stdout.on('data', collect(stdout));
    child.stderr.on('data', collect(stderr));
    child.on('error', (error) => finish(reject, error));
    child.on('close', (code) => {
      const stdoutText = Buffer.concat(stdout).toString('utf8');
      const stderrText = Buffer.concat(stderr).toString('utf8');
      if (code === 0) {
        finish(resolve, { stdout: stdoutText, stderr: stderrText });
      } else {
        finish(reject, new Error(stderrText.trim() || `${command} exited with code ${code}`));
      }
    });

    if (input !== undefined) {
      child.stdin.end(input);
    } else {
      child.stdin.end();
    }
  });
}

export function parseOpenClawLogLines(content) {
  return String(content || '')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      try {
        const parsed = JSON.parse(line);
        return {
          time: parsed.time,
          level: parsed._meta?.logLevelName || 'INFO',
          message: parsed[0] || JSON.stringify(parsed),
          raw: line
        };
      } catch {
        return {
          time: null,
          level: 'INFO',
          message: line,
          raw: line
        };
      }
    })
    .reverse();
}

export function filterAvailableModels(parsed) {
  return Array.isArray(parsed?.models)
    ? parsed.models.filter((model) => model && model.available !== false && model.missing !== true)
    : [];
}
