-- TreeDing · one ornament (or bell) per person per tree, and two-step sign-in for owners.
--
-- One each: a person is recognised by their device id AND their internet
-- connection. The IP is never stored: only a hash of it mixed with the tree id,
-- so it can't be read back or matched across trees.
--
-- Owners who turn on two-step sign-in must enter their authenticator code
-- (session level aal2) before any owner powers work.

drop function if exists public.tmp_ip_check();

-- ───────────── IP ─────────────
create or replace function public.request_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(btrim(split_part(coalesce(
    (current_setting('request.headers', true))::json ->> 'cf-connecting-ip',
    (current_setting('request.headers', true))::json ->> 'x-real-ip',
    (current_setting('request.headers', true))::json ->> 'x-forwarded-for',
    ''), ',', 1)), '');
$$;
revoke execute on function public.request_ip() from public, anon, authenticated;

create or replace function public.ip_hash(p_tree_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case when public.request_ip() is null then null
    else encode(sha256(convert_to(p_tree_id::text || ':' || public.request_ip(), 'UTF8')), 'hex') end;
$$;
revoke execute on function public.ip_hash(uuid) from public, anon, authenticated;

alter table public.ornaments add column if not exists ip_hash text;
create index if not exists ornaments_tree_ip_idx on public.ornaments (tree_id, ip_hash);
create index if not exists ornaments_tree_visitor_idx on public.ornaments (tree_id, visitor_id);

create or replace function public.ornaments_set_ip_hash()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.ip_hash := public.ip_hash(new.tree_id);
  return new;
end;
$$;
drop trigger if exists ornaments_ip_hash on public.ornaments;
create trigger ornaments_ip_hash before insert on public.ornaments
  for each row execute function public.ornaments_set_ip_hash();

-- Has this person (device or connection) already hung something on this tree?
create or replace function public.already_hung(p_tree_id uuid, p_visitor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ornaments o
     where o.tree_id = p_tree_id
       and (o.visitor_id = p_visitor_id
            or (o.ip_hash is not null and o.ip_hash = public.ip_hash(p_tree_id))));
$$;
revoke execute on function public.already_hung(uuid, uuid) from public, anon, authenticated;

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
  if public.already_hung(v_tree_id, p_visitor_id) then
    raise exception 'already_hung' using errcode = 'P0001';
  end if;
  if (select count(*) from public.ornaments where tree_id = v_tree_id) >= 1000 then
    raise exception 'tree_full' using errcode = 'P0001';
  end if;
  return v_tree_id;
end;
$$;

-- For the app: show "You've hung your wish" instead of the button.
create or replace function public.can_i_hang(p_code text, p_visitor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.trees t where t.code = p_code)
     and not public.already_hung((select t.id from public.trees t where t.code = p_code), p_visitor_id);
$$;
revoke execute on function public.can_i_hang(text, uuid) from public;
grant execute on function public.can_i_hang(text, uuid) to anon, authenticated;

-- ───────────── Owners: two-step sign-in ─────────────
-- The signed-in user, but only once they've passed two-step sign-in if they turned it on.
create or replace function public.owner_uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then null
    when coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' then auth.uid()
    when exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') then null
    else auth.uid()
  end;
$$;
revoke execute on function public.owner_uid() from public;
grant execute on function public.owner_uid() to anon, authenticated;

-- Every owner power now goes through owner_uid() instead of auth.uid().
do $$
declare
  f text;
  d text;
begin
  foreach f in array array[
    'public.can_open_media(text)',
    'public.delete_my_tree()',
    'public.get_hidden_ornaments(text)',
    'public.get_tree(text,uuid)',
    'public.open_ornament(uuid)',
    'public.reveal_my_tree()',
    'public.set_ornament_hidden(uuid,boolean)',
    'public.set_tree_name(text)'
  ] loop
    d := pg_get_functiondef(f::regprocedure);
    d := replace(d, 'auth.uid()', 'public.owner_uid()');
    execute d;
  end loop;
end $$;

drop policy if exists "owner reads own tree" on public.trees;
create policy "owner reads own tree" on public.trees
  for select to authenticated
  using (owner_id = (select public.owner_uid()));

drop policy if exists "owner reads own ornaments" on public.ornaments;
create policy "owner reads own ornaments" on public.ornaments
  for select to authenticated
  using (tree_id in (select id from public.trees where owner_id = (select public.owner_uid())));
