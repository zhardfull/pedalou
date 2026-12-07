-- Pedalou: banco de dados. Cole tudo no SQL Editor do Supabase e clique em Run.

-- ALERTAS (buracos, obras, risco de furto...)
create table if not exists public.alerts (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  author text,
  cat text not null,
  label text not null,
  location text,
  description text,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists public.alert_confirmations (
  alert_id bigint not null references public.alerts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (alert_id, user_id)
);

create or replace view public.alerts_view with (security_invoker = true) as
  select a.*, (select count(*) from public.alert_confirmations c where c.alert_id = a.id)::int as confirmations
  from public.alerts a;

-- COMUNIDADE
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  author text,
  text text not null check (char_length(text) <= 1000),
  created_at timestamptz not null default now()
);

create table if not exists public.replies (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  author text,
  text text not null check (char_length(text) <= 1000),
  created_at timestamptz not null default now()
);

-- OFICINAS E LOJAS
create table if not exists public.places (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  kind text not null check (kind in ('oficina', 'loja')),
  name text not null,
  address text,
  phone text,
  hours text,
  services text[] default '{}',
  photo_url text,
  lat double precision not null,
  lng double precision not null,
  approved boolean not null default true,  -- mude para false se quiser aprovar cada local antes de aparecer
  created_at timestamptz not null default now()
);

-- SEGURANCA (RLS): todos leem, so quem tem conta escreve
alter table public.alerts enable row level security;
alter table public.alert_confirmations enable row level security;
alter table public.posts enable row level security;
alter table public.replies enable row level security;
alter table public.places enable row level security;

create policy "alerts_read" on public.alerts for select using (true);
create policy "alerts_insert" on public.alerts for insert with check (auth.uid() is not null);
create policy "alerts_delete_own" on public.alerts for delete using (user_id = auth.uid());

create policy "conf_read" on public.alert_confirmations for select using (true);
create policy "conf_insert" on public.alert_confirmations for insert with check (user_id = auth.uid());
create policy "conf_delete_own" on public.alert_confirmations for delete using (user_id = auth.uid());

create policy "posts_read" on public.posts for select using (true);
create policy "posts_insert" on public.posts for insert with check (auth.uid() is not null);
create policy "posts_delete_own" on public.posts for delete using (user_id = auth.uid());

create policy "replies_read" on public.replies for select using (true);
create policy "replies_insert" on public.replies for insert with check (auth.uid() is not null);
create policy "replies_delete_own" on public.replies for delete using (user_id = auth.uid());

create policy "places_read" on public.places for select using (approved);
create policy "places_insert" on public.places for insert with check (auth.uid() is not null);
create policy "places_update_own" on public.places for update using (user_id = auth.uid());
create policy "places_delete_own" on public.places for delete using (user_id = auth.uid());

-- FOTOS DOS LOCAIS (Storage)
insert into storage.buckets (id, name, public) values ('place-photos', 'place-photos', true)
  on conflict (id) do nothing;
create policy "fotos_read" on storage.objects for select using (bucket_id = 'place-photos');
create policy "fotos_upload" on storage.objects for insert to authenticated with check (bucket_id = 'place-photos');
