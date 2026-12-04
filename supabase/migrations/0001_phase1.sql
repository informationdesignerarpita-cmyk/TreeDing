-- TreeDing · Phase 1 schema
-- Paste this whole file into Supabase → SQL Editor → Run.
--
-- Security model
--  * Nobody reads tables directly except an owner reading their own tree.
--  * Visitors (no account) only call two functions: get_tree() and hang_ornament().
--  * Ornament content (the message) lives in ornament_contents, which has NO
--    read policy at all, so it can never be read through the API. A later phase
--    adds an "open ornament" function that checks the Dec 25 unlock on the server.

-- ───────────────────────── Tables ─────────────────────────

create table public.trees (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null unique references auth.users (id) on delete cascade,
  code             text not null unique check (code ~ '^[A-Za-z0-9_-]{21,64}$'),
  owner_first_name text not null check (char_length(owner_first_name) between 1 and 40),
  time_zone        text not null default 'UTC',
  revealed_at      timestamptz,
  created_at       timestamptz not null default now()
);

create table public.ornaments (
  id           uuid primary key default gen_random_uuid(),
  tree_id      uuid not null references public.trees (id) on delete cascade,
  kind         text not null check (kind in ('ornament', 'bell')),
  shape        text check (shape in ('bauble', 'star', 'heart', 'finial', 'teardrop')),
  colour       text check (colour in ('red', 'orange', 'yellow', 'pink', 'blue', 'lavender', 'green')),
  -- position of the hanging loop, 0–1 relative to the tree image
  x            real not null check (x between 0 and 1),
  y            real not null check (y between 0 and 1),
  scale        real not null default 1 check (scale between 0.5 and 2),
  rotation     real not null default 0 check (rotation between -45 and 45), -- degrees, around the loop
  content_type text not null check (content_type in ('message', 'photo', 'voice', 'song')),
  song_url     text, -- bells only (Phase 2); bells are never locked
  sender_name  text not null check (char_length(btrim(sender_name)) between 1 and 24),
  visitor_id   uuid not null, -- random id kept on the visitor's device, used for rate limiting
  hidden_at    timestamptz,    -- set by the owner (Phase 2). Hiding never deletes.
  created_at   timestamptz not null default now(),
  check (
    (kind = 'ornament' and shape is not null and colour is not null and content_type in ('message', 'photo', 'voice'))
    or (kind = 'bell' and content_type = 'song')
  )
);

create index ornaments_tree_idx    on public.ornaments (tree_id, created_at);
create index ornaments_visitor_idx on public.ornaments (visitor_id, created_at desc);

-- Locked content. No policies = unreadable through the API.
create table public.ornament_contents (
  ornament_id uuid primary key references public.ornaments (id) on delete cascade,
  message     text check (char_length(message) <= 300),
  media_path  text -- photo / voice note in Storage (Phase 2)
);

-- ───────────────────── Row-level security ─────────────────────

alter table public.trees             enable row level security;
alter table public.ornaments         enable row level security;
alter table public.ornament_contents enable row level security;

-- Owners can read their own tree and its ornament list (never the content).
create policy "owner reads own tree" on public.trees
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "owner reads own ornaments" on public.ornaments
  for select to authenticated
  using (tree_id in (select id from public.trees where owner_id = (select auth.uid())));

-- Belt and braces: no direct writes from the API. All writes go through functions below.
revoke insert, update, delete on public.trees, public.ornaments from anon, authenticated;
revoke all on public.ornament_contents from anon, authenticated;
revoke select on public.trees, public.ornaments from anon;

-- ───────────────────────── Helpers ─────────────────────────

-- When this tree's ornaments unlock: Dec 25, 00:00 in the owner's time zone.
create or replace function public.tree_unlock_at(p_tree public.trees)
returns timestamptz
language sql stable
set search_path = ''
as $$
  select make_timestamptz(
    extract(year from (p_tree.created_at at time zone p_tree.time_zone))::int,
    12, 25, 0, 0, 0, p_tree.time_zone);
$$;
revoke execute on function public.tree_unlock_at(public.trees) from public, anon, authenticated;

-- ───────────────────────── Functions ─────────────────────────

-- Create (or return) the signed-in owner's tree. Returns the share code.
create or replace function public.ensure_my_tree(p_code text, p_first_name text, p_time_zone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text;
  v_tz   text := coalesce(nullif(btrim(p_time_zone), ''), 'UTC');
  v_name text := left(coalesce(nullif(btrim(p_first_name), ''), 'My'), 40);
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;

  select code into v_code from public.trees where owner_id = v_uid;
  if v_code is not null then
    return v_code;
  end if;

  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;

  insert into public.trees (owner_id, code, owner_first_name, time_zone)
  values (v_uid, p_code, v_name, v_tz)
  on conflict (owner_id) do nothing;

  select code into v_code from public.trees where owner_id = v_uid;
  return v_code;
end;
$$;

-- Everything the room needs, for owner and visitors. Never includes content.
create or replace function public.get_tree(p_code text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t           public.trees;
  v_unlock    timestamptz;
  v_local_now timestamp;
begin
  select * into t from public.trees where code = p_code;
  if not found then
    return null;
  end if;

  v_unlock    := public.tree_unlock_at(t);
  v_local_now := now() at time zone t.time_zone;

  return json_build_object(
    'code',              t.code,
    'owner_first_name',  t.owner_first_name,
    'is_owner',          coalesce(t.owner_id = auth.uid(), false),
    'is_unlocked',       now() >= v_unlock,
    'revealed',          t.revealed_at is not null,
    'days_to_christmas', greatest(0, (v_unlock at time zone t.time_zone)::date - v_local_now::date),
    'ornaments', coalesce((
      select json_agg(json_build_object(
        'id', o.id, 'kind', o.kind, 'shape', o.shape, 'colour', o.colour,
        'x', o.x, 'y', o.y, 'scale', o.scale, 'rotation', o.rotation,
        'content_type', o.content_type, 'sender_name', o.sender_name,
        'created_at', o.created_at
      ) order by o.created_at)
      from public.ornaments o
      where o.tree_id = t.id and o.hidden_at is null
    ), '[]'::json)
  );
end;
$$;

-- A visitor hangs an ornament with a message. No account needed.
create or replace function public.hang_ornament(
  p_code        text,
  p_visitor_id  uuid,
  p_shape       text,
  p_colour      text,
  p_x           real,
  p_y           real,
  p_scale       real,
  p_rotation    real,
  p_message     text,
  p_sender_name text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree_id uuid;
  v_owner   uuid;
  v_id      uuid;
  v_name    text := btrim(coalesce(p_sender_name, ''));
  v_msg     text := btrim(coalesce(p_message, ''));
begin
  select id, owner_id into v_tree_id, v_owner from public.trees where code = p_code;
  if v_tree_id is null then
    raise exception 'tree_not_found' using errcode = 'P0002';
  end if;

  -- The owner only invites and moderates.
  if auth.uid() is not null and auth.uid() = v_owner then
    raise exception 'owner_cannot_hang' using errcode = '42501';
  end if;

  if p_visitor_id is null then
    raise exception 'missing_visitor' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 24 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if char_length(v_msg) not between 1 and 300 then
    raise exception 'bad_message' using errcode = '22023';
  end if;

  -- One ornament per 30 seconds per visitor.
  if exists (
    select 1 from public.ornaments
    where visitor_id = p_visitor_id and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;

  -- Safety cap per tree.
  if (select count(*) from public.ornaments where tree_id = v_tree_id) >= 1000 then
    raise exception 'tree_full' using errcode = 'P0001';
  end if;

  insert into public.ornaments
    (tree_id, kind, shape, colour, x, y, scale, rotation, content_type, sender_name, visitor_id)
  values
    (v_tree_id, 'ornament', p_shape, p_colour, p_x, p_y, p_scale, p_rotation, 'message', v_name, p_visitor_id)
  returning id into v_id;

  insert into public.ornament_contents (ornament_id, message) values (v_id, v_msg);

  return json_build_object('id', v_id);
end;
$$;

-- Who may call what.
revoke execute on function public.ensure_my_tree(text, text, text) from public, anon;
revoke execute on function public.get_tree(text) from public;
revoke execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text) from public;

grant execute on function public.ensure_my_tree(text, text, text) to authenticated;
grant execute on function public.get_tree(text) to anon, authenticated;
grant execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text) to anon, authenticated;
