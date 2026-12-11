import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2] || 'dev';
if (!['dev', 'build', 'preview'].includes(mode))
  throw new Error('Unknown Vite command');
const args = mode === 'dev' ? [] : [mode];
const child = spawn(
  process.execPath,
  [
    fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)),
    ...args
  ],
  {
    stdio: 'inherit',
    detached: true,
    env: {
      ...process.env,
      NODE_OPTIONS: '--max-old-space-size=384',
      RAYON_NUM_THREADS: '1',
      UV_THREADPOOL_SIZE: '2'
    }
  }
);
let peak = 0;
const stop = () => {
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {}
};
const timer = setInterval(() => {
  try {
    const entries = execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], {
      encoding: 'utf8',
      maxBuffer: 2 * 1024 * 1024
    })
      .trim()
      .split('\n')
      .map((line) => line.trim().split(/\s+/).map(Number));
    const ids = new Set([child.pid]);
    let previousSize;
    do {
      previousSize = ids.size;
      entries.forEach(([pid, parent]) => {
        if (ids.has(parent)) ids.add(pid);
      });
    } while (ids.size !== previousSize);
    const rss =
      entries.reduce(
        (total, [pid, , memory]) => total + (ids.has(pid) ? memory : 0),
        0
      ) / 1024;
    peak = Math.max(peak, rss);
    if (rss > 768) {
      console.error(
        'Preview exceeded 768 MiB process-tree memory limit. Stopping.'
      );
      stop();
    }
  } catch {
    /* A disappearing child needs no further sampling. */
  }
}, 200);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('error', (error) => {
  clearInterval(timer);
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  clearInterval(timer);
  console.log(`Preview peak sampled RSS: ${Math.round(peak)} MiB`);
  process.exitCode = code ?? 1;
});
