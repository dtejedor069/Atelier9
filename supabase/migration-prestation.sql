-- À exécuter UNE FOIS dans Supabase (SQL Editor) : ajoute le champ « prestation ».
alter table public.appointments add column if not exists service text;
