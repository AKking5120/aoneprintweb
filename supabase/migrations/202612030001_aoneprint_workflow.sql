create function public.aoneprint_workflow(
  storage_secret text, record_key text, expected_revision integer,
  next_value jsonb, operation_scope text, actor_id text, files jsonb default '[]'::jsonb
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  changed integer;
  account jsonb;
  item jsonb;
begin
  if storage_secret is null or length(storage_secret) <> 64 or not exists (
    select 1 from aoneprint_private.config where singleton
    and storage_secret_hash = encode(sha256(convert_to(storage_secret, 'UTF8')), 'hex')
  ) then raise exception 'Invalid storage credentials' using errcode = '42501'; end if;

  if operation_scope is null or operation_scope not in ('guest','customer','enquiries','quotes','orders','payments','catalog','team','settings','refunds')
    or actor_id is null or record_key is null or next_value is null then
    raise exception 'Invalid operation' using errcode = '42501';
  end if;
  if actor_id not in ('owner', 'customer') then
    select value into account from aoneprint_private.objects where key = 'team/' || actor_id;
    if operation_scope not in ('enquiries','quotes','orders','payments','catalog')
      or account is null or account->>'active' is distinct from 'true'
      or not coalesce((account->'permissions') ? operation_scope, false) then
      raise exception 'Permission denied' using errcode = '42501';
    end if;
  elsif actor_id = 'customer' and operation_scope not in ('guest','customer') then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  if operation_scope = 'team' and record_key !~ '^team/[a-z0-9_-]+$'
    or operation_scope = 'catalog' and record_key !~ '^products/[a-z0-9-]+$'
    or operation_scope = 'settings' and record_key <> 'workflow-settings'
    or operation_scope not in ('team','catalog','settings') and record_key !~ '^work/[0-9a-f-]{36}$'
    or operation_scope = 'guest' and expected_revision <> 0 then
    raise exception 'Invalid record scope' using errcode = '42501';
  end if;

  if expected_revision = 0 then
    insert into aoneprint_private.objects(key,value)
    values(record_key, jsonb_set(next_value, '{revision}', '1'::jsonb))
    on conflict (key) do update set value = excluded.value
    where operation_scope = 'catalog' and not (aoneprint_private.objects.value ? 'revision');
  else
    update aoneprint_private.objects
    set value = jsonb_set(next_value, '{revision}', to_jsonb(expected_revision + 1))
    where key = record_key and (value->>'revision')::integer = expected_revision;
  end if;
  get diagnostics changed = row_count;
  if changed = 0 then return false; end if;
  for item in select value from jsonb_array_elements(files) loop
    if operation_scope = 'catalog' then
      if item->>'delete' = 'true' then
        delete from aoneprint_private.objects where key = 'photos/' || split_part(record_key,'/',2);
      elsif (item->>'mime') in ('image/jpeg','image/png','image/webp') and length(item->>'data') <= 1400000 then
        insert into aoneprint_private.objects(key,value,content_type)
        values('photos/' || split_part(record_key,'/',2), item->'data', item->>'mime')
        on conflict (key) do update set value = excluded.value, content_type = excluded.content_type;
      else
        raise exception 'Invalid product photo';
      end if;
      continue;
    end if;
    if record_key !~ '^work/[0-9a-f-]{36}$'
      or (item->>'id') !~ '^[0-9a-f-]{36}$'
      or (item->>'mime') not in ('application/pdf','image/jpeg','image/png','image/webp')
      or length(item->>'data') > 1400000 then raise exception 'Invalid attachment'; end if;
    insert into aoneprint_private.objects(key,value,content_type)
    values('workfile/' || split_part(record_key,'/',2) || '/' || (item->>'id'),
      item, 'application/json');
  end loop;
  return true;
end;
$$;
revoke all on function public.aoneprint_workflow(text,text,integer,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.aoneprint_workflow(text,text,integer,jsonb,text,text,jsonb) to anon;
