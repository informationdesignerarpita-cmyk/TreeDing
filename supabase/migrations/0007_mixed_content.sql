-- TreeDing · one ornament can hold a message, a photo and a voice note together
-- (at least one). content_type stays as the main type; `contents` lists all of them.
-- Songs on bells now stay locked like everything else: the link is only sent once
-- the bell may play (owner from Dec 25, visitors after the reveal).

drop function if exists public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text, text, text);

alter table public.ornaments add column if not exists contents text[];
alter table public.ornament_contents add column if not exists photo_path text;
alter table public.ornament_contents add column if not exists voice_path text;
create unique index if not exists ornament_contents_photo_path_key on public.ornament_contents (photo_path) where photo_path is not null;
create unique index if not exists ornament_contents_voice_path_key on public.ornament_contents (voice_path) where voice_path is not null;

-- A media file a visitor uploaded for this tree, of the right kind, not used yet.
create or replace function public.media_ok(p_code text, p_path text, p_mime_like text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_path like p_code || '/%'
     and exists (
       select 1 from storage.objects o
        where o.bucket_id = 'ornament-media' and o.name = p_path
          and (o.metadata ->> 'mimetype') like p_mime_like)
     and not exists (
       select 1 from public.ornament_contents c
        where p_path in (c.media_path, c.photo_path, c.voice_path));
$$;
revoke execute on function public.media_ok(text, text, text) from public, anon, authenticated;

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
  p_photo_path  text,
  p_voice_path  text,
  p_sender_name text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree_id  uuid;
  v_id       uuid;
  v_msg      text := nullif(btrim(coalesce(p_message, '')), '');
  v_photo    text := nullif(btrim(coalesce(p_photo_path, '')), '');
  v_voice    text := nullif(btrim(coalesce(p_voice_path, '')), '');
  v_contents text[] := '{}';
begin
  v_tree_id := public.check_can_hang(p_code, p_visitor_id, p_sender_name);
  perform public.check_spot(v_tree_id, 'ornament', p_x, p_y, p_scale);

  if v_msg is not null then
    if char_length(v_msg) > 300 then
      raise exception 'bad_message' using errcode = '22023';
    end if;
    v_contents := array_append(v_contents, 'message');
  end if;
  if v_photo is not null then
    if not public.media_ok(p_code, v_photo, 'image/%') then
      raise exception 'bad_media' using errcode = '22023';
    end if;
    v_contents := array_append(v_contents, 'photo');
  end if;
  if v_voice is not null then
    if v_voice = v_photo or not public.media_ok(p_code, v_voice, 'audio/%') then
      raise exception 'bad_media' using errcode = '22023';
    end if;
    v_contents := array_append(v_contents, 'voice');
  end if;
  if cardinality(v_contents) = 0 then
    raise exception 'bad_message' using errcode = '22023';
  end if;

  insert into public.ornaments
    (tree_id, kind, shape, colour, x, y, scale, rotation, content_type, contents, sender_name, visitor_id)
  values
    (v_tree_id, 'ornament', p_shape, p_colour, p_x, p_y, p_scale, p_rotation, v_contents[1], v_contents,
     btrim(p_sender_name), p_visitor_id)
  returning id into v_id;

  insert into public.ornament_contents (ornament_id, message, photo_path, voice_path)
  values (v_id, v_msg, v_photo, v_voice);

  return json_build_object('id', v_id, 'contents', v_contents);
end;
$$;
revoke execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text, text, text) from public;
grant execute on function public.hang_ornament(text, uuid, text, text, real, real, real, real, text, text, text, text) to anon, authenticated;

create or replace function public.open_ornament(p_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.ornaments;
  t public.trees;
  c public.ornament_contents;
begin
  select * into o from public.ornaments where id = p_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into t from public.trees where id = o.tree_id;

  if coalesce(t.owner_id = auth.uid(), false) then
    if now() < public.tree_unlock_at(t) then
      raise exception 'locked' using errcode = 'P0001';
    end if;
  elsif t.revealed_at is null or o.hidden_at is not null then
    raise exception 'locked' using errcode = 'P0001';
  end if;

  select * into c from public.ornament_contents where ornament_id = o.id;
  return json_build_object(
    'id', o.id,
    'sender_name', o.sender_name,
    'message', c.message,
    'photo_path', coalesce(c.photo_path, case when o.content_type = 'photo' then c.media_path end),
    'voice_path', coalesce(c.voice_path, case when o.content_type = 'voice' then c.media_path end)
  );
end;
$$;

create or replace function public.can_open_media(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.ornament_contents c
      join public.ornaments o on o.id = c.ornament_id
      join public.trees t on t.id = o.tree_id
     where p_name in (c.media_path, c.photo_path, c.voice_path)
       and now() >= public.tree_unlock_at(t)
       and (coalesce(t.owner_id = auth.uid(), false) or (t.revealed_at is not null and o.hidden_at is null))
  );
$$;

create or replace function public.delete_my_tree()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tree  uuid;
  v_paths json;
begin
  select id into v_tree from public.trees where owner_id = auth.uid();
  if v_tree is null then
    raise exception 'no_tree' using errcode = 'P0002';
  end if;
  select coalesce(json_agg(p), '[]'::json) into v_paths
    from public.ornament_contents c
    join public.ornaments o on o.id = c.ornament_id,
    lateral unnest(array[c.media_path, c.photo_path, c.voice_path]) p
   where o.tree_id = v_tree and p is not null;
  delete from public.trees where id = v_tree;
  return json_build_object('media_paths', v_paths);
end;
$$;

-- get_tree: also list everything inside each ornament
create or replace function public.get_tree(p_code text, p_visitor_id uuid default null)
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
  v_is_owner  boolean;
  v_open      boolean;
begin
  select * into t from public.trees where code = p_code;
  if not found then
    return null;
  end if;

  v_unlock    := public.tree_unlock_at(t);
  v_local_now := now() at time zone t.time_zone;
  v_is_owner  := coalesce(t.owner_id = auth.uid(), false);
  v_open      := now() >= v_unlock;

  return json_build_object(
    'code',              t.code,
    'owner_first_name',  t.owner_first_name,
    'is_owner',          v_is_owner,
    'name_set',          t.name_set,
    'is_unlocked',       v_open,
    'revealed',          t.revealed_at is not null,
    'days_to_christmas', greatest(0, (v_unlock at time zone t.time_zone)::date - v_local_now::date),
    'ornaments', coalesce((
      select json_agg(json_build_object(
        'id', o.id, 'kind', o.kind, 'shape', o.shape, 'colour', o.colour,
        'x', o.x, 'y', o.y, 'scale', o.scale, 'rotation', o.rotation,
        'content_type', o.content_type,
        'contents', coalesce(o.contents, array[o.content_type]),
        'sender_name', case
            when v_is_owner or v_open or o.visitor_id = p_visitor_id then o.sender_name
            else null end,
        'mine', p_visitor_id is not null and o.visitor_id = p_visitor_id,
        'song_url', case when (v_is_owner and v_open) or t.revealed_at is not null then o.song_url end,
        'created_at', o.created_at
      ) order by o.created_at)
      from public.ornaments o
      where o.tree_id = t.id and o.hidden_at is null
    ), '[]'::json)
  );
end;
$$;
