package migrations

const Articles = `
CREATE TABLE IF NOT EXISTS articles (
 id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','awaiting','queued','cancelled','confirmed','deleted')),
 scheduled_ms INTEGER,
 updated_ms INTEGER NOT NULL,
 summary TEXT,
 blocks TEXT,
 CHECK ((status='deleted' AND summary IS NULL AND blocks IS NULL) OR
        (status!='deleted' AND summary IS NOT NULL AND blocks IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS articles_due ON articles(status,scheduled_ms);
CREATE INDEX IF NOT EXISTS articles_updated ON articles(updated_ms DESC,id);`

// Retire the whole local article ID after the first attempt. A new revision
// must never silently bypass a lost reply. This table is created exclusively
// on explicit use of the rehearsal in a disposable workspace.
const ArticleAttempts = `CREATE TABLE IF NOT EXISTS article_attempts (
 article TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot BLOB NOT NULL,
 account TEXT NOT NULL, cms TEXT NOT NULL, site TEXT NOT NULL, site_key TEXT NOT NULL,
 provider_id TEXT, state TEXT NOT NULL CHECK(state IN ('held','scheduled')),
 UNIQUE(cms,site_key,provider_id)
)`
