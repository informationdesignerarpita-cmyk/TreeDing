-- TreeDing · the owner picks the name their tree goes by ("{name}'s tree").
-- Google's first name is only a suggestion until the owner confirms it.

alter table public.trees add column if not exists name_set boolean not null default false;

create or replace function public.set_tree_name(p_name text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if char_length(v_name) not between 1 and 24 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  update public.trees set owner_first_name = v_name, name_set = true where owner_id = auth.uid();
  if not found then
    raise exception 'no_tree' using errcode = 'P0002';
  end if;
  return json_build_object('owner_first_name', v_name);
end;
$$;
revoke execute on function public.set_tree_name(text) from public, anon;
grant execute on function public.set_tree_name(text) to authenticated;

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
