-- TreeDing · Phase 3: Christmas reveal, opened ornaments, delete my tree.
--
--  * On Dec 25 (owner's time zone, server clock) the owner unwraps first.
--  * The owner can open ornaments from Dec 25; visitors only after the reveal.
--  * Media is readable (signed URLs) only for ornaments the caller may open.

-- An admin-only switch to preview Christmas on a test tree. Never set by the app.
alter table public.trees add column if not exists preview_unlock_at timestamptz;

create or replace function public.tree_unlock_at(p_tree public.trees)
returns timestamptz
language sql stable
set search_path = ''
as $$
  select coalesce(p_tree.preview_unlock_at, make_timestamptz(
    extract(year from (p_tree.created_at at time zone p_tree.time_zone))::int,
    12, 25, 0, 0, 0, p_tree.time_zone));
$$;
revoke execute on function public.tree_unlock_at(public.trees) from public, anon, authenticated;

-- ───────────── Reveal ─────────────
create or replace function public.reveal_my_tree()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.trees;
begin
  select * into t from public.trees where owner_id = auth.uid();
  if not found then
    raise exception 'no_tree' using errcode = 'P0002';
  end if;
  if now() < public.tree_unlock_at(t) then
    raise exception 'not_christmas_yet' using errcode = 'P0001';
  end if;
  update public.trees set revealed_at = coalesce(revealed_at, now()) where id = t.id;
  return json_build_object('revealed', true);
end;
$$;
revoke execute on function public.reveal_my_tree() from public, anon;
grant execute on function public.reveal_my_tree() to authenticated;

-- ───────────── Opening an ornament ─────────────
-- Owner: from Dec 25 (also hidden ones, to decide whether to restore).
-- Visitors: once the owner has revealed, and not hidden.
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
    'content_type', o.content_type,
    'sender_name', o.sender_name,
    'message', c.message,
    'media_path', c.media_path
  );
end;
$$;
revoke execute on function public.open_ornament(uuid) from public;
grant execute on function public.open_ornament(uuid) to anon, authenticated;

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
     where c.media_path = p_name
       and now() >= public.tree_unlock_at(t)
       and (coalesce(t.owner_id = auth.uid(), false) or (t.revealed_at is not null and o.hidden_at is null))
  );
$$;
revoke execute on function public.can_open_media(text) from public;
grant execute on function public.can_open_media(text) to anon, authenticated;

drop policy if exists "open revealed ornament media" on storage.objects;
create policy "open revealed ornament media" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'ornament-media' and public.can_open_media(name));

-- ───────────── Delete my tree ─────────────
-- Deletes the tree and every ornament. Returns the media paths so the app can
-- remove the files; only files of trees that no longer exist can be removed.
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
  select coalesce(json_agg(c.media_path), '[]'::json) into v_paths
    from public.ornament_contents c join public.ornaments o on o.id = c.ornament_id
   where o.tree_id = v_tree and c.media_path is not null;
  delete from public.trees where id = v_tree;
  return json_build_object('media_paths', v_paths);
end;
$$;
revoke execute on function public.delete_my_tree() from public, anon;
grant execute on function public.delete_my_tree() to authenticated;

drop policy if exists "remove media of deleted trees" on storage.objects;
create policy "remove media of deleted trees" on storage.objects
  for delete to authenticated
  using (bucket_id = 'ornament-media' and not public.tree_code_exists((storage.foldername(name))[1]));
-- Storage's remove also needs to see the file.
drop policy if exists "see media of deleted trees" on storage.objects;
create policy "see media of deleted trees" on storage.objects
  for select to authenticated
  using (bucket_id = 'ornament-media' and not public.tree_code_exists((storage.foldername(name))[1]));
