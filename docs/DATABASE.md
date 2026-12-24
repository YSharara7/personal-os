# Database

Data principles, schema and migration rules.

**Status:** database not chosen, no schema yet.

## Principles

- Each fact has one source of truth. Store derived data only when there is a measured need.
- Let the database enforce its rules: foreign keys, unique constraints, not-null.
- Change the schema only through migrations committed to Git.
- Store timestamps in UTC. Store the time zone too when local time matters.
- Writes that must succeed together share a transaction.
- Back up data before a destructive migration.

## Schema

None yet.
