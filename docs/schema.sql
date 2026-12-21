-- Run once in your Supabase SQL Editor.
create table if not exists public.saved_jobs (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    title text not null,
    company_name text not null,
    location text not null,
    remote boolean not null default false,
    url text not null,
    saved_at timestamptz not null default now()
);
-- Only our server's service-role key accesses this table.
alter table public.saved_jobs enable row level security;
revoke all on public.saved_jobs from anon, authenticated;
grant select, insert on public.saved_jobs to service_role;
