begin;

create table public.broker_reports (
  report_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  room_id uuid,
  category text not null,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint broker_reports_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,

  constraint broker_reports_room_same_hospital_fk
    foreign key (hospital_id, room_id)
    references public.rooms (hospital_id, room_id)
    on delete restrict,

  constraint broker_reports_category_valid check (
    category in (
      'broker_solicitation',
      'overcharging',
      'unofficial_payment'
    )
  ),

  constraint broker_reports_status_valid check (
    status in ('new', 'reviewed', 'closed')
  )
);

create table public.hospital_admins (
  hospital_id uuid not null,
  user_id uuid not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint hospital_admins_pk
    primary key (hospital_id, user_id),

  constraint hospital_admins_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,

  constraint hospital_admins_user_fk
    foreign key (user_id)
    references auth.users (id)
    on delete cascade
);

create index broker_reports_hospital_room_idx
  on public.broker_reports (hospital_id, room_id);

create index broker_reports_hospital_status_created_idx
  on public.broker_reports (
    hospital_id,
    status,
    created_at desc
  );

create index hospital_admins_user_idx
  on public.hospital_admins (user_id);

create trigger broker_reports_set_updated_at
before update on public.broker_reports
for each row execute function public.set_updated_at();

create trigger hospital_admins_set_updated_at
before update on public.hospital_admins
for each row execute function public.set_updated_at();

alter table public.broker_reports enable row level security;
alter table public.hospital_admins enable row level security;

revoke all on table
  public.broker_reports,
  public.hospital_admins
from anon, authenticated;

commit;