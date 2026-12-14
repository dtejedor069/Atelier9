-- À exécuter UNE FOIS dans Supabase (SQL Editor) : fichier clients (nom, prénom, téléphone).

create table if not exists public.clients (
  id           uuid primary key default gen_random_uuid(),
  last_name    text not null,
  first_name   text not null,
  phone        text not null,
  email        text,
  key_last     text not null,   -- nom normalisé (minuscules, espaces nettoyés)
  key_first    text not null,
  phone_digits text not null,   -- téléphone en chiffres uniquement
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (key_last, key_first, phone_digits)
);

create index if not exists clients_key_last_idx on public.clients (key_last text_pattern_ops);

alter table public.clients enable row level security;
drop policy if exists "equipe_clients" on public.clients;
create policy "equipe_clients" on public.clients
  for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.clients to authenticated;

-- Reprise des clientes déjà présentes dans les rendez-vous existants
insert into public.clients (last_name, first_name, phone, email, key_last, key_first, phone_digits)
select distinct on (k1, k2, k3) last_name, first_name, phone, email, k1, k2, k3
from (
  select last_name, first_name, phone, email, created_at,
         lower(regexp_replace(trim(last_name),  '\s+', ' ', 'g')) as k1,
         lower(regexp_replace(trim(first_name), '\s+', ' ', 'g')) as k2,
         regexp_replace(phone, '\D', '', 'g') as k3
  from public.appointments
) t
order by k1, k2, k3, created_at desc
on conflict do nothing;
