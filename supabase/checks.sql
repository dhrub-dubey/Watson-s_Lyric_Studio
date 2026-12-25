begin;
insert into auth.users (id,aud,role) values ('00000000-0000-4000-8000-111111111111','authenticated','authenticated');
insert into auth.sessions (user_id,id) values ('00000000-0000-4000-8000-111111111111','00000000-0000-4000-8000-222222222222');
set local role service_role;
do $$
declare u uuid:='00000000-0000-4000-8000-111111111111'; s uuid:='00000000-0000-4000-8000-222222222222'; j jsonb;
begin
 for i in 1..2 loop
 j:=public.studio_access(u,'font',repeat('a',64),s);
 if jsonb_array_length(j->'fonts')<>1 then raise exception 'font'; end if;
 end loop;
 for i in 1..5 loop
 j:=public.studio_access(u,'reserve',null,s);
 if j->>'ticket' is null then raise exception 'missing ticket';end if;
 perform public.studio_access(u,'finish',j->>'ticket',s);
 end loop;
 if public.studio_access(u,'reserve',null,s)->>'error' is null then raise exception 'quota';end if;
 if public.studio_access(u,'account',null,s)->>'used'<>'5' then raise exception 'usage';end if;
end $$;
rollback;
