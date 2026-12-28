// Porta única da sincronização. Quem tem o código do grupo entra; o servidor guarda só o hash da chave e pacotes cifrados.
// verify_jwt fica desligado: a autorização é a chave x-sync-key, conferida abaixo.
import { createClient } from 'npm:@supabase/supabase-js@2';

const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });
const files = db.storage.from('sync');
const QUOTA = 900_000_000, MAX_FILE = 50_000_000, MAX_REQ = 6_000_000, DAY = 86_400_000;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-sync-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400' };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const ID = /^[\w-]{1,64}$/;
const ids = (v: unknown): string[] => Array.isArray(v) ? v.filter((x) => typeof x === 'string' && ID.test(x)).slice(0, 500) : [];
const must = <T>(r: { data: T; error: unknown }): T => { if (r.error) throw r.error; return r.data; };
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
type F = { id: string; size: number; created_at: string };
const listFiles = async (space: string) => must(await db.rpc('sync_files', { p_space: space })) as F[];
async function drop(space: string, list: string[]) { for (let i = 0; i < list.length; i += 100) must(await files.remove(list.slice(i, i + 100).map((n) => `${space}/${n}`))); }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  try {
    const key = req.headers.get('x-sync-key') ?? '';
    if (!/^[\w-]{43}$/.test(key)) return reply({ error: 'key' }, 401);
    const text = await req.text(); if (text.length > MAX_REQ) return reply({ error: 'too_large' }, 413);
    const b = JSON.parse(text), hash = await sha(key);
    const space = must(await db.from('sync_spaces').select('id').eq('token_hash', hash).maybeSingle())?.id as string | undefined;
    if (b.op === 'create') return space || must(await db.rpc('sync_create', { p_hash: hash })) ? reply({ ok: true }) : reply({ error: 'full' }, 403);
    if (!space) return reply({ error: 'key' }, 401);

    if (b.op === 'list') {
      const docs: { id: string; updated_at: number; deleted: boolean; media: string[] }[] = [];
      for (let i = 0; ; i += 1000) { const r = must(await db.from('sync_docs').select('id,updated_at,deleted,media').eq('space', space).order('id').range(i, i + 999)) as typeof docs; docs.push(...r); if (r.length < 1000) break; }
      let have = await listFiles(space); const used = new Set(docs.flatMap((d) => d.media));
      // Arquivo que nenhuma campanha usa há mais de um dia sai da nuvem.
      const old = have.filter((f) => !used.has(f.id) && Date.now() - Date.parse(f.created_at) > DAY).map((f) => f.id);
      if (old.length) { await drop(space, old); have = have.filter((f) => !old.includes(f.id)); }
      return reply({ docs, files: have.map((f) => f.id), bytes: have.reduce((a, f) => a + Number(f.size), 0) });
    }
    if (b.op === 'get') return reply(must(await db.from('sync_docs').select('id,updated_at,body').eq('space', space).in('id', ids(b.ids).slice(0, 20))));
    if (b.op === 'put') {
      if (!ID.test(b.id) || !Number.isSafeInteger(b.updated_at) || (b.deleted ? b.body != null : typeof b.body !== 'string')) return reply({ error: 'bad' }, 400);
      const ok = must(await db.rpc('sync_put', { p_space: space, p_id: b.id, p_prev: Number.isSafeInteger(b.prev) ? b.prev : null, p_updated: b.updated_at, p_deleted: !!b.deleted, p_media: ids(b.media), p_body: b.deleted ? null : b.body }));
      return ok ? reply({ ok }) : reply({ error: 'conflict' }, 409);
    }
    if (b.op === 'upload') {
      if (!ID.test(b.id) || !(b.size > 0 && b.size <= MAX_FILE)) return reply({ error: 'too_large' }, 413);
      if (Number(must(await db.rpc('sync_used'))) + b.size > QUOTA) return reply({ error: 'quota' }, 507);
      return reply({ url: must(await files.createSignedUploadUrl(`${space}/${b.id}`, { upsert: true }))!.signedUrl });
    }
    if (b.op === 'download') return ID.test(b.id) ? reply({ url: must(await files.createSignedUrl(`${space}/${b.id}`, 600))!.signedUrl }) : reply({ error: 'bad' }, 400);
    if (b.op === 'wipe') { await drop(space, (await listFiles(space)).map((f) => f.id)); must(await db.from('sync_spaces').delete().eq('id', space)); return reply({ ok: true }); }
    return reply({ error: 'op' }, 400);
  } catch (e) { console.error(e); return reply({ error: 'server' }, 500); }
});
