-- ===========================================================================
-- 0033 · El meme de la jornada también puede ser un tweet (un post de X)
-- ===========================================================================
-- Igual que TikTok (0024) y YouTube (0029): solo se guarda el número del
-- tweet, y la dirección del visor oficial de X la monta la portada, así que
-- por aquí no se puede colar otra web. Un meme cada vez: la web, al poner
-- uno, vacía los demás.
-- ===========================================================================

alter table seasons add column if not exists meme_tweet_id text;

alter table seasons drop constraint if exists seasons_meme_tweet_forma;
alter table seasons add constraint seasons_meme_tweet_forma
  check (meme_tweet_id is null or meme_tweet_id ~ '^[0-9]{5,25}$');

comment on column seasons.meme_tweet_id is
  'Número del tweet (post de X) que sale como «meme de la jornada» en la portada. NULL = no hay.';
