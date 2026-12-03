-- Review-only audit for the independently verified production database.
-- No migration, seed, DDL, export or restore is performed by this script.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';
SHOW transaction_read_only;
SELECT current_database() AS database_name, version() AS postgres_version;
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_type = 'BASE TABLE'
  AND table_schema NOT IN ('pg_catalog', 'information_schema')
  AND (table_name ILIKE '%migration%' OR table_name IN ('blog_post', 'blog_draft_request'))
ORDER BY table_schema, table_name;
SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
  AND table_name ILIKE '%migration%'
ORDER BY table_schema, table_name, ordinal_position;
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename IN ('blog_post', 'blog_draft_request')
ORDER BY schemaname, tablename, indexname;
-- After discovering the actual ledger table and columns, read every module's
-- migration names/timestamps and compare with migrations in the installed
-- production and candidate Medusa packages. Do not assume the ledger name.
ROLLBACK;

-- Backup evidence must come from the actual database provider: project/DB
-- identity, latest successful backup time, retention/PITR window, accessible
-- recovery method and a successful isolated restore record. A backup
-- entitlement or a local disposable database test is not restore evidence.
