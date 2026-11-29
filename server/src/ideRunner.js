import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function runCommand(cmd, args, cwd, env, timeoutMs = 12000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const proc = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill();
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (stdout.length > 24000) stdout = stdout.slice(0, 24000) + '\n...[truncated]';
    });

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 16000) stderr = stderr.slice(0, 16000) + '\n...[truncated]';
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: stderr + '\n' + err.message,
        durationMs: Date.now() - start,
        timedOut
      });
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: code ?? (timedOut ? 124 : 1),
        stdout,
        stderr: timedOut ? stderr + '\nExecution timed out (12s limit).' : stderr,
        durationMs: Date.now() - start,
        timedOut
      });
    });
  });
}

export async function executeIdeScript({ language, code, apiBaseUrl }) {
  if (!code || !code.trim()) {
    return { exitCode: 1, stdout: '', stderr: 'Script cannot be empty.', durationMs: 0 };
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sylvaguard-ide-'));
  const env = {
    SYLVAGUARD_API_URL: apiBaseUrl,
    PYTHONIOENCODING: 'utf-8'
  };

  try {
    if (language === 'python') {
      const scriptPath = path.join(workDir, 'iot_controller.py');
      fs.writeFileSync(scriptPath, code, 'utf8');
      return await runCommand('python', [scriptPath], workDir, env);
    }

    if (language === 'java') {
      // Detect public class name or default to IoTController
      const match = code.match(/public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
      const className = match ? match[1] : 'IoTController';
      const javaPath = path.join(workDir, `${className}.java`);
      fs.writeFileSync(javaPath, code, 'utf8');

      const compileRes = await runCommand('javac', [javaPath], workDir, env, 15000);
      if (compileRes.exitCode !== 0) {
        return {
          exitCode: compileRes.exitCode,
          stdout: compileRes.stdout,
          stderr: `Java Compilation Error:\n${compileRes.stderr}`,
          durationMs: compileRes.durationMs
        };
      }
      return await runCommand('java', ['-cp', workDir, className], workDir, env, 12000);
    }

    return {
      exitCode: 1,
      stdout: '',
      stderr: `Unsupported language '${language}'. Choose python or java.`,
      durationMs: 0
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}
