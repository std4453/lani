BEGIN;

ALTER TABLE jellyfin_folders ADD COLUMN display_id integer;

-- 按原主键顺序分配展示编号，作品关联仍然使用原主键。
WITH numbered AS (
  SELECT id, row_number() OVER (ORDER BY id) AS number FROM jellyfin_folders
)
UPDATE jellyfin_folders SET display_id = numbered.number
FROM numbered WHERE jellyfin_folders.id = numbered.id;

CREATE SEQUENCE jellyfin_folders_display_id_seq AS integer OWNED BY jellyfin_folders.display_id;
SELECT setval('jellyfin_folders_display_id_seq', COALESCE(MAX(display_id), 0) + 1, false)
FROM jellyfin_folders;
ALTER TABLE jellyfin_folders
  ALTER COLUMN display_id SET NOT NULL,
  ALTER COLUMN display_id SET DEFAULT nextval('jellyfin_folders_display_id_seq');
CREATE UNIQUE INDEX jellyfin_folders_display_id_key ON jellyfin_folders(display_id);
COMMENT ON COLUMN jellyfin_folders.display_id IS '@omit create,update';

COMMIT;
