"""验证媒体库展示编号及已有作品引用。"""
from pathlib import Path
import subprocess
import tempfile

MIGRATIONS = Path(__file__).resolve().parents[1] / 'prisma/migrations'
TARGET = '20261129010000_jellyfin_folder_display_id'


def run(*args):
    result = subprocess.run(args, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr or result.stdout)
    return result.stdout.strip()


with tempfile.TemporaryDirectory(prefix='lani-folders-test-') as directory:
    data = str(Path(directory) / 'data')
    run('initdb', '-D', data, '-A', 'trust', '-U', 'lani_test', '--no-locale')
    run('pg_ctl', '-D', data, '-l', str(Path(directory) / 'postgres.log'),
        '-o', f"-k {directory} -c listen_addresses=''", '-w', 'start')
    try:
        run('createdb', '-h', directory, '-U', 'lani_test', 'folders_test')

        def sql(statement):
            return run('psql', '-X', '-h', directory, '-U', 'lani_test', '-d', 'folders_test',
                       '-v', 'ON_ERROR_STOP=1', '-Atq', '-c', statement)

        for migration in sorted(MIGRATIONS.glob('*/migration.sql')):
            if migration.parent.name < TARGET:
                sql(migration.read_text())
        # 分别从同一旧版结构验证已有目录与空库升级。
        target_sql = (MIGRATIONS / TARGET / 'migration.sql').read_text()
        sql("""INSERT INTO jellyfin_folders(id,name,jellyfin_id,location)
            SELECT n,'folder-'||n,'jf-'||n,'/media/'||n
            FROM unnest(ARRAY[1,2,3,4,3458]) n;
            INSERT INTO seasons(title,jellyfin_folder_id,tags) VALUES ('movie',3458,'{}');""")
        before = sql("SELECT to_jsonb(f) FROM jellyfin_folders f ORDER BY id")
        sql(target_sql)
        assert sql("SELECT to_jsonb(f) - 'display_id' FROM jellyfin_folders f ORDER BY id") == before
        assert sql('SELECT id,display_id FROM jellyfin_folders ORDER BY id') == (
            '1|1\n2|2\n3|3\n4|4\n3458|5')
        assert sql("""SELECT f.id,f.display_id FROM seasons s
            JOIN jellyfin_folders f ON f.id=s.jellyfin_folder_id WHERE s.title='movie'""") == '3458|5'
        assert sql("""INSERT INTO jellyfin_folders(id,name,jellyfin_id,location)
            VALUES (5000,'next','jf-next','/media/next') RETURNING display_id""") == '6'

        sql('CREATE SCHEMA empty_library; CREATE TABLE empty_library.jellyfin_folders (id integer PRIMARY KEY)')
        sql('SET search_path TO empty_library; ' + target_sql)
        assert sql('INSERT INTO empty_library.jellyfin_folders(id) VALUES (99) RETURNING display_id') == '1'
        print('Jellyfin folder display ID migration checks passed')
    finally:
        run('pg_ctl', '-D', data, '-m', 'immediate', '-w', 'stop')
