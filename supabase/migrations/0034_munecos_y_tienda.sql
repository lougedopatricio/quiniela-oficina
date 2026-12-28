-- ===========================================================================
-- 0034 · El muñeco de cada uno, los puntos y la tienda
-- ===========================================================================
-- Cada participante tiene un muñeco que se dibuja en la web (portada, ranking,
-- su expediente). De serie lleva camiseta y pantalón corto negro; lo básico
-- —piel, peinado, color de pelo y de camiseta, barba— se elige gratis, y el
-- resto se compra en la tienda con PUNTOS.
--
-- Los puntos no son dinero ni tienen nada que ver con el bote ni con la caja:
-- se apuntan en su propio libro (`puntos_movimientos`), como la caja apunta
-- euros en `ledger`. De momento los da el administrador; el reparto por
-- jornada y la ruleta vendrán después y escribirán en el mismo libro.
--
-- Quién puede qué:
--   · el muñeco (`players.muneco`) lo cambia cada uno en su ficha, pero un
--     disparador comprueba que solo lleve artículos que ha comprado;
--   · se compra solo con `comprar_articulo()`, que cobra y entrega a la vez;
--   · los puntos y los regalos, solo el administrador.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1 · El catálogo
-- ---------------------------------------------------------------------------
-- Copia de src/lib/tienda.js, que es donde están los dibujos. Un test vigila
-- que los dos digan lo mismo. Volver a pasar esta migración actualiza nombres
-- y precios sin tocar lo que ya se ha comprado.
create table if not exists tienda_articulos (
  id      text primary key,
  hueco   text not null check (hueco in ('cabeza', 'cara', 'torso', 'piernas', 'pies', 'mano', 'espalda')),
  nombre  text not null,
  precio  integer not null check (precio >= 0),
  orden   integer not null default 0,
  activo  boolean not null default true
);

comment on table tienda_articulos is
  'Lo que se vende en la tienda del muñeco. Los dibujos están en la web (src/components/Muneco.jsx).';

insert into tienda_articulos (id, hueco, nombre, precio, orden) values
  ('gorro_lana', 'cabeza', 'Gorro de lana con pompón', 4, 1),
  ('orejas_gato', 'cabeza', 'Orejas de gato', 5, 2),
  ('diadema_flores', 'cabeza', 'Diadema de flores', 6, 3),
  ('gorra_helice', 'cabeza', 'Gorra con hélice', 7, 4),
  ('cono', 'cabeza', 'Cono de obra', 6, 5),
  ('gorro_cocinero', 'cabeza', 'Gorro de cocinero', 8, 6),
  ('gorro_papa_noel', 'cabeza', 'Gorro de Papá Noel', 8, 7),
  ('cuernos_reno', 'cabeza', 'Cuernos de reno', 9, 8),
  ('bombilla', 'cabeza', 'Bombilla de idea', 9, 9),
  ('gorra_quiniela', 'cabeza', 'Gorra de la Quiniela', 10, 10),
  ('nube_lluvia', 'cabeza', 'Nube con lluvia', 10, 11),
  ('chistera', 'cabeza', 'Chistera', 12, 12),
  ('casco_vikingo', 'cabeza', 'Casco vikingo', 14, 13),
  ('cuerno_unicornio', 'cabeza', 'Cuerno de unicornio', 15, 14),
  ('laurel', 'cabeza', 'Corona de laurel', 18, 15),
  ('aureola', 'cabeza', 'Aureola', 20, 16),
  ('corona', 'cabeza', 'Corona de oro', 30, 17),
  ('nariz_payaso', 'cara', 'Nariz de payaso', 3, 18),
  ('gafas_pasta', 'cara', 'Gafas de pasta', 4, 19),
  ('pintura_hincha', 'cara', 'Pintura de hincha', 5, 20),
  ('gafas_sol', 'cara', 'Gafas de sol', 6, 21),
  ('parche_pirata', 'cara', 'Parche de pirata', 7, 22),
  ('gafas_corazon', 'cara', 'Gafas de corazón', 8, 23),
  ('antifaz', 'cara', 'Antifaz', 9, 24),
  ('monoculo', 'cara', 'Monóculo', 12, 25),
  ('marinero', 'torso', 'Camiseta de rayas', 4, 26),
  ('arbitro', 'torso', 'Camiseta de árbitro', 5, 27),
  ('equipacion_15', 'torso', 'Equipación de la Quiniela', 6, 28),
  ('sudadera', 'torso', 'Sudadera con capucha', 7, 29),
  ('chandal_chaqueta', 'torso', 'Chaqueta de chándal', 8, 30),
  ('jersey_rombos', 'torso', 'Jersey de rombos', 8, 31),
  ('hawaiana', 'torso', 'Camisa hawaiana', 9, 32),
  ('jersey_navideno', 'torso', 'Jersey navideño', 10, 33),
  ('bata', 'torso', 'Bata de científico', 11, 34),
  ('traje', 'torso', 'Chaqueta y corbata', 14, 35),
  ('camiseta_bote', 'torso', 'Camiseta dorada del bote', 25, 36),
  ('bermudas_flores', 'piernas', 'Bermudas de flores', 4, 37),
  ('vaqueros', 'piernas', 'Vaqueros', 5, 38),
  ('chandal', 'piernas', 'Pantalón de chándal', 5, 39),
  ('pijama', 'piernas', 'Pantalón de pijama', 6, 40),
  ('traje_pantalon', 'piernas', 'Pantalón de traje', 8, 41),
  ('falda_escocesa', 'piernas', 'Falda escocesa', 9, 42),
  ('mallas_arcoiris', 'piernas', 'Mallas arcoíris', 12, 43),
  ('chanclas', 'pies', 'Chanclas con calcetines', 3, 44),
  ('playeros', 'pies', 'Playeros', 5, 45),
  ('botas_agua', 'pies', 'Botas de agua', 6, 46),
  ('zapatos', 'pies', 'Zapatos de domingo', 7, 47),
  ('botas_futbol', 'pies', 'Botas de fútbol', 8, 48),
  ('zapatillas_conejo', 'pies', 'Zapatillas de conejito', 10, 49),
  ('boleto', 'mano', 'Boleto de la quiniela', 3, 50),
  ('taza_cafe', 'mano', 'Taza de café', 4, 51),
  ('turron', 'mano', 'Tableta de turrón', 5, 52),
  ('balon', 'mano', 'Balón', 6, 53),
  ('megafono', 'mano', 'Megáfono', 9, 54),
  ('copa', 'mano', 'Copa de campeón', 20, 55),
  ('capa', 'espalda', 'Capa de superhéroe', 12, 56),
  ('alas_angel', 'espalda', 'Alas de ángel', 16, 57),
  ('capa_oro', 'espalda', 'Capa dorada', 28, 58)
on conflict (id) do update
  set hueco = excluded.hueco, nombre = excluded.nombre,
      precio = excluded.precio, orden = excluded.orden;

-- ---------------------------------------------------------------------------
-- 2 · Los puntos
-- ---------------------------------------------------------------------------
create table if not exists puntos_movimientos (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references players (id) on delete cascade,
  cantidad    integer not null check (cantidad <> 0),
  motivo      text not null check (char_length(btrim(motivo)) between 1 and 140),
  articulo_id text references tienda_articulos (id),
  created_at  timestamptz not null default now()
);

create index if not exists puntos_movimientos_player_idx on puntos_movimientos (player_id, created_at desc);

comment on table puntos_movimientos is
  'Libro de puntos para la tienda del muñeco. Positivo: se reciben; negativo: se gastan. No es dinero.';

-- Lo que tiene cada uno. Con security_invoker, cada cual ve los suyos y el
-- administrador los de todos (las policies de abajo).
create or replace view v_puntos with (security_invoker = on) as
select p.id as player_id,
       coalesce(sum(m.cantidad), 0)::integer as puntos
from players p
left join puntos_movimientos m on m.player_id = p.id
group by p.id;

-- ---------------------------------------------------------------------------
-- 3 · Lo comprado
-- ---------------------------------------------------------------------------
create table if not exists inventario (
  player_id   uuid not null references players (id) on delete cascade,
  articulo_id text not null references tienda_articulos (id),
  comprado_at timestamptz not null default now(),
  primary key (player_id, articulo_id)
);

comment on table inventario is 'Los artículos de la tienda que tiene cada participante.';

-- ---------------------------------------------------------------------------
-- 4 · El muñeco
-- ---------------------------------------------------------------------------
-- Solo lo que no es de serie: {"pelo": "rizos", "cabeza": "corona", …}.
alter table players add column if not exists muneco jsonb not null default '{}'::jsonb;

comment on column players.muneco is
  'Cómo va vestido el muñeco. Claves gratis: piel, pelo, colorPelo, camiseta, barba. Huecos de la tienda: cabeza, cara, torso, piernas, pies, mano, espalda.';

grant select (muneco) on players to anon, authenticated;

-- Nadie se pone lo que no ha comprado. Desde el editor SQL (sin sesión) no se
-- comprueba nada, igual que en el resto de guardianes.
create or replace function public.players_muneco_valido()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  clave text;
  valor jsonb;
  art   tienda_articulos;
begin
  if tg_op = 'UPDATE' and new.muneco is not distinct from old.muneco then
    return new;
  end if;
  if new.muneco is null then
    new.muneco := '{}'::jsonb;
  end if;
  if jsonb_typeof(new.muneco) <> 'object' or octet_length(new.muneco::text) > 1000 then
    raise exception 'El muñeco no tiene buena forma' using errcode = 'check_violation';
  end if;

  for clave, valor in select key, value from jsonb_each(new.muneco) loop
    if jsonb_typeof(valor) = 'null' then
      continue;
    end if;
    if jsonb_typeof(valor) <> 'string' then
      raise exception 'El muñeco no tiene buena forma (%)', clave using errcode = 'check_violation';
    end if;

    if clave in ('piel', 'pelo', 'colorPelo', 'camiseta', 'barba') then
      if (valor #>> '{}') !~ '^[a-z0-9_]{1,20}$' then
        raise exception 'El muñeco no tiene buena forma (%)', clave using errcode = 'check_violation';
      end if;
    elsif clave in ('cabeza', 'cara', 'torso', 'piernas', 'pies', 'mano', 'espalda') then
      select * into art from tienda_articulos where id = valor #>> '{}';
      if not found or art.hueco <> clave then
        raise exception 'Ese complemento no existe o no va ahí (%)', valor #>> '{}' using errcode = 'check_violation';
      end if;
      if art.precio > 0
         and auth.uid() is not null
         and not exists (select 1 from inventario i where i.player_id = new.id and i.articulo_id = art.id) then
        raise exception 'No tienes «%»: primero hay que comprarlo en la tienda', art.nombre using errcode = 'check_violation';
      end if;
    else
      raise exception 'El muñeco no tiene buena forma (%)', clave using errcode = 'check_violation';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists players_muneco_valido on players;
create trigger players_muneco_valido
  before insert or update of muneco on players
  for each row execute function public.players_muneco_valido();

-- ---------------------------------------------------------------------------
-- 5 · Comprar
-- ---------------------------------------------------------------------------
-- Cobra y entrega a la vez. El bloqueo de la ficha evita que dos compras a
-- la vez gasten los mismos puntos. Devuelve los puntos que quedan.
create or replace function public.comprar_articulo(p_articulo text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  yo    uuid := public.me();
  art   tienda_articulos;
  saldo integer;
begin
  if yo is null then
    raise exception 'Para comprar hace falta tener ficha de participante';
  end if;
  perform 1 from players where id = yo for update;

  select * into art from tienda_articulos where id = p_articulo and activo;
  if not found then
    raise exception 'Eso no está a la venta';
  end if;
  if exists (select 1 from inventario where player_id = yo and articulo_id = art.id) then
    raise exception 'Ya tienes «%»', art.nombre;
  end if;

  select coalesce(sum(cantidad), 0) into saldo from puntos_movimientos where player_id = yo;
  if saldo < art.precio then
    raise exception 'No te llega: «%» cuesta % puntos y tienes %', art.nombre, art.precio, saldo;
  end if;

  insert into inventario (player_id, articulo_id) values (yo, art.id);
  if art.precio > 0 then
    insert into puntos_movimientos (player_id, cantidad, motivo, articulo_id)
    values (yo, -art.precio, 'Compra: ' || art.nombre, art.id);
  end if;
  return saldo - art.precio;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6 · Lo que hace el administrador
-- ---------------------------------------------------------------------------
-- Dar (o quitar, con cantidad negativa) puntos a una persona, o a todos los
-- participantes activos si p_player es NULL. Devuelve a cuántos se dieron.
create or replace function public.admin_dar_puntos(p_player uuid, p_cantidad integer, p_motivo text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Solo el administrador puede dar puntos';
  end if;
  if p_cantidad is null or p_cantidad = 0 or abs(p_cantidad) > 1000 then
    raise exception 'La cantidad tiene que estar entre -1000 y 1000, y no ser 0';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'Pon un motivo: es lo que verá cada uno en su historial';
  end if;

  insert into puntos_movimientos (player_id, cantidad, motivo)
  select p.id, p_cantidad, btrim(p_motivo)
    from players p
   where (p_player is null and p.activo) or p.id = p_player;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'No hay nadie a quien darle puntos';
  end if;
  return n;
end;
$$;

-- Regalar un complemento sin cobrarlo.
create or replace function public.admin_regalar_articulo(p_player uuid, p_articulo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Solo el administrador puede regalar complementos';
  end if;
  if not exists (select 1 from tienda_articulos where id = p_articulo) then
    raise exception 'Ese complemento no existe';
  end if;
  insert into inventario (player_id, articulo_id) values (p_player, p_articulo)
  on conflict do nothing;
end;
$$;

revoke execute on function public.comprar_articulo(text) from public, anon;
grant   execute on function public.comprar_articulo(text) to authenticated;
revoke execute on function public.admin_dar_puntos(uuid, integer, text) from public, anon;
grant   execute on function public.admin_dar_puntos(uuid, integer, text) to authenticated;
revoke execute on function public.admin_regalar_articulo(uuid, text) from public, anon;
grant   execute on function public.admin_regalar_articulo(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7 · Permisos
-- ---------------------------------------------------------------------------
alter table tienda_articulos   enable row level security;
alter table puntos_movimientos enable row level security;
alter table inventario         enable row level security;

-- El catálogo lo ve cualquiera; lo cambia el administrador.
drop policy if exists tienda_lee on tienda_articulos;
create policy tienda_lee on tienda_articulos for select using (true);
drop policy if exists tienda_admin on tienda_articulos;
create policy tienda_admin on tienda_articulos for all
  using (public.is_admin()) with check (public.is_admin());

-- Los puntos y lo comprado: cada uno lo suyo; el administrador, todo. Nadie
-- escribe directamente salvo el administrador: comprar va por la función.
drop policy if exists puntos_lee on puntos_movimientos;
create policy puntos_lee on puntos_movimientos for select
  using (player_id = public.me() or public.is_admin());
drop policy if exists puntos_admin on puntos_movimientos;
create policy puntos_admin on puntos_movimientos for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists inventario_lee on inventario;
create policy inventario_lee on inventario for select
  using (player_id = public.me() or public.is_admin());
drop policy if exists inventario_admin on inventario;
create policy inventario_admin on inventario for all
  using (public.is_admin()) with check (public.is_admin());

revoke all on tienda_articulos, puntos_movimientos, inventario from anon;
grant select on tienda_articulos to anon;
grant select, insert, update, delete on tienda_articulos, puntos_movimientos, inventario to authenticated;
grant select on v_puntos to authenticated;
