create schema if not exists aoneprint_private;
revoke all on schema aoneprint_private from public, anon, authenticated;

create table aoneprint_private.objects (
  key text primary key check (length(key) between 1 and 150),
  value jsonb not null,
  content_type text not null default 'application/json'
);
create table aoneprint_private.config (
  singleton boolean primary key default true check (singleton),
  storage_secret_hash text not null check (length(storage_secret_hash) = 64)
);
alter table aoneprint_private.objects enable row level security;
alter table aoneprint_private.config enable row level security;

create function public.aoneprint_storage(
  operation text, storage_secret text, object_key text,
  object_value jsonb default null, mime_type text default 'application/json',
  after_key text default '', page_size integer default 25
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
begin
  if storage_secret is null or length(storage_secret) <> 64 or not exists (
    select 1 from aoneprint_private.config
    where singleton and storage_secret_hash = encode(sha256(convert_to(storage_secret, 'UTF8')), 'hex')
  ) then
    raise exception 'Invalid storage credentials' using errcode = '42501';
  end if;
  case operation
    when 'get' then
      select jsonb_build_object('value', o.value, 'content_type', o.content_type)
      into result from aoneprint_private.objects o where o.key = object_key;
    when 'head' then
      select jsonb_build_object('content_type', o.content_type)
      into result from aoneprint_private.objects o where o.key = object_key;
    when 'put' then
      insert into aoneprint_private.objects (key, value, content_type)
      values (object_key, object_value, mime_type)
      on conflict (key) do update set value = excluded.value, content_type = excluded.content_type;
    when 'delete' then
      delete from aoneprint_private.objects o where o.key = object_key;
    when 'list' then
      select coalesce(jsonb_agg(key order by key), '[]'::jsonb) into result
      from (
        select o.key from aoneprint_private.objects o
        where starts_with(o.key, object_key) and o.key > after_key
        order by o.key limit least(greatest(page_size, 1), 100) + 1
      ) as items;
    when 'catalog' then
      select coalesce(jsonb_object_agg(o.key, case when starts_with(o.key, 'photos/')
        then jsonb_build_object('content_type', o.content_type) else o.value end), '{}'::jsonb)
      into result from aoneprint_private.objects o
      where starts_with(o.key, 'photos/') or starts_with(o.key, 'products/');
    else
      raise exception 'Unsupported storage operation';
  end case;
  return result;
end;
$$;
revoke all on function public.aoneprint_storage(text,text,text,jsonb,text,text,integer) from public, anon, authenticated;
grant execute on function public.aoneprint_storage(text,text,text,jsonb,text,text,integer) to anon;
