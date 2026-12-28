-- Sincronização do Mundo Mágico Studio. O conteúdo chega cifrado pelo aparelho; aqui só ficam pacotes ilegíveis.
-- Nada é acessível com a chave pública: só a função "sync" (chave secreta) lê e grava.
create table public.sync_spaces (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  created_at timestamptz not null default now()
);
create table public.sync_docs (
  space uuid not null references public.sync_spaces(id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  updated_at bigint not null,
  deleted boolean not null default false,
  media text[] not null default '{}',
  body text,
  primary key (space, id)
);
alter table public.sync_spaces enable row level security;
alter table public.sync_docs enable row level security;
revoke all on public.sync_spaces, public.sync_docs from anon, authenticated;
grant select, insert, update, delete on public.sync_spaces, public.sync_docs to service_role;

insert into storage.buckets (id, name, public, file_size_limit) values ('sync', 'sync', false, 50000000);

-- Uso pessoal: no máximo 3 grupos de aparelhos, para ninguém de fora encher o plano grátis.
create function public.sync_create(p_hash text) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid;
begin
  perform pg_advisory_xact_lock(7351001);
  if (select count(*) from public.sync_spaces) >= 3 then return null; end if;
  insert into public.sync_spaces (token_hash) values (p_hash) returning id into v;
  return v;
end $$;

-- Só grava se a versão na nuvem ainda é a que o aparelho conhecia (p_prev). Assim um aparelho não apaga a edição do outro.
create function public.sync_put(p_space uuid, p_id text, p_prev bigint, p_updated bigint, p_deleted boolean, p_media text[], p_body text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.sync_docs where space = p_space) >= 3000 then return false; end if;
  insert into public.sync_docs as d (space, id, updated_at, deleted, media, body)
  values (p_space, p_id, p_updated, p_deleted, p_media, p_body)
  on conflict (space, id) do update
    set updated_at = excluded.updated_at, deleted = excluded.deleted, media = excluded.media, body = excluded.body
    where d.updated_at = p_prev;
  return found;
end $$;

create function public.sync_files(p_space uuid) returns table (id text, size bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select split_part(o.name, '/', 2), coalesce((o.metadata->>'size')::bigint, 0), o.created_at
  from storage.objects o where o.bucket_id = 'sync' and o.name like p_space::text || '/%'
$$;
create function public.sync_used() returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint from storage.objects o where o.bucket_id = 'sync'
$$;
revoke execute on function public.sync_create(text), public.sync_put(uuid, text, bigint, bigint, boolean, text[], text), public.sync_files(uuid), public.sync_used() from public, anon, authenticated;
grant execute on function public.sync_create(text), public.sync_put(uuid, text, bigint, bigint, boolean, text[], text), public.sync_files(uuid), public.sync_used() to service_role;
