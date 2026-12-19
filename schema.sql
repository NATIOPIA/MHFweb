-- Run in Supabase: SQL Editor > New query > paste > Run. Safe to rerun for policy updates.

-- 1. Projects table
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text not null,
  services    text[] not null default '{}',
  location    text not null,
  area        numeric not null check (area > 0),
  images      text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- 2. Admin authorization
create table if not exists public.project_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.project_admins enable row level security;
revoke all on public.project_admins from anon, authenticated;

create or replace function public.is_project_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_project_admin() from public;
grant execute on function public.is_project_admin() to authenticated;

-- After creating an Auth user, add its UUID here to grant admin access:
-- insert into public.project_admins (user_id) values ('<AUTH_USER_UUID>');

-- 3. Row Level Security: everyone can read, the public can submit, and admins can manage
alter table public.projects enable row level security;
grant select, insert on public.projects to anon, authenticated;
grant update, delete on public.projects to authenticated;

drop policy if exists "projects public read" on public.projects;
create policy "projects public read" on public.projects
  for select using (true);

drop policy if exists "projects public submission" on public.projects;
create policy "projects public submission" on public.projects
  for insert to anon, authenticated
  with check (
    length(trim(title)) > 0
    and length(trim(description)) > 0
    and length(trim(location)) > 0
    and area > 0
    and cardinality(images) <= 8
  );

drop policy if exists "projects admin insert" on public.projects;
create policy "projects admin insert" on public.projects
  for insert to authenticated with check (public.is_project_admin());

drop policy if exists "projects admin update" on public.projects;
create policy "projects admin update" on public.projects
  for update to authenticated
  using (public.is_project_admin())
  with check (public.is_project_admin());

drop policy if exists "projects admin delete" on public.projects;
create policy "projects admin delete" on public.projects
  for delete to authenticated using (public.is_project_admin());

-- 4. Image bucket (public read, 5 MB limit, images only)
grant select, insert on storage.objects to anon, authenticated;
grant update, delete on storage.objects to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-images', 'project-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "project images public read" on storage.objects;
create policy "project images public read" on storage.objects
  for select using (bucket_id = 'project-images');

drop policy if exists "project images public submission" on storage.objects;
create policy "project images public submission" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'project-images');

drop policy if exists "project images admin insert" on storage.objects;
create policy "project images admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-images' and public.is_project_admin());

drop policy if exists "project images admin update" on storage.objects;
create policy "project images admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'project-images' and public.is_project_admin())
  with check (bucket_id = 'project-images' and public.is_project_admin());

drop policy if exists "project images admin delete" on storage.objects;
create policy "project images admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-images' and public.is_project_admin());
