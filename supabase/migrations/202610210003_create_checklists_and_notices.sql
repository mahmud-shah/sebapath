begin;

create table public.checklist_items (
  item_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  slug text not null,
  name_bn text not null,
  name_en text not null,
  description_bn text,
  description_en text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint checklist_items_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,

  constraint checklist_items_hospital_item_unique
    unique (hospital_id, item_id),

  constraint checklist_items_hospital_slug_unique
    unique (hospital_id, slug),

  constraint checklist_items_slug_valid check (
    char_length(slug) between 2 and 120
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),

  constraint checklist_items_name_bn_valid check (
    char_length(btrim(name_bn)) between 1 and 240
  ),

  constraint checklist_items_name_en_valid check (
    char_length(btrim(name_en)) between 1 and 240
  ),

  constraint checklist_items_description_pair_valid check (
    (description_bn is null and description_en is null)
    or (
      description_bn is not null
      and description_en is not null
      and char_length(btrim(description_bn)) between 1 and 1000
      and char_length(btrim(description_en)) between 1 and 1000
    )
  )
);

create table public.test_checklist_items (
  hospital_id uuid not null,
  test_id uuid not null,
  item_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint test_checklist_items_pk
    primary key (hospital_id, test_id, item_id),

  constraint test_checklist_items_test_same_hospital_fk
    foreign key (hospital_id, test_id)
    references public.tests (hospital_id, test_id)
    on delete cascade,

  constraint test_checklist_items_item_same_hospital_fk
    foreign key (hospital_id, item_id)
    references public.checklist_items (hospital_id, item_id)
    on delete restrict
);

create table public.notices (
  notice_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  test_id uuid,
  room_id uuid,
  title_bn text not null,
  title_en text not null,
  message_bn text not null,
  message_en text not null,
  notice_type text not null default 'general',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notices_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,

  constraint notices_test_same_hospital_fk
    foreign key (hospital_id, test_id)
    references public.tests (hospital_id, test_id)
    on delete restrict,

  constraint notices_room_same_hospital_fk
    foreign key (hospital_id, room_id)
    references public.rooms (hospital_id, room_id)
    on delete restrict,

  constraint notices_title_bn_valid check (
    char_length(btrim(title_bn)) between 1 and 240
  ),

  constraint notices_title_en_valid check (
    char_length(btrim(title_en)) between 1 and 240
  ),

  constraint notices_message_bn_valid check (
    char_length(btrim(message_bn)) between 1 and 3000
  ),

  constraint notices_message_en_valid check (
    char_length(btrim(message_en)) between 1 and 3000
  ),

  constraint notices_type_valid check (
    notice_type in (
      'general',
      'service_unavailable',
      'schedule_change',
      'relocation'
    )
  ),

  constraint notices_time_window_valid check (
    ends_at is null or ends_at > starts_at
  )
);

create index test_checklist_items_hospital_item_idx
  on public.test_checklist_items (hospital_id, item_id);

create index notices_hospital_test_idx
  on public.notices (hospital_id, test_id);

create index notices_hospital_room_idx
  on public.notices (hospital_id, room_id);

create index notices_hospital_active_start_idx
  on public.notices (hospital_id, is_active, starts_at);

create trigger checklist_items_set_updated_at
before update on public.checklist_items
for each row execute function public.set_updated_at();

create trigger test_checklist_items_set_updated_at
before update on public.test_checklist_items
for each row execute function public.set_updated_at();

create trigger notices_set_updated_at
before update on public.notices
for each row execute function public.set_updated_at();

alter table public.checklist_items enable row level security;
alter table public.test_checklist_items enable row level security;
alter table public.notices enable row level security;

revoke all on table
  public.checklist_items,
  public.test_checklist_items,
  public.notices
from anon, authenticated;

commit;