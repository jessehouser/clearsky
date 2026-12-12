"""v=61: migrations, setup flag, PIN hashing and lockout. Run: HUB_DATA_DIR=$(mktemp -d) python -m pytest tests/test_v61_migrate_pin.py
(uses a throwaway DB under HUB_DATA_DIR; never point it at a real install)."""
import os, sqlite3, json, tempfile, importlib
os.environ.setdefault('HUB_DATA_DIR', tempfile.mkdtemp())
os.environ.pop('HUB_DB', None)
from app import config, db, migrate, pin

def test_fresh_db_has_no_setup_flag():
    db.init()
    assert db.conn.execute('PRAGMA user_version').fetchone()[0] == migrate.LATEST
    assert not db.get_setting('setup_complete')

def test_existing_db_marked_complete_and_pin_hashed():
    p = os.path.join(config.DATA_DIR, 'old.db'); c = sqlite3.connect(p)
    c.execute('CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT)'); c.execute("INSERT INTO settings VALUES('pin', ?)", (json.dumps('1234'),)); c.commit(); c.close()
    c = sqlite3.connect(p); c.row_factory = sqlite3.Row
    c.executescript(db.SCHEMA); c.isolation_level = None
    migrate.run(c, True)
    v = dict(c.execute('SELECT key, value FROM settings').fetchall())
    assert json.loads(v['setup_complete']) is True and json.loads(v['pin']).startswith('scrypt$')

def test_pin_lockout():
    db.init(); pin.set_pin('2468')
    assert pin.verify('2468', 'a')
    for _ in range(5): assert not pin.verify('0000', 'b')
    assert pin.locked('b') and not pin.verify('2468', 'b') and pin.verify('2468', 'c')
    pin.set_pin(''); assert not pin.is_set()
