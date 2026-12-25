create table public.studio_invite_managers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.studio_invite_managers enable row level security;
revoke all on public.studio_invite_managers from anon, authenticated, public;
grant select on public.studio_invite_managers to service_role;
-- Only run on the initial single-owner project. Never promote future signups automatically.
do $$
begin
 if (select count(*) from auth.users) <> 1 or (select count(email_confirmed_at) from auth.users) <> 1 then
   raise exception 'Select the verified owner manually';
 end if;
 insert into public.studio_invite_managers select id from auth.users where email_confirmed_at is not null;
end $$;
