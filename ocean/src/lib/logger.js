const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const configuredLevel = String(process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug')).toLowerCase();
const threshold = LEVELS[configuredLevel] ?? LEVELS.debug;

function write(level, args) {
  if (LEVELS[level] < threshold) {
    return;
  }

  const prefix = `[${new Date().toISOString()}] [${level}]`;

  if (level === 'error') {
    console.error(prefix, ...args);
    return;
  }

  if (level === 'warn') {
    console.warn(prefix, ...args);
    return;
  }

  console.log(prefix, ...args);
}

export const logger = {
  debug: (...args) => write('debug', args),
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};