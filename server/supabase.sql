-- Dustline's score database. Paste all of this into Supabase's SQL Editor and press Run. Running it again is safe.
-- The tables sit in a private schema that Supabase's web interface does not show. Only the functions at the end can be called,
-- and only with the project's secret key, which lives in Vercel and never in the game.
create schema if not exists dustline;
create table if not exists dustline.players (id text primary key, name text not null, key text not null, made timestamptz not null default now());
create table if not exists dustline.groups (code text primary key, name text not null, made timestamptz not null default now());
create table if not exists dustline.members (code text references dustline.groups on delete cascade, player text references dustline.players on delete cascade, joined timestamptz not null default now(), primary key (code, player));
create index if not exists members_player on dustline.members (player);
create table if not exists dustline.times (rules int, stage text, preset text, player text references dustline.players on delete cascade, t numeric(8,3) not null, car int not null, tune int not null, splits jsonb not null, ghost text not null, at timestamptz not null default now(), primary key (rules, stage, preset, player));
create index if not exists times_player on dustline.times (player);
create table if not exists dustline.drifts (rules int, stage text, preset text, player text references dustline.players on delete cascade, points int not null, car int not null, tune int not null, at timestamptz not null default now(), primary key (rules, stage, preset, player));
create index if not exists drifts_player on dustline.drifts (player);
-- A car is a built-in one by number, or one from the content table by name.
alter table dustline.times alter column car type text using car::text; alter table dustline.drifts alter column car type text using car::text;
-- Roads and cars added without a new version of the game. hidden: things only the server needs. rev goes up with every change.
create table if not exists dustline.content (kind text check (kind in ('road', 'car')), id text check (id ~ '^[a-z][a-z0-9]{1,23}$'), rev int not null default 1, live boolean not null default true, data jsonb not null, hidden jsonb, changed timestamptz not null default now(), primary key (kind, id));
create table if not exists dustline.limits (what text primary key, n int not null, ends timestamptz not null);
-- Signing in with Google. google is a one-way scramble of the account number; no name, email or picture is kept.
create table if not exists dustline.accounts (google text primary key, player text not null unique references dustline.players on delete cascade, made timestamptz not null default now());
-- One key for each signed-in device, scrambled. progress: a player's own saved pieces; a higher rank replaces a lower one.
create table if not exists dustline.devices (player text references dustline.players on delete cascade, key text not null, made timestamptz not null default now(), primary key (player, key));
create table if not exists dustline.progress (player text references dustline.players on delete cascade, piece text, rank numeric not null, data jsonb not null, changed timestamptz not null default now(), primary key (player, piece));
-- A sign-in on its way from the phone's browser back to the app: used once, within minutes.
create table if not exists dustline.tickets (ticket text primary key, google text not null, challenge text not null, ends timestamptz not null);
alter table dustline.accounts enable row level security; alter table dustline.devices enable row level security; alter table dustline.progress enable row level security; alter table dustline.tickets enable row level security;
alter table dustline.players enable row level security; alter table dustline.groups enable row level security; alter table dustline.members enable row level security;
alter table dustline.times enable row level security; alter table dustline.drifts enable row level security; alter table dustline.limits enable row level security; alter table dustline.content enable row level security;

-- Counts a try and says how many there have been in this period. Old counts are cleared on the way.
create or replace function public.dustline_count(p_what text, p_seconds int) returns jsonb language plpgsql set search_path = '' as $$
declare v int; begin
  delete from dustline.limits where ends < now() and what <> p_what;
  insert into dustline.limits as l values (p_what, 1, now() + make_interval(secs => p_seconds)) on conflict (what) do update set n = case when l.ends < now() then 1 else l.n + 1 end, ends = case when l.ends < now() then excluded.ends else l.ends end returning n into v; return to_jsonb(v);
end $$;
create or replace function public.dustline_player(p_id text) returns jsonb language sql stable set search_path = '' as $$ select to_jsonb(q) from (select name, key, (select coalesce(jsonb_agg(d.key), '[]') from dustline.devices d where d.player = p.id) as keys, exists (select 1 from dustline.accounts a where a.player = p.id) as google from dustline.players p where p.id = p_id) q $$;
create or replace function public.dustline_start(p_id text, p_name text, p_key text) returns jsonb language sql set search_path = '' as $$ insert into dustline.players (id, name, key) values (p_id, p_name, p_key) returning to_jsonb(id) $$;
create or replace function public.dustline_rename(p_id text, p_name text) returns jsonb language sql set search_path = '' as $$ update dustline.players set name = p_name where id = p_id returning to_jsonb(name) $$;
-- No two players may have the same name. Capitals, spaces and the marks . _ ' - do not make a name different. Names are looked at one
-- at a time, so two people asking for the same one at once cannot both get it. Players who already shared a name keep it until they change it.
create or replace function dustline.fold(p text) returns text language sql immutable set search_path = '' as $$ select lower(regexp_replace(normalize(p, NFKC), '[ ._''-]', '', 'g')) $$;
create index if not exists players_fold on dustline.players (dustline.fold(name));
create or replace function public.dustline_begin(p_id text, p_name text, p_key text) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('name ' || dustline.fold(p_name), 0));
  if exists (select 1 from dustline.players where dustline.fold(name) = dustline.fold(p_name)) then return '"taken"'; end if;
  insert into dustline.players (id, name, key) values (p_id, p_name, p_key); return '"ok"';
end $$;
create or replace function public.dustline_call(p_id text, p_name text) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('name ' || dustline.fold(p_name), 0));
  if exists (select 1 from dustline.players where dustline.fold(name) = dustline.fold(p_name) and id <> p_id) then return '"taken"'; end if;
  update dustline.players set name = p_name where id = p_id; return '"ok"';
end $$;
create or replace function public.dustline_groups(p_id text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', g.code, 'name', g.name, 'count', (select count(*) from dustline.members c where c.code = g.code)) order by m.joined, g.code), '[]') from dustline.members m join dustline.groups g using (code) where m.player = p_id $$;
-- Joining locks the player, then the group, so two people cannot take the last place at once.
create or replace function public.dustline_join(p_id text, p_code text, p_room int, p_groups int) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from dustline.players where id = p_id for update; if not found then return '"player"'; end if;
  perform 1 from dustline.groups where code = p_code for update; if not found then return '"group"'; end if;
  if exists (select 1 from dustline.members where code = p_code and player = p_id) then return '"ok"'; end if;
  if (select count(*) from dustline.members where player = p_id) >= p_groups then return '"too many groups"'; end if;
  if (select count(*) from dustline.members where code = p_code) >= p_room then return '"full"'; end if;
  insert into dustline.members (code, player) values (p_code, p_id); return '"ok"';
end $$;
create or replace function public.dustline_make(p_id text, p_code text, p_name text, p_groups int) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb; begin
  insert into dustline.groups (code, name) values (p_code, p_name) on conflict do nothing; if not found then return '"taken"'; end if;
  v := public.dustline_join(p_id, p_code, 1, p_groups); if v <> '"ok"' then delete from dustline.groups where code = p_code; end if; return v;
end $$;
create or replace function public.dustline_leave(p_id text, p_code text) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from dustline.groups where code = p_code for update; delete from dustline.members where code = p_code and player = p_id;
  delete from dustline.groups g where g.code = p_code and not exists (select 1 from dustline.members m where m.code = p_code); return '"ok"';
end $$;
create or replace function public.dustline_forget(p_id text) returns jsonb language plpgsql set search_path = '' as $$
declare c text; begin
  for c in select code from dustline.members where player = p_id order by code loop perform public.dustline_leave(p_id, c); end loop; delete from dustline.players where id = p_id; return '"ok"';
end $$;
-- Keeps a run only where it is better, and answers with the player's best.
drop function if exists public.dustline_run(text, int, text, text, numeric, int, int, int, jsonb, text);
create or replace function dustline.car(p text) returns jsonb language sql immutable set search_path = '' as $$ select case when p ~ '^[0-9]+$' then to_jsonb(p::int) else to_jsonb(p) end $$;
create or replace function public.dustline_run(p_id text, p_rules int, p_stage text, p_preset text, p_t numeric, p_points int, p_car text, p_tune int, p_splits jsonb, p_ghost text) returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into dustline.times as o values (p_rules, p_stage, p_preset, p_id, p_t, p_car, p_tune, p_splits, p_ghost, now()) on conflict (rules, stage, preset, player) do update set t = excluded.t, car = excluded.car, tune = excluded.tune, splits = excluded.splits, ghost = excluded.ghost, at = excluded.at where excluded.t < o.t;
  if p_points > 0 then insert into dustline.drifts as o values (p_rules, p_stage, p_preset, p_id, p_points, p_car, p_tune, now()) on conflict (rules, stage, preset, player) do update set points = excluded.points, car = excluded.car, tune = excluded.tune, at = excluded.at where excluded.points > o.points; end if;
  return jsonb_build_object('t', (select t from dustline.times where rules = p_rules and stage = p_stage and preset = p_preset and player = p_id), 'points', coalesce((select points from dustline.drifts where rules = p_rules and stage = p_stage and preset = p_preset and player = p_id), 0));
end $$;
-- Null when the one asking is not in the group.
create or replace function public.dustline_board(p_id text, p_code text, p_rules int, p_stage text, p_preset text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('count', (select count(*) from dustline.members where code = p_code),
    'times', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 't', o.t, 'car', dustline.car(o.car), 'tune', o.tune) order by o.t, o.at, p.id) from dustline.members m join dustline.players p on p.id = m.player join dustline.times o on o.player = p.id and o.rules = p_rules and o.stage = p_stage and o.preset = p_preset where m.code = p_code), '[]'),
    'drifts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'points', o.points, 'car', dustline.car(o.car), 'tune', o.tune) order by o.points desc, o.at, p.id) from dustline.members m join dustline.players p on p.id = m.player join dustline.drifts o on o.player = p.id and o.rules = p_rules and o.stage = p_stage and o.preset = p_preset where m.code = p_code), '[]'))
  where exists (select 1 from dustline.members where code = p_code and player = p_id) $$;
-- Null unless both are in the group and the run exists.
create or replace function public.dustline_ghost(p_id text, p_code text, p_player text, p_rules int, p_stage text, p_preset text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('t', o.t, 'car', dustline.car(o.car), 'tune', o.tune, 'splits', o.splits, 'g', o.ghost) from dustline.times o where o.rules = p_rules and o.stage = p_stage and o.preset = p_preset and o.player = p_player
    and exists (select 1 from dustline.members where code = p_code and player = p_id) and exists (select 1 from dustline.members where code = p_code and player = p_player) $$;

-- Signs a device in. p_old: the nickname player already on this device, if any. It becomes the account's player, or is folded into the
-- one the account already has: better times and points win and groups come along. p_id and p_name are used only for a brand new player.
create or replace function public.dustline_login(p_google text, p_old text, p_id text, p_name text, p_key text, p_groups int) returns jsonb language plpgsql set search_path = '' as $$
declare v text; o text := p_old; c text; begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_google, 0));
  if o is not null and (not exists (select 1 from dustline.players where id = o) or exists (select 1 from dustline.accounts where player = o)) then o := null; end if; -- somebody else's account is never touched
  select player into v from dustline.accounts where google = p_google;
  if v is null then
    if o is null then c := p_name; while public.dustline_begin(p_id, c, '-') = '"taken"' loop c := 'Driver ' || floor(random() * 900000 + 100000)::int; end loop; v := p_id; else v := o; update dustline.players set key = '-' where id = o; end if;
    insert into dustline.accounts (google, player) values (p_google, v);
  elsif o is not null then
    insert into dustline.times as n select rules, stage, preset, v, t, car, tune, splits, ghost, at from dustline.times where player = o on conflict (rules, stage, preset, player) do update set t = excluded.t, car = excluded.car, tune = excluded.tune, splits = excluded.splits, ghost = excluded.ghost, at = excluded.at where excluded.t < n.t;
    insert into dustline.drifts as n select rules, stage, preset, v, points, car, tune, at from dustline.drifts where player = o on conflict (rules, stage, preset, player) do update set points = excluded.points, car = excluded.car, tune = excluded.tune, at = excluded.at where excluded.points > n.points;
    for c in select code from dustline.members where player = o order by joined, code loop
      if not exists (select 1 from dustline.members where code = c and player = v) and (select count(*) from dustline.members where player = v) < p_groups then update dustline.members set player = v where code = c and player = o; end if;
    end loop; perform public.dustline_forget(o);
  end if;
  insert into dustline.devices (player, key) values (v, p_key); delete from dustline.devices where player = v and key in (select key from dustline.devices where player = v order by made desc, key offset 20);
  return (select jsonb_build_object('id', id, 'name', name) from dustline.players where id = v);
end $$;
create or replace function public.dustline_logout(p_id text, p_key text) returns jsonb language sql set search_path = '' as $$ delete from dustline.devices where player = p_id and key = p_key; select '"ok"'::jsonb $$;
create or replace function public.dustline_ticket(p_ticket text, p_google text, p_challenge text, p_seconds int) returns jsonb language sql set search_path = '' as $$ delete from dustline.tickets where ends < now(); insert into dustline.tickets values (p_ticket, p_google, p_challenge, now() + make_interval(secs => p_seconds)) returning '"ok"'::jsonb $$;
create or replace function public.dustline_redeem(p_ticket text) returns jsonb language sql set search_path = '' as $$ delete from dustline.tickets where ticket = p_ticket and ends > now() returning jsonb_build_object('google', google, 'challenge', challenge) $$;
create or replace function public.dustline_keep(p_id text, p_piece text, p_rank numeric, p_data jsonb) returns jsonb language sql set search_path = '' as $$
  insert into dustline.progress as o values (p_id, p_piece, p_rank, p_data, now()) on conflict (player, piece) do update set rank = excluded.rank, data = excluded.data, changed = excluded.changed where excluded.rank > o.rank; select '"ok"'::jsonb $$;
create or replace function public.dustline_kept(p_id text) returns jsonb language sql stable set search_path = '' as $$ select coalesce(jsonb_object_agg(piece, rank), '{}') from dustline.progress where player = p_id $$;
create or replace function public.dustline_fetch(p_id text, p_pieces jsonb) returns jsonb language sql stable set search_path = '' as $$ select coalesce(jsonb_object_agg(piece, data), '{}') from dustline.progress where player = p_id and p_pieces ? piece $$;

-- Roads and cars: what exists, one piece, and adding or taking down. The same data again does not count as a change.
create or replace function public.dustline_content() returns jsonb language sql stable set search_path = '' as $$ select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'rev', rev) order by kind, changed, id), '[]') from dustline.content where live $$;
create or replace function public.dustline_piece(p_kind text, p_piece text) returns jsonb language sql stable set search_path = '' as $$ select jsonb_build_object('kind', kind, 'id', id, 'rev', rev, 'live', live, 'data', data, 'solids', hidden) from dustline.content where kind = p_kind and id = p_piece $$;
create or replace function public.dustline_publish(p_kind text, p_piece text, p_data jsonb, p_hidden jsonb) returns jsonb language sql set search_path = '' as $$
  insert into dustline.content as c (kind, id, data, hidden) values (p_kind, p_piece, p_data, p_hidden) on conflict (kind, id) do update set rev = case when c.data = excluded.data and c.hidden is not distinct from excluded.hidden then c.rev else c.rev + 1 end, data = excluded.data, hidden = excluded.hidden, live = true, changed = now() returning to_jsonb(rev) $$;
create or replace function public.dustline_hide(p_kind text, p_piece text) returns jsonb language sql set search_path = '' as $$ update dustline.content set live = false, changed = now() where kind = p_kind and id = p_piece returning to_jsonb(id) $$;

-- Who may use this: the server's secret key, and nobody else.
revoke all on schema dustline from public, anon, authenticated; revoke all on all tables in schema dustline from public, anon, authenticated;
grant usage on schema dustline to service_role; grant select, insert, update, delete on all tables in schema dustline to service_role;
revoke all on function dustline.car(text), dustline.fold(text) from public, anon, authenticated; grant execute on function dustline.car(text), dustline.fold(text) to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dustline\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f); end loop; end $$;
notify pgrst, 'reload schema';
