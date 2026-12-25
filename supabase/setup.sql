create schema if not exists private;
grant usage on schema private to service_role;
create function private.active_session(uid uuid, sid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from auth.sessions where user_id=uid and id=sid and (not_after is null or not_after>now()))
$$;
revoke all on function private.active_session(uuid,uuid) from public,anon,authenticated;
grant execute on function private.active_session(uuid,uuid) to service_role;
create table public.studio_usage (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users(id) on delete cascade,
 created timestamptz not null default now(),
 font text check (font ~ '^[0-9a-f]{64}$'),
 complete boolean not null default false,
 unique(owner,font)
);
alter table public.studio_usage enable row level security;
revoke all on public.studio_usage from public, anon, authenticated;
grant select,insert,update on public.studio_usage to service_role;
create index on public.studio_usage(created);
create function public.studio_access(uid uuid, action text, fingerprint text default null, job uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n int; ticket uuid; beta constant boolean := true;
begin
 perform pg_advisory_xact_lock(882001);
 if not private.active_session(uid,job) then
   return jsonb_build_object('error','Sign in again.');
 end if;
 select count(*) into n from public.studio_usage where owner=uid and font is null and (complete or created>now()-interval '5 minutes');
 if action='font' then
   if not beta or fingerprint is null then return jsonb_build_object('error','Font purchases are unavailable.'); end if;
   if (select count(*) from public.studio_usage where owner=uid and font is not null)>=100 and not exists(select from public.studio_usage where owner=uid and font=fingerprint) then
     return jsonb_build_object('error','Font test limit reached.');
   end if;
   insert into public.studio_usage(owner,font,complete) values(uid,fingerprint,true) on conflict do nothing;
 elsif action='reserve' then
   if (not beta and n>=2) or
      (select count(*) from public.studio_usage where font is null and created>now()-interval '1 day')>=20 or
      (select count(*) from public.studio_usage where font is null and created>now()-interval '1 hour')>=5 or
      (select count(*) from public.studio_usage where font is null and owner=uid and created>now()-interval '1 day')>=5 then
      return jsonb_build_object('error','Transcription limit reached. Try again later.');
   end if;
   insert into public.studio_usage(owner) values(uid) returning id into ticket;
 elsif action='finish' then
   update public.studio_usage set complete=true where owner=uid and id=fingerprint::uuid and font is null;
   if not found then raise exception 'reservation missing'; end if;
 end if;
 return jsonb_build_object('beta',beta,'used',n,'ticket',ticket,'fonts',coalesce((select jsonb_agg(font) from public.studio_usage where owner=uid and font is not null),'[]'::jsonb));
end $$;
revoke all on function public.studio_access(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.studio_access(uuid,text,text,uuid) to service_role;
