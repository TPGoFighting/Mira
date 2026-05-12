create extension if not exists pgcrypto;

create table if not exists public.mira_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  role text not null default '',
  avatar_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mira_app_state (
  account_id uuid primary key references public.mira_accounts(id) on delete cascade,
  progress integer not null default 72,
  target_actions integer not null default 8,
  settings jsonb not null default '{}'::jsonb,
  agent_config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.mira_tasks (
  row_id bigserial primary key,
  item_id bigint not null,
  account_id uuid not null references public.mira_accounts(id) on delete cascade,
  sort_order integer not null default 0,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (account_id, item_id)
);

create table if not exists public.mira_schedule_items (
  row_id bigserial primary key,
  item_id bigint not null,
  account_id uuid not null references public.mira_accounts(id) on delete cascade,
  sort_order integer not null default 0,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (account_id, item_id)
);

create table if not exists public.mira_memories (
  row_id bigserial primary key,
  item_id bigint not null,
  account_id uuid not null references public.mira_accounts(id) on delete cascade,
  sort_order integer not null default 0,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (account_id, item_id)
);

create table if not exists public.mira_conversations (
  id uuid primary key,
  account_id uuid not null references public.mira_accounts(id) on delete cascade,
  title text not null,
  model_config_id text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mira_messages (
  id uuid primary key,
  conversation_id uuid not null references public.mira_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mira_tasks_account_sort_idx on public.mira_tasks(account_id, sort_order);
create index if not exists mira_schedule_items_account_sort_idx on public.mira_schedule_items(account_id, sort_order);
create index if not exists mira_memories_account_sort_idx on public.mira_memories(account_id, sort_order);
create index if not exists mira_conversations_account_updated_idx on public.mira_conversations(account_id, updated_at desc);
create index if not exists mira_messages_conversation_created_idx on public.mira_messages(conversation_id, created_at asc);
