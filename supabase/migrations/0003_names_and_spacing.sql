-- TreeDing · Phase 2b
--  * Visitors don't see who hung an ornament until Christmas (owners always do,
--    so they can moderate). A visitor always sees their own ornaments' names.
--  * Ornaments can't overlap: the server checks the spot before saving.

-- ───────────── Spacing ─────────────
-- Each ornament is treated as a circle hanging under its loop, measured in
-- tree-widths. The app keeps a slightly bigger gap, so anything the app
-- allows the server allows too; the server only catches two people choosing
-- the same spot at the same moment.
create or replace function public.check_spot(p_tree_id uuid, p_kind text, p_x real, p_y real, p_scale real)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_aspect constant float8 := 873.0 / 1370.0; -- tree.png width / height
  v_r  float8 := (case when p_kind = 'bell' then 0.075 else 0.0625 end) * coalesce(p_scale, 1);
  v_cy float8 := p_y / c_aspect + v_r;
begin
  if exists (
    select 1
      from public.ornaments o,
           lateral (select (case when o.kind = 'bell' then 0.075 else 0.0625 end) * o.scale as r) s
     where o.tree_id = p_tree_id
       and o.hidden_at is null
       and sqrt(power(o.x - p_x, 2) + power((o.y / c_aspect + s.r) - v_cy, 2)) < (s.r + v_r) * 0.8
  ) then
    raise exception 'spot_taken' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.check_spot(uuid, text, real, real, real) from public, anon, authenticated;

-- ───────────── Hang functions now check the spot ─────────────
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
  perform public.check_spot(v_tree_id, 'ornament', p_x, p_y, p_scale);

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
  perform public.check_spot(v_tree_id, 'bell', p_x, p_y, 1);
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

-- ───────────── Room data: names hidden from visitors until Christmas ─────────────
drop function if exists public.get_tree(text);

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
    'is_unlocked',       v_open,
    'revealed',          t.revealed_at is not null,
    'days_to_christmas', greatest(0, (v_unlock at time zone t.time_zone)::date - v_local_now::date),
    'ornaments', coalesce((
      select json_agg(json_build_object(
        'id', o.id, 'kind', o.kind, 'shape', o.shape, 'colour', o.colour,
        'x', o.x, 'y', o.y, 'scale', o.scale, 'rotation', o.rotation,
        'content_type', o.content_type,
        'sender_name', case
            when v_is_owner or v_open or o.visitor_id = p_visitor_id then o.sender_name
            else null end,
        'mine', p_visitor_id is not null and o.visitor_id = p_visitor_id,
        'song_url', o.song_url, 'created_at', o.created_at
      ) order by o.created_at)
      from public.ornaments o
      where o.tree_id = t.id and o.hidden_at is null
    ), '[]'::json)
  );
end;
$$;

revoke execute on function public.get_tree(text, uuid) from public;
grant execute on function public.get_tree(text, uuid) to anon, authenticated;
