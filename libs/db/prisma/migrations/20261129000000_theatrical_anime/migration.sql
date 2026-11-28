BEGIN;
CREATE TYPE anime_type AS ENUM ('TV', 'MOVIE');
CREATE TYPE library_type AS ENUM ('SHOWS', 'MOVIES', 'MIXED');
ALTER TYPE episode_type ADD VALUE 'MOVIE';
ALTER TABLE seasons ADD COLUMN anime_type anime_type NOT NULL DEFAULT 'TV',
  ADD COLUMN published_movie_version_id integer UNIQUE REFERENCES episode_versions(id) ON DELETE SET NULL;
ALTER TABLE jellyfin_folders ADD COLUMN library_type library_type NOT NULL DEFAULT 'SHOWS';
COMMENT ON COLUMN seasons.anime_type IS '@omit update';
COMMENT ON COLUMN seasons.published_movie_version_id IS '@omit create,update';
COMMENT ON COLUMN jellyfin_folders.library_type IS '@omit create,update';

CREATE FUNCTION guard_anime_type() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.anime_type = 'MOVIE' THEN
    NEW.notify_missing := false;
    NEW.notify_publish := false;
  ELSIF TG_OP = 'UPDATE' AND NEW.anime_type <> OLD.anime_type THEN
    RAISE EXCEPTION '创建后不能修改动画类型';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_anime_type BEFORE INSERT OR UPDATE OF anime_type ON seasons
FOR EACH ROW EXECUTE FUNCTION guard_anime_type();

CREATE FUNCTION episodes_is_replaced(e episodes) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT e.current_version_id IS NOT NULL AND s.anime_type = 'MOVIE'
    AND e.current_version_id IS DISTINCT FROM s.published_movie_version_id
  FROM seasons s WHERE s.id = e.season_id
$$;

CREATE OR REPLACE FUNCTION seasons_main_episodes(s seasons) RETURNS SETOF episodes
LANGUAGE sql STABLE AS $$
  SELECT e.* FROM episodes e WHERE e.season_id = s.id AND e.episode_type::text IN ('EPISODE', 'MOVIE')
  ORDER BY coalesce(e.bangumi_sort, e.episode_number, e.index), e.id
$$;
CREATE OR REPLACE FUNCTION seasons_latest_main_episode(s seasons, at_time timestamptz) RETURNS episodes
LANGUAGE sql STABLE AS $$
  SELECT e FROM episodes e WHERE e.season_id = s.id AND e.episode_type::text IN ('EPISODE', 'MOVIE') AND e.air_time <= at_time
  ORDER BY coalesce(e.bangumi_sort, e.episode_number, e.index) DESC NULLS LAST, e.id DESC LIMIT 1
$$;

COMMIT;
