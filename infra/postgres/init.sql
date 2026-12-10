-- Create separate database for Keycloak IAM
CREATE DATABASE keycloak;

-- Extensions for DreamERP
\c dreamerp;
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Non-superuser application role so PostgreSQL RLS policies are enforced
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'dreamerp_app') THEN
    CREATE ROLE dreamerp_app NOLOGIN;
  END IF;
END
$$;
