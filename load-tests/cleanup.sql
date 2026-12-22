-- Removes the users of prepare.sql. Their login sessions go with them.
\set ON_ERROR_STOP on
DELETE FROM users WHERE id ~ '^load_[0-9]+$';
