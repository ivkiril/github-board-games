create table if not exists rooms (
  id text primary key,
  host_id text not null,
  host_seen_at bigint not null,
  players jsonb not null,
  game_id text,
  state_public jsonb,
  updated_at bigint not null
);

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

create policy rooms_read on rooms for select to authenticated using (true);
create policy rooms_insert on rooms for insert to authenticated with check (host_id = auth.uid()::text);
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

grant select, insert, update, delete on rooms, room_private, room_secrets, room_intents to authenticated;

alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table room_private;
alter publication supabase_realtime add table room_secrets;
alter publication supabase_realtime add table room_intents;
