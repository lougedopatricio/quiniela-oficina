-- ===========================================================================
-- 0035 · Noticias en la portada
-- ===========================================================================
-- La portada deja de explicar cómo funciona la web y pasa a ser un periódico:
-- el administrador escribe noticias (novedades de la web, la crónica de la
-- jornada, las sorpresas) y salen arriba, la última primero.
--
-- Una noticia sin publicar es un borrador: solo la ve el administrador.
-- La hora de publicación la pone la base al publicarla por primera vez.
-- ===========================================================================

create table if not exists noticias (
  id            uuid primary key default gen_random_uuid(),
  antetitulo    text check (antetitulo is null or char_length(btrim(antetitulo)) between 1 and 40),
  titulo        text not null check (char_length(btrim(titulo)) between 1 and 140),
  cuerpo        text not null default '' check (char_length(cuerpo) <= 20000),
  publicada     boolean not null default false,
  publicada_at  timestamptz,
  autor_id      uuid references players (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists noticias_publicadas_idx on noticias (publicada_at desc) where publicada;

comment on table noticias is
  'Las noticias de la portada. Sin publicar = borrador, solo para el administrador.';

create or replace function public.noticias_al_guardar()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.titulo := btrim(new.titulo);
  new.antetitulo := nullif(btrim(coalesce(new.antetitulo, '')), '');
  if new.publicada and new.publicada_at is null then
    new.publicada_at := now();
  end if;
  if tg_op = 'INSERT' and new.autor_id is null then
    new.autor_id := public.me();
  end if;
  return new;
end;
$$;

drop trigger if exists noticias_al_guardar on noticias;
create trigger noticias_al_guardar
  before insert or update on noticias
  for each row execute function public.noticias_al_guardar();

alter table noticias enable row level security;

drop policy if exists noticias_lee on noticias;
create policy noticias_lee on noticias for select
  using (publicada or public.is_admin());

drop policy if exists noticias_admin on noticias;
create policy noticias_admin on noticias for all
  using (public.is_admin()) with check (public.is_admin());

grant select on noticias to anon;
grant select, insert, update, delete on noticias to authenticated;
