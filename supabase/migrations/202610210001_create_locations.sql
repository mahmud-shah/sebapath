begin;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.statement_timestamp();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;

create table public.hospitals (
  hospital_id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_bn text not null,
  name_en text not null,
  helpline text,
  helpline_verified_at timestamptz,
  is_demo boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint hospitals_slug_valid check (
    char_length(slug) between 2 and 80
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint hospitals_name_bn_valid check (
    char_length(btrim(name_bn)) between 1 and 200
  ),
  constraint hospitals_name_en_valid check (
    char_length(btrim(name_en)) between 1 and 200
  ),
  constraint hospitals_helpline_valid check (
    helpline is null
    or char_length(btrim(helpline)) between 1 and 40
  ),
  constraint hospitals_helpline_verification_required check (
    (helpline is null and helpline_verified_at is null)
    or (helpline is not null and helpline_verified_at is not null)
  )
);

create table public.departments (
  department_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  slug text not null,
  name_bn text not null,
  name_en text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint departments_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,
  constraint departments_hospital_department_unique
    unique (hospital_id, department_id),
  constraint departments_hospital_slug_unique
    unique (hospital_id, slug),
  constraint departments_slug_valid check (
    char_length(slug) between 2 and 80
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint departments_name_bn_valid check (
    char_length(btrim(name_bn)) between 1 and 160
  ),
  constraint departments_name_en_valid check (
    char_length(btrim(name_en)) between 1 and 160
  )
);

create table public.rooms (
  room_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  department_id uuid,
  slug text not null,
  name_bn text not null,
  name_en text not null,
  building_name_bn text not null,
  building_name_en text not null,
  floor_number smallint not null,
  floor_label_bn text not null,
  floor_label_en text not null,
  room_number text not null,
  landmark_bn text,
  landmark_en text,
  directions_bn text,
  directions_en text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint rooms_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,
  constraint rooms_department_same_hospital_fk
    foreign key (hospital_id, department_id)
    references public.departments (hospital_id, department_id)
    on delete restrict,
  constraint rooms_hospital_room_unique
    unique (hospital_id, room_id),
  constraint rooms_hospital_slug_unique
    unique (hospital_id, slug),
  constraint rooms_slug_valid check (
    char_length(slug) between 2 and 80
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint rooms_name_bn_valid check (
    char_length(btrim(name_bn)) between 1 and 160
  ),
  constraint rooms_name_en_valid check (
    char_length(btrim(name_en)) between 1 and 160
  ),
  constraint rooms_building_name_bn_valid check (
    char_length(btrim(building_name_bn)) between 1 and 160
  ),
  constraint rooms_building_name_en_valid check (
    char_length(btrim(building_name_en)) between 1 and 160
  ),
  constraint rooms_floor_label_bn_valid check (
    char_length(btrim(floor_label_bn)) between 1 and 80
  ),
  constraint rooms_floor_label_en_valid check (
    char_length(btrim(floor_label_en)) between 1 and 80
  ),
  constraint rooms_room_number_valid check (
    char_length(btrim(room_number)) between 1 and 40
  ),
  constraint rooms_landmark_pair_valid check (
    (landmark_bn is null and landmark_en is null)
    or (
      landmark_bn is not null
      and landmark_en is not null
      and char_length(btrim(landmark_bn)) between 1 and 500
      and char_length(btrim(landmark_en)) between 1 and 500
    )
  ),
  constraint rooms_directions_pair_valid check (
    (directions_bn is null and directions_en is null)
    or (
      directions_bn is not null
      and directions_en is not null
      and char_length(btrim(directions_bn)) between 1 and 2000
      and char_length(btrim(directions_en)) between 1 and 2000
    )
  )
);

create index rooms_hospital_department_idx
  on public.rooms (hospital_id, department_id);

create trigger hospitals_set_updated_at
before update on public.hospitals
for each row execute function public.set_updated_at();

create trigger departments_set_updated_at
before update on public.departments
for each row execute function public.set_updated_at();

create trigger rooms_set_updated_at
before update on public.rooms
for each row execute function public.set_updated_at();

alter table public.hospitals enable row level security;
alter table public.departments enable row level security;
alter table public.rooms enable row level security;

revoke all on table public.hospitals from anon, authenticated;
revoke all on table public.departments from anon, authenticated;
revoke all on table public.rooms from anon, authenticated;

commit;