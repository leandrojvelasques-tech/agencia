alter table public.events add column slug_history text[] not null default '{}';

create function public.keep_event_slug_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.slug_history := old.slug_history;
    if new.slug is not distinct from old.slug then return new; end if;
    new.slug_history := array_remove(array_append(old.slug_history, old.slug), new.slug);
  else
    new.slug_history := '{}';
  end if;
  if new.slug is null or new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'El enlace debe contener letras, números y guiones.';
  end if;
  if exists (select 1 from public.events e where e.id <> new.id and
     (new.slug = any(e.slug_history) or new.slug = e.private_link_token::text)) then
    raise exception 'Ese enlace ya pertenece a otro evento. Elegí otro nombre.';
  end if;
  return new;
end;
$$;
create trigger keep_event_slug_history before insert or update of slug,slug_history
on public.events for each row execute function public.keep_event_slug_history();
notify pgrst, 'reload schema';
