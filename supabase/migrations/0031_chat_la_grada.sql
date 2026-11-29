-- ===========================================================================
-- 0031 · La grada: el chat de la quiniela
-- ===========================================================================
-- Un solo chat para toda la oficina, y no uno por jornada: la conversación
-- no se reparte en sitios que nadie mira. Cada mensaje se apunta solo a la
-- jornada en curso cuando se escribe, así la web puede separar el chat por
-- jornadas y filtrar el de una en concreto.
--
-- Quién: solo quien tiene ficha de participante (o es administrador) lee y
-- escribe. Sin entrar no se ve nada: es una conversación de la oficina, no
-- algo público como la clasificación. Cada uno borra los suyos; el
-- administrador, cualquiera. No se editan: lo dicho, dicho está.
-- ===========================================================================

create table if not exists chat_mensajes (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references players (id) on delete cascade,
  round_id   uuid references rounds (id) on delete set null,
  texto      text not null,
  created_at timestamptz not null default now(),
  constraint chat_texto_largo check (char_length(btrim(texto)) between 1 and 500)
);

create index if not exists chat_mensajes_fecha_idx on chat_mensajes (created_at desc);
create index if not exists chat_mensajes_round_idx on chat_mensajes (round_id, created_at);

comment on table chat_mensajes is
  'La grada: el chat de la quiniela. round_id es la jornada en curso cuando se escribió.';

-- ---------------------------------------------------------------------------
-- Al escribir: la jornada en curso, la hora del servidor y un freno
-- ---------------------------------------------------------------------------
-- La jornada en curso es la abierta, cerrada o en juego de la temporada
-- activa; si no hay ninguna, la última que se jugó. La hora la pone la base,
-- no el navegador, para que nadie cuele un mensaje «del pasado».
create or replace function public.chat_al_escribir()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.created_at := now();
  new.texto := btrim(new.texto);

  select r.id into new.round_id
    from rounds r
    join seasons s on s.id = r.season_id and s.activa
   where r.estado in ('abierta', 'cerrada', 'en_juego')
   order by r.numero desc
   limit 1;
  if new.round_id is null then
    select r.id into new.round_id
      from rounds r
      join seasons s on s.id = r.season_id and s.activa
     where r.estado = 'finalizada'
     order by r.numero desc
     limit 1;
  end if;

  -- Un freno contra el que mantiene pulsado Intro: 10 por minuto.
  if (select count(*) from chat_mensajes
       where player_id = new.player_id and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Demasiados mensajes seguidos: espera un momento.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists chat_al_escribir on chat_mensajes;
create trigger chat_al_escribir
  before insert on chat_mensajes
  for each row execute function public.chat_al_escribir();

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
alter table chat_mensajes enable row level security;

drop policy if exists chat_lee on chat_mensajes;
create policy chat_lee on chat_mensajes for select
  using (public.me() is not null or public.is_admin());

drop policy if exists chat_escribe on chat_mensajes;
create policy chat_escribe on chat_mensajes for insert
  with check (
    player_id = public.me()
    and exists (select 1 from players where id = player_id and activo)
  );

drop policy if exists chat_borra on chat_mensajes;
create policy chat_borra on chat_mensajes for delete
  using (player_id = public.me() or public.is_admin());

revoke all on chat_mensajes from anon;
grant select, insert, delete on chat_mensajes to authenticated;

-- Para que los mensajes lleguen al momento, sin recargar.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and tablename = 'chat_mensajes') then
    alter publication supabase_realtime add table chat_mensajes;
  end if;
end $$;
