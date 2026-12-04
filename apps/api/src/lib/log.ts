/**
 * Structured logging that never writes personal data. Any field whose name looks
 * personal (name, e-mail, phone, address, TCKN, IP, …) is replaced with "[redacted]",
 * so a careless call cannot leak it into Workers Logs.
 */

type Fields = Record<string, unknown>;

const PERSONAL = /(name|email|e_mail|phone|address|adres|tckn|tax|vkn|ip|city|district|postal|recipient|token|secret|password|authorization|cookie)/i;
// Identifiers that are safe and useful despite matching the pattern above.
const ALLOWED = new Set(['publicNo', 'orderId', 'provider', 'providerRef', 'requestId', 'status', 'type', 'event']);

function redact(fields: Fields): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = !ALLOWED.has(k) && PERSONAL.test(k) ? '[redacted]' : v instanceof Error ? { name: v.name, message: v.message } : v;
  }
  return out;
}

function write(level: 'info' | 'warn' | 'error', event: string, fields: Fields = {}): void {
  const line = JSON.stringify({ level, event, ...redact(fields) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, fields?: Fields) => write('info', event, fields),
  warn: (event: string, fields?: Fields) => write('warn', event, fields),
  error: (event: string, fields?: Fields) => write('error', event, fields),
};
