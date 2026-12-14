-- Atelier 9 – schéma de base de données
-- À exécuter une fois dans Supabase : SQL Editor > New query > Run

create extension if not exists btree_gist;

-- Rendez-vous
create table if not exists public.appointments (
  id          uuid primary key default gen_random_uuid(),
  date        date    not null,
  start_min   integer not null check (start_min >= 0 and start_min < 1440 and start_min % 15 = 0),
  slots       integer not null default 1 check (slots between 1 and 48),
  stylist     text    not null,
  last_name   text    not null,
  first_name  text    not null,
  phone       text    not null,
  email       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Une coiffeuse ne peut pas avoir deux rendez-vous qui se chevauchent
  constraint no_overlap exclude using gist (
    stylist with =,
    date with =,
    int4range(start_min, start_min + slots * 15) with &&
  ) deferrable initially immediate
);

create index if not exists appointments_date_idx on public.appointments (date);

-- Absences : coiffeuses qui ne travaillent pas à une date donnée
create table if not exists public.day_absences (
  date    date not null,
  stylist text not null,
  primary key (date, stylist)
);

-- Mise à jour automatique de updated_at
create or replace function public.touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists appointments_touch on public.appointments;
create trigger appointments_touch before update on public.appointments
for each row execute function public.touch_updated_at();

-- Sécurité : seules les personnes connectées (l'équipe du salon) ont accès
alter table public.appointments enable row level security;
alter table public.day_absences enable row level security;

drop policy if exists "equipe_appointments" on public.appointments;
create policy "equipe_appointments" on public.appointments
  for all to authenticated using (true) with check (true);

drop policy if exists "equipe_absences" on public.day_absences;
create policy "equipe_absences" on public.day_absences
  for all to authenticated using (true) with check (true);

-- Droits d'accès à l'API : uniquement pour les personnes connectées
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.appointments to authenticated;
grant select, insert, update, delete on public.day_absences to authenticated;

-- Photos des coiffeuses (stockage privé, accessible uniquement aux personnes connectées)
insert into storage.buckets (id, name, public)
values ('stylist-photos', 'stylist-photos', false)
on conflict (id) do nothing;

drop policy if exists "equipe_photos" on storage.objects;
create policy "equipe_photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'stylist-photos')
  with check (bucket_id = 'stylist-photos');

-- Prestation (couleur, mèches…) : champ optionnel
alter table public.appointments add column if not exists service text;

-- Fichier clients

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
