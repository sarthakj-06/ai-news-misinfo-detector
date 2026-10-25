DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'verity') THEN
    CREATE USER verity WITH PASSWORD 'verity' CREATEDB;
  END IF;
END
$$;

SELECT 'user created or already exists' AS status;

DROP DATABASE IF EXISTS verity;
DROP DATABASE IF EXISTS verity_test;

CREATE DATABASE verity OWNER verity;
CREATE DATABASE verity_test OWNER verity;

GRANT ALL PRIVILEGES ON DATABASE verity TO verity;
GRANT ALL PRIVILEGES ON DATABASE verity_test TO verity;

SELECT datname, datdba::regrole AS owner FROM pg_database WHERE datname IN ('verity', 'verity_test');
