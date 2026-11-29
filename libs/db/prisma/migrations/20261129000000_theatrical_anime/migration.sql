BEGIN;
CREATE TYPE season_type AS ENUM ('TV', 'MOVIE');
CREATE TYPE library_type AS ENUM ('SHOWS', 'MOVIES', 'MIXED');
ALTER TYPE episode_type ADD VALUE 'MOVIE';
ALTER TABLE seasons ADD COLUMN season_type season_type NOT NULL DEFAULT 'TV',
  ADD COLUMN current_movie_version_id integer UNIQUE REFERENCES episode_versions(id) ON DELETE SET NULL;
ALTER TABLE jellyfin_folders ADD COLUMN library_type library_type NOT NULL DEFAULT 'SHOWS';
COMMENT ON COLUMN seasons.season_type IS '@omit update';
COMMENT ON COLUMN seasons.current_movie_version_id IS '@omit create,update';
COMMENT ON COLUMN jellyfin_folders.library_type IS '@omit create,update';

DROP FUNCTION seasons_main_episodes(seasons);
DROP FUNCTION seasons_latest_main_episode(seasons, timestamptz);

COMMIT;
