CREATE TABLE batches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  venue TEXT NOT NULL,
  days TEXT NOT NULL,
  starts TEXT NOT NULL,
  ends TEXT NOT NULL CHECK (ends > starts),
  places INTEGER NOT NULL CHECK (places > 0),
  monthly_fee_inr INTEGER NOT NULL CHECK (monthly_fee_inr >= 0),
  ordinal INTEGER NOT NULL UNIQUE
) STRICT;

CREATE TABLE people (
  phone TEXT PRIMARY KEY CHECK (length(phone) = 10 AND phone NOT GLOB '*[^0-9]*'),
  name TEXT
) STRICT;

CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  batch TEXT NOT NULL REFERENCES batches(id),
  phone TEXT NOT NULL REFERENCES people(phone),
  status TEXT NOT NULL CHECK (status IN ('waiting','offered','member','left')),
  joined_at INTEGER NOT NULL,
  member_at INTEGER,
  expires_at INTEGER,
  CHECK ((status = 'offered') = (expires_at IS NOT NULL)),
  CHECK (status <> 'member' OR member_at IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX one_active_entry ON entries(phone,batch) WHERE status <> 'left';
CREATE INDEX queue ON entries(batch,status,id);
CREATE INDEX deadlines ON entries(expires_at) WHERE expires_at IS NOT NULL;

-- A reserved place counts against capacity, including during an accept.
CREATE VIEW occupancy AS
  SELECT batch, count(*) AS used FROM entries
  WHERE status IN ('offered','member') GROUP BY batch;
CREATE TRIGGER capacity_on_join BEFORE INSERT ON entries
WHEN NEW.status IN ('member','offered')
 AND (SELECT used FROM occupancy WHERE batch=NEW.batch) >= (SELECT places FROM batches WHERE id=NEW.batch)
BEGIN SELECT RAISE(ABORT, 'batch_full'); END;
CREATE TRIGGER capacity_on_promotion BEFORE UPDATE OF status ON entries
WHEN OLD.status NOT IN ('member','offered') AND NEW.status IN ('member','offered')
 AND (SELECT used FROM occupancy WHERE batch=NEW.batch) >= (SELECT places FROM batches WHERE id=NEW.batch)
BEGIN SELECT RAISE(ABORT, 'batch_full'); END;
CREATE TRIGGER stable_entry BEFORE UPDATE OF batch,phone,joined_at,id ON entries
BEGIN SELECT RAISE(ABORT, 'entry identity is immutable'); END;

CREATE TABLE payments (
  entry INTEGER NOT NULL REFERENCES entries(id),
  month TEXT NOT NULL,
  paid_at INTEGER NOT NULL,
  PRIMARY KEY (entry, month)
) STRICT;

CREATE TABLE history (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  batch TEXT NOT NULL REFERENCES batches(id),
  phone TEXT NOT NULL REFERENCES people(phone),
  action TEXT NOT NULL,
  result TEXT NOT NULL,
  month TEXT,
  expires_at INTEGER
) STRICT;
CREATE INDEX timeline ON history(phone,id);
CREATE TRIGGER no_history_update BEFORE UPDATE ON history
BEGIN SELECT RAISE(ABORT, 'append-only history'); END;
CREATE TRIGGER no_history_delete BEFORE DELETE ON history
BEGIN SELECT RAISE(ABORT, 'append-only history'); END;

CREATE TABLE clock (id INTEGER PRIMARY KEY CHECK (id=1), last_at INTEGER) STRICT;
INSERT INTO clock VALUES (1, NULL);
PRAGMA user_version = 1;
