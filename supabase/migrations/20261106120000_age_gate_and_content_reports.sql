create table public.account_private_information (
  user_id uuid primary key references auth.users (id) on delete cascade,
  date_of_birth date not null,
  created_at timestamptz not null default now()
);

alter table public.account_private_information enable row level security;
revoke all on public.account_private_information from public, anon, authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_handle text;
  birth_date date;
  birth_date_value text;
begin
  new_handle := lower(trim(coalesce(new.raw_user_meta_data ->> 'handle', '')));
  birth_date_value := trim(coalesce(new.raw_user_meta_data ->> 'date_of_birth', ''));

  if new_handle !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'Handle must be 3-30 characters and use only letters, numbers, or underscores';
  end if;
  if birth_date_value !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'A valid date of birth is required to create an account.';
  end if;

  begin
    birth_date := birth_date_value::date;
  exception when invalid_datetime_format or datetime_field_overflow then
    raise exception 'A valid date of birth is required to create an account.';
  end;
  if birth_date > (current_date - interval '18 years')::date then
    raise exception 'You must be at least 18 years old to create a KasiVibe account.';
  end if;

  insert into public.profiles (id, handle, display_name, kasi, country)
  values (
    new.id,
    new_handle,
    trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')),
    trim(coalesce(new.raw_user_meta_data ->> 'kasi', '')),
    trim(coalesce(new.raw_user_meta_data ->> 'country', ''))
  );

  insert into public.account_private_information (user_id, date_of_birth)
  values (new.id, birth_date);

  return new;
end;
$$;

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete restrict,
  target_type text not null check (target_type in ('post', 'profile')),
  target_id uuid not null,
  category text not null check (
    category in (
      'bullying',
      'hate_or_discrimination',
      'harassment',
      'impersonation',
      'illicit_activity',
      'other'
    )
  ),
  details text check (details is null or length(details) <= 1000),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create index content_reports_target_idx
  on public.content_reports (target_type, target_id, created_at);
create index content_reports_reporter_idx
  on public.content_reports (reporter_id, created_at desc);

alter table public.content_reports enable row level security;
revoke all on public.content_reports from public, anon, authenticated;
grant select, insert on public.content_reports to authenticated;

create policy "Users can read their own reports"
  on public.content_reports for select
  to authenticated
  using (reporter_id = (select auth.uid()));

create policy "Admins can read content reports"
  on public.content_reports for select
  to authenticated
  using (public.is_current_admin());

create policy "Users can submit one report per item"
  on public.content_reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (select public.effective_user_id()) = (select auth.uid())
  );

create table public.content_report_counts (
  target_type text not null check (target_type in ('post', 'profile')),
  target_id uuid not null,
  distinct_report_count integer not null check (distinct_report_count > 0),
  primary key (target_type, target_id)
);
alter table public.content_report_counts enable row level security;
revoke all on public.content_report_counts from public, anon, authenticated;

create table public.content_review_events (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('post', 'profile')),
  target_id uuid not null,
  distinct_report_count integer not null check (distinct_report_count >= 10),
  reason text not null,
  triggered_at timestamptz not null default now(),
  unique (target_type, target_id)
);

create index content_review_events_time_idx
  on public.content_review_events (triggered_at desc);
alter table public.content_review_events enable row level security;
revoke all on public.content_review_events from public, anon, authenticated;
grant select on public.content_review_events to authenticated;

create policy "Admins can read content review events"
  on public.content_review_events for select
  to authenticated
  using (public.is_current_admin());

create function public.validate_content_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_type = 'post' then
    if not exists (select 1 from public.posts where id = new.target_id) then
      raise exception 'The reported post no longer exists.';
    end if;
  elsif not exists (select 1 from public.profiles where id = new.target_id) then
    raise exception 'The reported profile no longer exists.';
  end if;

  if new.target_type = 'profile' and new.target_id = new.reporter_id then
    raise exception 'You cannot report your own profile.';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_content_report() from public;

create trigger validate_content_report_before_insert
  before insert on public.content_reports
  for each row execute procedure public.validate_content_report();

create function public.audit_content_report_threshold()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  distinct_reports integer;
begin
  insert into public.content_report_counts (
    target_type, target_id, distinct_report_count
  )
  values (new.target_type, new.target_id, 1)
  on conflict (target_type, target_id)
  do update set distinct_report_count = public.content_report_counts.distinct_report_count + 1
  returning distinct_report_count into distinct_reports;

  if distinct_reports >= 10 then
    insert into public.content_review_events (
      target_type, target_id, distinct_report_count, reason
    )
    values (
      new.target_type,
      new.target_id,
      distinct_reports,
      'Ten distinct users reported this item; human review required.'
    )
    on conflict (target_type, target_id) do nothing;
  end if;

  return new;
end;
$$;
revoke all on function public.audit_content_report_threshold() from public;

create trigger audit_content_report_threshold_after_insert
  after insert on public.content_reports
  for each row execute procedure public.audit_content_report_threshold();

create function public.prevent_content_audit_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Report and content review records are append-only.';
end;
$$;
revoke all on function public.prevent_content_audit_changes() from public;

create trigger content_reports_are_immutable
  before update or delete on public.content_reports
  for each row execute procedure public.prevent_content_audit_changes();
create trigger content_reports_cannot_be_truncated
  before truncate on public.content_reports
  for each statement execute procedure public.prevent_content_audit_changes();
create trigger content_review_events_are_immutable
  before update or delete on public.content_review_events
  for each row execute procedure public.prevent_content_audit_changes();
create trigger content_review_events_cannot_be_truncated
  before truncate on public.content_review_events
  for each statement execute procedure public.prevent_content_audit_changes();
