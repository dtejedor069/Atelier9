-- À exécuter UNE FOIS dans Supabase (SQL Editor) pour activer les photos des coiffeuses.

-- Photos des coiffeuses (stockage privé, accessible uniquement aux personnes connectées)
insert into storage.buckets (id, name, public)
values ('stylist-photos', 'stylist-photos', false)
on conflict (id) do nothing;

drop policy if exists "equipe_photos" on storage.objects;
create policy "equipe_photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'stylist-photos')
  with check (bucket_id = 'stylist-photos');
