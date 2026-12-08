-- Vision REAL accounts: research projects, saved files (briefs, stories, decks, models, sketches, screens), findings,
-- map cards and personal MCP links. Run once in the Supabase SQL editor (after 0001).
--
-- Every row belongs to one person (owner = auth.uid()); row-level security lets each person see and change only
-- their own. The browser uses the publishable key with the person's session; the server's secret key is used only
-- by api/mcp.ts to look up a personal link and to count usage.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ projects: one per market, deal or thesis
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 200),
  place       text,                        -- a place token, e.g. 'pa/philadelphia'
  content     text not null default '',    -- the project's notes, in Markdown
  status      text not null default 'active' check (status in ('active', 'archived')),
  watch       boolean not null default false,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.project_versions (
  project     uuid not null references public.projects (id) on delete cascade,
  version     integer not null,
  content     text not null,
  saved_at    timestamptz not null default now(),
  primary key (project, version)
);
create table if not exists public.open_items (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project     uuid not null references public.projects (id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 1000),
  due         date,
  place       text,
  status      text not null default 'open' check (status in ('open', 'done', 'superseded')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

-- ------------------------------------------------------------------ saved files, each kept with its versions
create table if not exists public.files (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project     uuid references public.projects (id) on delete set null,
  kind        text not null check (kind in ('place', 'story', 'screen', 'compare', 'brief', 'parcel', 'deck', 'model', 'sketch')),
  title       text not null check (char_length(title) between 1 and 300),
  place       text,
  doc         jsonb not null default '{}'::jsonb,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.file_versions (
  file        uuid not null references public.files (id) on delete cascade,
  version     integer not null,
  doc         jsonb not null,
  saved_at    timestamptz not null default now(),
  primary key (file, version)
);

-- Research findings for a brief: every fact has a label, and every label but OPEN has a source.
create table if not exists public.findings (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file         uuid not null references public.files (id) on delete cascade,
  brick        text not null,
  row_key      text not null,
  fact         text not null check (char_length(fact) between 1 and 2000),
  label        text not null check (label in ('CONFIRMED', 'DOCUMENTED', 'INFERENCE', 'OPEN')),
  source_url   text,
  source_date  date,
  checked_on   date not null,
  replaces     uuid references public.findings (id),
  reason       text,
  withdrawn_at timestamptz,
  created_at   timestamptz not null default now(),
  check (label = 'OPEN' or source_url is not null)
);

-- ------------------------------------------------------------------ the person's own map: assets, projects, comps, notes
create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type        text not null check (char_length(type) between 1 and 30),
  title       text not null check (char_length(title) between 1 and 200),
  address     text,
  lat         double precision check (lat between -90 and 90),
  lon         double precision check (lon between -180 and 180),
  figures     jsonb not null default '[]'::jsonb,
  notes       text,
  url         text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ------------------------------------------------------------------ personal MCP links (for hosts without OAuth)
-- Only the SHA-256 of a key is stored; the key itself is shown once, when it is made.
create table if not exists public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  label        text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
-- The server (api/mcp.ts, secret key) looks a key up by its hash; people see only their own keys.

-- ------------------------------------------------------------------ usage counts (tool calls per person per day)
create table if not exists public.usage (
  day    date not null default current_date,
  owner  uuid not null references auth.users (id) on delete cascade,
  tool   text not null,
  calls  integer not null default 0,
  primary key (day, owner, tool)
);

-- ------------------------------------------------------------------ versions: every save keeps the one it replaced
create or replace function public.keep_version() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'projects' and new.content is distinct from old.content then
    insert into public.project_versions (project, version, content) values (old.id, old.version, old.content) on conflict do nothing;
    new.version := old.version + 1;
  elsif tg_table_name = 'files' and new.doc is distinct from old.doc then
    insert into public.file_versions (file, version, doc) values (old.id, old.version, old.doc) on conflict do nothing;
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists projects_version on public.projects;
create trigger projects_version before update on public.projects for each row execute function public.keep_version();
drop trigger if exists files_version on public.files;
create trigger files_version before update on public.files for each row execute function public.keep_version();

-- A save that refuses to overwrite a newer version made elsewhere (another tab, another session, an MCP client).
create or replace function public.save_project(p_id uuid, p_content text, p_expected integer) returns integer
language plpgsql security invoker as $$
declare v integer;
begin
  update public.projects set content = p_content where id = p_id and owner = auth.uid() and version = p_expected returning version into v;
  if v is null then raise exception 'version_conflict' using hint = 'Re-read the project and merge before saving.'; end if;
  return v;
end $$;

-- ------------------------------------------------------------------ row-level security: owners only
do $$
declare t text;
begin
  foreach t in array array['projects', 'open_items', 'files', 'findings', 'cards', 'api_keys'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner" on public.%I', t);
    execute format('create policy "owner" on public.%I for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid())', t);
  end loop;
end $$;
alter table public.project_versions enable row level security;
drop policy if exists "owner" on public.project_versions;
create policy "owner" on public.project_versions for select to authenticated using (exists (select 1 from public.projects p where p.id = project and p.owner = auth.uid()));
alter table public.file_versions enable row level security;
drop policy if exists "owner" on public.file_versions;
create policy "owner" on public.file_versions for select to authenticated using (exists (select 1 from public.files f where f.id = file and f.owner = auth.uid()));
alter table public.usage enable row level security;
drop policy if exists "owner reads" on public.usage;
create policy "owner reads" on public.usage for select to authenticated using (owner = auth.uid());

create index if not exists files_owner_updated on public.files (owner, updated_at desc);
create index if not exists projects_owner_updated on public.projects (owner, updated_at desc);
create index if not exists findings_file on public.findings (file);
create index if not exists cards_owner on public.cards (owner);
