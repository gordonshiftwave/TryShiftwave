CREATE TABLE locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  street TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  zip TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  qualified INTEGER NOT NULL DEFAULT 0,
  public_facing INTEGER NOT NULL DEFAULT 0,
  demo_consent INTEGER NOT NULL DEFAULT 0,
  visit_model TEXT NOT NULL DEFAULT 'none',
  lat REAL,
  lng REAL,
  notes TEXT NOT NULL DEFAULT '',
  contact_owner TEXT NOT NULL DEFAULT '',
  reached_out TEXT NOT NULL DEFAULT '',
  onboarded TEXT NOT NULL DEFAULT '',
  membership TEXT NOT NULL DEFAULT '',
  lead_source TEXT NOT NULL DEFAULT '',
  pro TEXT NOT NULL DEFAULT '',
  sheet_demo TEXT NOT NULL DEFAULT '',
  source_tab TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE editors (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE INDEX locations_name ON locations (name);
