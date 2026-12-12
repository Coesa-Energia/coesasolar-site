-- Registro por TENTATIVA do autoblog (P0 Trello Mgmk8eWj, 12/12/2026).
-- coesa_blog_run_log tem índice único por run_date: as rodadas das 10h30 e 15h50
-- reaproveitam a linha do dia e apagam o desfecho das 06h. Esta tabela é ADITIVA:
-- uma linha por disparo do cron, nunca sobrescrita por outra tentativa.
-- coesa_blog_run_log, seu índice único e a regra "um artigo por dia" (claim) NÃO mudam.

create table if not exists public.coesa_blog_run_attempts (
  id uuid primary key default gen_random_uuid(),
  run_date date not null default current_date,
  slot text not null check (char_length(slot) between 1 and 32),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'already_run', 'claim_error', 'dispatch_error', 'success', 'error')),
  error text check (error is null or char_length(error) <= 1000),
  keyword text check (keyword is null or char_length(keyword) <= 300),
  slug text check (slug is null or char_length(slug) <= 300),
  workflow_run_id text check (workflow_run_id is null or char_length(workflow_run_id) <= 200)
);

create index if not exists coesa_blog_run_attempts_run_date_idx
  on public.coesa_blog_run_attempts (run_date, started_at);

alter table public.coesa_blog_run_attempts enable row level security;

revoke all on table public.coesa_blog_run_attempts from public, anon, authenticated;
grant select, insert, update on table public.coesa_blog_run_attempts to service_role;
