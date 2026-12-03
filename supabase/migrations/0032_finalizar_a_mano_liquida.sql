-- ===========================================================================
-- 0032 · Marcar una jornada como «finalizada» a mano también la liquida
-- ===========================================================================
-- El trigger de 0022 recalcula al cambiar el estado de una jornada, salvo
-- cuando el estado nuevo es 'finalizada'. Esa excepción estaba para no entrar
-- en bucle (recalcular_jornada pone 'finalizada' al liquidar), pero dejaba un
-- agujero: si el administrador pasaba la jornada a «finalizada» a mano desde
-- Redacción → Jornadas, nadie la liquidaba. Se quedaba finalizada SIN
-- ganadores, sin premio y sin su parte del bote.
--
-- Ahora se distingue quién la finaliza: recalcular_jornada pone a la vez
-- `liquidada_at`; a mano, `liquidada_at` no cambia. Solo en ese segundo caso
-- se recalcula, y si le faltan resultados vuelve a «en juego» (no se puede
-- repartir un premio sin saber quién lo ha ganado).
-- ===========================================================================

drop trigger if exists rounds_recalcula_estado on rounds;
create trigger rounds_recalcula_estado
  after update of estado on rounds
  for each row
  when (old.estado is distinct from new.estado
        and (new.estado <> 'finalizada'
             or new.liquidada_at is not distinct from old.liquidada_at))
  execute function public.rounds_recalcula_estado();

-- Las que ya se quedaron así: finalizadas sin liquidar, o con columnas y sin
-- ningún ganador. En orden, porque el bote de cada una depende de las de
-- antes. Las que tengan todos los resultados se liquidan; las que no, vuelven
-- a «en juego».
do $$
declare
  v_id uuid;
begin
  for v_id in
    select r.id
      from rounds r
     where r.estado = 'finalizada'
       and (r.liquidada_at is null
            or (exists (select 1 from bets b where b.round_id = r.id and b.estado = 'confirmada')
                and not exists (select 1 from round_scores s where s.round_id = r.id and s.es_ganador)))
     order by r.season_id, r.numero
  loop
    perform public.recalcular_tras_cambio(v_id);
  end loop;
end $$;
