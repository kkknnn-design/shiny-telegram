// 三练 rest-end reminders: the app says when a rest ends, this Worker web-pushes the phone at that moment.
// It runs in the user's own free Cloudflare account, needs no secrets (the key pair is made on first use) and
// stores only the phone's push address and one time; the address is all a sender needs, so nothing else is accepted.
//   GET  /key                          → {key}  public key for PushManager.subscribe
//   POST /rest {sub, end, id, text}    → {ok}   (re)schedule; end = 0 cancels. {ok: false, gone: true} = address is dead
import {DurableObject} from 'cloudflare:workers';

const SITE = 'https://kkknnn-design.github.io';
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '', local = env.LOCAL === '1';
    const cors = {'Access-Control-Allow-Origin': local ? '*' : SITE, 'Cache-Control': 'no-store'};
    const reply = (o, status = 200) => Response.json(o, {status, headers: cors});
    const path = new URL(req.url).pathname;
    if (req.method === 'GET' && path === '/key') return reply({key: (await env.REST.get(env.REST.idFromName('vapid')).vapid()).pub});
    if (req.method !== 'POST' || path !== '/rest') return reply({app: 'sanlian-rest'}, path === '/' ? 200 : 404);
    if (!local && origin !== SITE) return reply({error: 'origin'}, 403);
    const raw = await req.text(); if (raw.length > 4000) return reply({error: 'too long'}, 413);
    let b; try { b = JSON.parse(raw); } catch (_) { return reply({error: 'json'}, 400); }
    const s = b && b.sub || {}, end = +(b && b.end);
    let host = ''; try { const u = new URL(s.endpoint); if (u.protocol === 'https:' && !u.port) host = u.hostname; } catch (_) {}
    if (!local && !PUSH_HOSTS.test(host)) return reply({error: 'endpoint'}, 400);
    if (!/^[\w-]{80,100}$/.test(s.p256dh || '') || !/^[\w-]{16,40}$/.test(s.auth || '')) return reply({error: 'keys'}, 400);
    if (!(end >= 0) || end > Date.now() + 3600e3) return reply({error: 'end'}, 400);
    const job = {sub: {endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth}, end, id: String(b.id || '').slice(0, 40), text: String(b.text || '').slice(0, 60), site: new URL(req.url).origin};
    return reply(await env.REST.get(env.REST.idFromName(s.endpoint)).plan(job));
  }
};

export class Rest extends DurableObject {
  async vapid() {
    let k = await this.ctx.storage.get('vapid');
    if (!k) await this.ctx.blockConcurrencyWhile(async () => {
      k = await this.ctx.storage.get('vapid'); if (k) return;
      const p = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
      k = {pub: b64u(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey)};
      await this.ctx.storage.put('vapid', k);
    });
    return k;
  }
  async plan(job) {
    if (await this.ctx.storage.get('gone')) return {ok: false, gone: true};
    if (!job.end) { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.delete('job'); return {ok: true}; }
    await this.ctx.storage.put('job', job);
    await this.ctx.storage.setAlarm(Math.max(job.end, Date.now()));
    return {ok: true};
  }
  async alarm() {
    const job = await this.ctx.storage.get('job'); if (!job) return;
    if (Date.now() > job.end + 120e3) { await this.ctx.storage.delete('job'); return; } // too late to be of use
    const r = await this.push(job); // a network error throws → Cloudflare runs the alarm again shortly
    if (r.status === 429 || r.status >= 500) throw new Error('push service ' + r.status);
    const now = await this.ctx.storage.get('job'); // a new rest may have been planned meanwhile
    if (now && now.id === job.id && now.end === job.end) await this.ctx.storage.delete('job');
    if (r.status === 404 || r.status === 410) await this.ctx.storage.put('gone', true);
    else if (!r.ok) console.error('push refused', r.status, await r.text());
  }
  async push({sub, id, text, site}) {
    const {pub, jwk} = await this.env.REST.get(this.env.REST.idFromName('vapid')).vapid();
    const key = await crypto.subtle.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
    const part = o => b64u(enc.encode(JSON.stringify(o)));
    const head = part({typ: 'JWT', alg: 'ES256'}) + '.' + part({aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: site});
    const jwt = head + '.' + b64u(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(head)));
    return fetch(sub.endpoint, {method: 'POST', body: await encrypt(JSON.stringify({id, text}), sub), signal: AbortSignal.timeout(10000),
      headers: {Authorization: `vapid t=${jwt}, k=${pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '120', Urgency: 'high'}});
  }
}

// RFC 8291 (web push) over RFC 8188 (aes128gcm)
async function encrypt(msg, sub) {
  const theirs = unb64u(sub.p256dh), auth = unb64u(sub.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const peer = await crypto.subtle.importKey('raw', theirs, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const secret = await crypto.subtle.deriveBits({name: 'ECDH', public: peer}, pair.privateKey, 256);
  const hkdf = async (ikm, slt, info, len) => new Uint8Array(await crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt: slt, info}, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
  const ikm = await hkdf(secret, auth, cat(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, aes, cat(enc.encode(msg), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}
