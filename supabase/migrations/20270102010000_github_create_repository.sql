-- A new repository asked for with the sign-in under way: {name, private, requestedAt}.
-- Creating one needs the person's own GitHub token, which only exists while they sign in.
-- Like the other auth_* columns, browsers can't read it.
alter table public.github_connections
  add column auth_create jsonb check (jsonb_typeof(auth_create) = 'object');
