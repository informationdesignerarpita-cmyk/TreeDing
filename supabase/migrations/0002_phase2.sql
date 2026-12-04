-- TreeDing · Phase 2: bells, photos, voice notes, owner hide/restore.

-- ───────────── Media storage (private) ─────────────
-- Visitors can upload a photo or voice note into the folder of a real tree.
-- There is NO read policy, so nobody can download media through the API.
-- (Phase 3 adds a reveal function that hands out short-lived links after Dec 25.)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ornament-media', 'ornament-media', false, 5242880,
  array['image/jpeg', 'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/aac']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.tree_code_exists(p_code text)
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.trees where code = p_code);
$$;
revoke execute on function public.tree_code_exists(text) from public;
grant execute on function public.tree_code_exists(text) to anon, authenticated;

drop policy if exists "visitors upload ornament media" on storage.objects;
create policy "visitors upload ornament media" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'ornament-media'
    and public.tree_code_exists((storage.foldername(name))[1])
  );

-- Each upload can belong to one ornament only.
create unique index if not exists ornament_contents_media_unique
  on public.ornament_contents (media_path) where media_path is not null;

-- ───────────── Song links ─────────────
-- Accepts Spotify and YouTube links only.
create or replace function public.is_valid_song_url(p_url text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select char_length(p_url) <= 300 and (
       p_url ~ '^https://open\.spotify\.com/(intl-[a-z]{2}(-[a-z]{2})?/)?(track|album|playlist|episode|show)/[A-Za-z0-9]{22}(\?[^\s]*)?$'
    or p_url ~ '^https://((www|m|music)\.)?youtube\.com/watch\?([^\s]*&)?v=[A-Za-z0-9_-]{11}([&#][^\s]*)?$'
    or p_url ~ '^https://((www|m)\.)?youtube\.com/shorts/[A-Za-z0-9_-]{11}([?#][^\s]*)?$'
    or p_url ~ '^https://youtu\.be/[A-Za-z0-9_-]{11}([?#][^\s]*)?$'
  );
$$;

-- ───────────── Shared checks for hanging ─────────────
create or replace function public.check_can_hang(p_code text, p_visitor_id uuid, p_sender_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree_id uuid;
  v_owner   uuid;
begin
  select id, owner_id into v_tree_id, v_owner from public.trees where code = p_code;
  if v_tree_id is null then
    raise exception 'tree_not_found' using errcode = 'P0002';
  end if;
  if auth.uid() is not null and auth.uid() = v_owner then
    raise exception 'owner_cannot_hang' using errcode = '42501';
  end if;
  if p_visitor_id is null then
    raise exception 'missing_visitor' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_sender_name, ''))) not between 1 and 24 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.ornaments
    where visitor_id = p_visitor_id and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  if (select count(*) from public.ornaments where tree_id = v_tree_id) >= 1000 then
    raise exception 'tree_full' using errcode = 'P0001';
  end if;
  return v_tree_id;
end;
$$;
revoke execute on function public.check_can_hang(text, uuid, text) from public, anon, authenticated;

-- ───────────── Hang an ornament: message, photo or voice note ─────────────
-- The Phase 1 version (10 arguments) is dropped in 0003 once the new app is live.

create or replace function public.hang_ornament(
  p_code         text,
  p_visitor_id   uuid,
  p_shape        text,
  p_colour       text,
  p_x            real,
  p_y            real,
  p_scale        real,
  p_rotation     real,
  p_content_type text,
  p_message      text,
  p_media_path   text,
  p_sender_name  text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree_id uuid;
  v_id      uuid;
  v_msg     text := nullif(btrim(coalesce(p_message, '')), '');
  v_path    text := nullif(btrim(coalesce(p_media_path, '')), '');
begin
  v_tree_id := public.check_can_hang(p_code, p_visitor_id, p_sender_name);

  if p_content_type = 'message' then
    if v_msg is null or char_length(v_msg) > 300 or v_path is not null then
      raise exception 'bad_message' using errcode = '22023';
    end if;
  elsif p_content_type in ('photo', 'voice') then
    if v_path is null or v_msg is not null
       or v_path not like p_code || '/%'
       or not exists (
         select 1 from storage.objects o
         where o.bucket_id = 'ornament-media' and o.name = v_path
           and (o.metadata ->> 'mimetype') like (case p_content_type when 'photo' then 'image/%' else 'audio/%' end)
       )
       or exists (select 1 from public.ornament_contents where media_path = v_path)
    then
      raise exception 'bad_media' using errcode = '22023';
    end if;
  else
    raise exception 'bad_content_type' using errcode = '22023';
  end if;

  insert into public.ornaments
    (tree_id, kind, shape, colour, x, y, scale, rotation, content_type, sender_name, visitor_id)
  values
    (v_tree_id, 'ornament', p_shape, p_colour, p_x, p_y, p_scale, p_rotation, p_content_type,
     btrim(p_sender_name), p_visitor_id)
  returning id into v_id;

  insert into public.ornament_contents (ornament_id, message, media_path) values (v_id, v_msg, v_path);

  return json_build_object('id', v_id);
end;
$$;

-- ───────────── Hang a bell ─────────────
create or replace function public.hang_bell(
  p_code        text,
  p_visitor_id  uuid,
  p_x           real,
  p_y           real,
  p_song_url    text,
  p_sender_name text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree_id uuid;
  v_id      uuid;
  v_url     text := btrim(coalesce(p_song_url, ''));
begin
  v_tree_id := public.check_can_hang(p_code, p_visitor_id, p_sender_name);
  if not public.is_valid_song_url(v_url) then
    raise exception 'bad_song' using errcode = '22023';
  end if;

  insert into public.ornaments
    (tree_id, kind, x, y, content_type, song_url, sender_name, visitor_id)
  values
    (v_tree_id, 'bell', p_x, p_y, 'song', v_url, btrim(p_sender_name), p_visitor_id)
  returning id into v_id;

  return json_build_object('id', v_id, 'song_url', v_url);
end;
$$;

-- ───────────── Room data now includes song links (bells play anytime) ─────────────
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
        'song_url', o.song_url, 'created_at', o.created_at
      ) order by o.created_at)
      from public.ornaments o
      where o.tree_id = t.id and o.hidden_at is null
    ), '[]'::json)
  );
end;
$$;

-- ───────────── Owner moderation: hide / restore (never deletes) ─────────────
create or replace function public.set_ornament_hidden(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ornaments o
     set hidden_at = case when p_hidden then now() else null end
    from public.trees t
   where o.id = p_id and o.tree_id = t.id and t.owner_id = auth.uid();
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.get_hidden_ornaments(p_code text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(json_agg(json_build_object(
           'id', o.id, 'kind', o.kind, 'shape', o.shape, 'colour', o.colour,
           'x', o.x, 'y', o.y, 'scale', o.scale, 'rotation', o.rotation,
           'content_type', o.content_type, 'sender_name', o.sender_name,
           'song_url', o.song_url, 'created_at', o.created_at
         ) order by o.hidden_at desc), '[]'::json)
    from public.ornaments o
    join public.trees t on t.id = o.tree_id
   where t.code = p_code and t.owner_id = auth.uid() and o.hidden_at is not null;
$$;

-- ───────────── Who may call what ─────────────
revoke execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text, text, text) from public;
revoke execute on function public.hang_bell(text, uuid, real, real, text, text) from public;
revoke execute on function public.set_ornament_hidden(uuid, boolean) from public, anon;
revoke execute on function public.get_hidden_ornaments(text) from public, anon;

grant execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text, text, text) to anon, authenticated;
grant execute on function public.hang_bell(text, uuid, real, real, text, text) to anon, authenticated;
grant execute on function public.set_ornament_hidden(uuid, boolean) to authenticated;
grant execute on function public.get_hidden_ornaments(text) to authenticated;
