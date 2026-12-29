-- updated_at means "last edited". Publishing and unpublishing change only the publishing columns,
-- so they must not move it; otherwise every publish also shows up as a later draft edit.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.published_at is distinct from old.published_at then
    new.updated_at = old.updated_at;
  else
    new.updated_at = now();
  end if;
  return new;
end;
$$;
