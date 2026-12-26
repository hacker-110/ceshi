// Provider adapter (OpenAI-compatible), SSRF guard, and API-key encryption.
// Real network calls happen only when a user explicitly tests/saves a config
// or when production execution is explicitly enabled by the operator.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function isPrivateIp(ip) {
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (isIP(ip) === 6) {
    const h = ip.toLowerCase();
    return h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd') || h === '::';
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(Number.isNaN)) return true;
  const [a, b] = p;
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) ||
    a >= 224;
}

// Validates a user-supplied Base URL. HTTPS only; blocks localhost, private,
// link-local (incl. cloud metadata 169.254.169.254) and reserved targets.
// DNS is resolved and every answer checked (rebinding can still race the
// later fetch; pinning is a documented follow-up, see docs/STATUS.md).
export async function validateBaseUrl(raw, resolver = lookup) {
  let url;
  try { url = new URL(raw); } catch { throw new ApiError(422, 'INVALID_BASE_URL', 'API 地址格式不正确'); }
  if (url.protocol !== 'https:') throw new ApiError(422, 'INVALID_BASE_URL', 'API 地址必须使用 https');
  if (url.username || url.password) throw new ApiError(422, 'INVALID_BASE_URL', 'API 地址不能包含账号密码');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new ApiError(422, 'SSRF_BLOCKED', 'API 地址指向本机或内网，已拦截');
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new ApiError(422, 'SSRF_BLOCKED', 'API 地址指向内网或保留地址，已拦截');
  } else {
    let answers;
    try { answers = await resolver(host, { all: true }); }
    catch { throw new ApiError(422, 'BASE_URL_UNRESOLVABLE', 'API 地址域名无法解析'); }
    if (!answers.length || answers.some(a => isPrivateIp(a.address))) {
      throw new ApiError(422, 'SSRF_BLOCKED', 'API 地址解析到内网或保留地址，已拦截');
    }
  }
  url.hash = ''; url.search = '';
  return url.toString().replace(/\/$/, '');
}

function masterKey(env = process.env) {
  const raw = env.AGENT_HQ_SECRET_KEY;
  if (!raw) return null;
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new ApiError(500, 'SECRET_KEY_INVALID', 'AGENT_HQ_SECRET_KEY 必须是 32 字节（hex 或 base64）');
  return key;
}

export function encryptSecret(plain, env = process.env) {
  const key = masterKey(env);
  if (!key) throw new ApiError(503, 'SECRET_KEY_NOT_CONFIGURED', '服务器未配置 AGENT_HQ_SECRET_KEY，拒绝明文保存 API Key');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return {
    ciphertext: ct.toString('base64'), iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'), tail: plain.slice(-4),
  };
}

export function decryptSecret(row, env = process.env) {
  const key = masterKey(env);
  if (!key) throw new ApiError(503, 'SECRET_KEY_NOT_CONFIGURED', '服务器未配置 AGENT_HQ_SECRET_KEY');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(row.secret_iv, 'base64'));
  decipher.setAuthTag(Buffer.from(row.secret_tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(row.secret_ciphertext, 'base64')), decipher.final(),
  ]).toString('utf8');
}

async function providerFetch(fetchImpl, url, apiKey, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 30000);
  try {
    const res = await fetchImpl(url, {
      ...init, redirect: 'manual', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
    if (res.status >= 300 && res.status < 400) {
      throw new ApiError(502, 'PROVIDER_REDIRECT', '供应商接口返回重定向，已拒绝跟随');
    }
    return res;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e.name === 'AbortError') throw new ApiError(504, 'PROVIDER_TIMEOUT', '供应商接口超时');
    throw new ApiError(502, 'PROVIDER_UNREACHABLE', '无法连接供应商接口');
  } finally { clearTimeout(timer); }
}

// Temporary test: uses the supplied key once, saves nothing.
export async function testConnection({ baseUrl, apiKey }, { fetchImpl = fetch, resolver } = {}) {
  if (!apiKey) throw new ApiError(422, 'API_KEY_REQUIRED', '请填写 API Key');
  const base = await validateBaseUrl(baseUrl, resolver);
  const res = await providerFetch(fetchImpl, `${base}/models`, apiKey, { method: 'GET', timeoutMs: 15000 });
  if (!res.ok) throw new ApiError(502, 'PROVIDER_TEST_FAILED', `测试连接失败（供应商返回 ${res.status}）`);
  const body = await res.json().catch(() => null);
  const models = Array.isArray(body?.data) ? body.data.map(m => m.id).filter(Boolean) : [];
  return { base_url: base, models };
}

// OpenAI-compatible chat completion. Only called from production execution
// when the operator has explicitly enabled it.
export async function invokeChat({ baseUrl, apiKey, model, systemPrompt, userPrompt, idempotencyKey },
  { fetchImpl = fetch, resolver } = {}) {
  const base = await validateBaseUrl(baseUrl, resolver);
  const started = Date.now();
  const res = await providerFetch(fetchImpl, `${base}/chat/completions`, apiKey, {
    method: 'POST', timeoutMs: 120000,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    body: JSON.stringify({
      model,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new ApiError(502, 'PROVIDER_CALL_FAILED', `模型调用失败（供应商返回 ${res.status}）`);
    err.providerStatus = res.status;
    throw err;
  }
  const content = body?.choices?.[0]?.message?.content ?? '';
  if (!content.trim()) throw new ApiError(502, 'PROVIDER_EMPTY_RESPONSE', '模型返回空内容，不自动完成');
  return {
    content,
    providerRequestId: body?.id ?? null,
    usage: {
      input: body?.usage?.prompt_tokens ?? null,
      output: body?.usage?.completion_tokens ?? null,
      total: body?.usage?.total_tokens ?? null,
    },
    latencyMs: Date.now() - started,
  };
}
