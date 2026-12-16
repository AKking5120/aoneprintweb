-- Aggregate counts only. No sessions, IPs or customer details.
create table if not exists aoneprint_private.metrics (
  kind text not null, label text not null, hits bigint not null default 1,
  primary key(kind,label)
);
create or replace function public.aoneprint_metrics(storage_secret text, event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare report jsonb;
begin
  perform public.aoneprint_storage('head',storage_secret,'settings');
  if event is not null then
    insert into aoneprint_private.metrics as m(kind,label)
      select key,value from jsonb_each_text(event)
      where key in ('pages','topics','words','missing','hits','misses') and length(value) between 1 and 120
      order by key
      on conflict(kind,label) do update set hits=m.hits+1;
    return 'true'::jsonb;
  end if;
  with ranked as (
    select *,row_number() over(partition by kind order by hits desc,label) as rn
    from aoneprint_private.metrics
  ), totals as (
    select kind, sum(hits) as n,jsonb_agg(jsonb_build_array(label,hits) order by rn) filter(where rn<=10) as top
    from ranked group by kind
  )
  select coalesce(jsonb_object_agg(kind,case when kind in ('hits','misses') then to_jsonb(n) else top end),'{}'::jsonb)
    || jsonb_build_object('views',coalesce(sum(n) filter(where kind='pages'),0)) into report from totals;
  return report;
end $$;
revoke all on function public.aoneprint_metrics(text,jsonb) from public,anon,authenticated;
grant execute on function public.aoneprint_metrics(text,jsonb) to anon;
