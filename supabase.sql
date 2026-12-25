create table if not exists rooms (
  id text primary key,
  host_id text not null,
  host_seen_at bigint not null,
  players jsonb not null,
  game_id text,
  state_public jsonb,
  scores jsonb not null default '{}'::jsonb,
  starter_id text,
  banned jsonb not null default '{}'::jsonb,
  updated_at bigint not null
);

alter table rooms add column if not exists scores jsonb not null default '{}'::jsonb;
alter table rooms add column if not exists starter_id text;
alter table rooms add column if not exists banned jsonb not null default '{}'::jsonb;

create table if not exists room_private (
  room_id text not null references rooms(id) on delete cascade,
  player_id text not null,
  data jsonb not null,
  primary key (room_id, player_id)
);

create table if not exists room_secrets (
  room_id text primary key references rooms(id) on delete cascade,
  data jsonb not null
);

create table if not exists room_intents (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references rooms(id) on delete cascade,
  player_id text not null,
  action jsonb not null,
  at bigint not null
);

alter table rooms enable row level security;
alter table room_private enable row level security;
alter table room_secrets enable row level security;
alter table room_intents enable row level security;

create extension if not exists pgcrypto;

create table if not exists site_secret (
  id integer primary key default 1 check (id = 1),
  password_hash text not null
);

alter table site_secret enable row level security;
revoke all on table site_secret from public, anon, authenticated;

create or replace function public.create_room(
  p_id text,
  p_password text,
  p_host_seen_at bigint,
  p_players jsonb,
  p_updated_at bigint,
  p_scores jsonb default '{}'::jsonb,
  p_starter_id text default null
) returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  stored text;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select password_hash into stored from site_secret where id = 1;
  if stored is null or extensions.crypt(p_password, stored) is distinct from stored then
    raise exception 'wrong password';
  end if;
  insert into rooms (id, host_id, host_seen_at, players, game_id, state_public, scores, starter_id, updated_at)
  values (p_id, auth.uid()::text, p_host_seen_at, p_players, null, null, coalesce(p_scores, '{}'::jsonb), p_starter_id, p_updated_at);
end;
$$;

drop function if exists public.create_room(text, text, bigint, jsonb, bigint);
revoke all on function public.create_room(text, text, bigint, jsonb, bigint, jsonb, text) from public;
grant execute on function public.create_room(text, text, bigint, jsonb, bigint, jsonb, text) to authenticated;

create policy rooms_read on rooms for select to authenticated using (true);
create policy rooms_update on rooms for update to authenticated
  using (true)
  with check (players ? auth.uid()::text);

create policy private_read on room_private for select to authenticated using (
  player_id = auth.uid()::text
  or exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);
create policy private_write on room_private for insert to authenticated with check (
  exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);
create policy private_update on room_private for update to authenticated using (
  exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);

create policy secrets_read on room_secrets for select to authenticated using (
  exists (
    select 1 from rooms
    where rooms.id = room_id
      and (
        rooms.host_id = auth.uid()::text
        or (
          rooms.players ? auth.uid()::text
          and (extract(epoch from now()) * 1000) > rooms.host_seen_at + 20000
        )
      )
  )
);
create policy secrets_write on room_secrets for insert to authenticated with check (
  exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);
create policy secrets_update on room_secrets for update to authenticated using (
  exists (
    select 1 from rooms
    where rooms.id = room_id
      and (
        rooms.host_id = auth.uid()::text
        or (
          rooms.players ? auth.uid()::text
          and (extract(epoch from now()) * 1000) > rooms.host_seen_at + 20000
        )
      )
  )
);

create policy intents_read on room_intents for select to authenticated using (
  exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);
create policy intents_insert on room_intents for insert to authenticated with check (
  player_id = auth.uid()::text
);
create policy intents_delete on room_intents for delete to authenticated using (
  exists (select 1 from rooms where rooms.id = room_id and rooms.host_id = auth.uid()::text)
);

grant select, update, delete on rooms to authenticated;
grant select, insert, update, delete on room_private, room_secrets, room_intents to authenticated;
revoke insert on rooms from authenticated, anon, public;

alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table room_private;
alter publication supabase_realtime add table room_secrets;
alter publication supabase_realtime add table room_intents;
