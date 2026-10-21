begin;

create table public.tests (
  test_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  department_id uuid not null,
  room_id uuid,
  payment_room_id uuid,
  slug text not null,
  name_bn text not null,
  name_en text not null,
  explanation_bn text not null,
  explanation_en text not null,
  operating_hours_bn text,
  operating_hours_en text,
  sample_collection_hours_bn text,
  sample_collection_hours_en text,
  report_delivery_bn text,
  report_delivery_en text,
  fasting_required boolean,
  token_required boolean,
  appointment_required boolean,
  cost_type text,
  cost_amount numeric(10, 2),
  price_source text,
  price_verified_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tests_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict,

  constraint tests_department_same_hospital_fk
    foreign key (hospital_id, department_id)
    references public.departments (hospital_id, department_id)
    on delete restrict,

  constraint tests_room_same_hospital_fk
    foreign key (hospital_id, room_id)
    references public.rooms (hospital_id, room_id)
    on delete restrict,

  constraint tests_payment_room_same_hospital_fk
    foreign key (hospital_id, payment_room_id)
    references public.rooms (hospital_id, room_id)
    on delete restrict,

  constraint tests_hospital_test_unique
    unique (hospital_id, test_id),

  constraint tests_hospital_slug_unique
    unique (hospital_id, slug),

  constraint tests_slug_valid check (
    char_length(slug) between 2 and 120
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),

  constraint tests_name_bn_valid check (
    char_length(btrim(name_bn)) between 1 and 240
  ),

  constraint tests_name_en_valid check (
    char_length(btrim(name_en)) between 1 and 240
  ),

  constraint tests_explanation_bn_valid check (
    char_length(btrim(explanation_bn)) between 1 and 3000
  ),

  constraint tests_explanation_en_valid check (
    char_length(btrim(explanation_en)) between 1 and 3000
  ),

  constraint tests_operating_hours_pair_valid check (
    (operating_hours_bn is null and operating_hours_en is null)
    or (
      operating_hours_bn is not null
      and operating_hours_en is not null
      and char_length(btrim(operating_hours_bn)) between 1 and 500
      and char_length(btrim(operating_hours_en)) between 1 and 500
    )
  ),

  constraint tests_sample_collection_hours_pair_valid check (
    (
      sample_collection_hours_bn is null
      and sample_collection_hours_en is null
    )
    or (
      sample_collection_hours_bn is not null
      and sample_collection_hours_en is not null
      and char_length(btrim(sample_collection_hours_bn)) between 1 and 500
      and char_length(btrim(sample_collection_hours_en)) between 1 and 500
    )
  ),

  constraint tests_report_delivery_pair_valid check (
    (report_delivery_bn is null and report_delivery_en is null)
    or (
      report_delivery_bn is not null
      and report_delivery_en is not null
      and char_length(btrim(report_delivery_bn)) between 1 and 1000
      and char_length(btrim(report_delivery_en)) between 1 and 1000
    )
  ),

  constraint tests_cost_type_valid check (
    cost_type is null
    or cost_type in ('free', 'subsidized', 'paid')
  ),

  constraint tests_cost_amount_valid check (
    cost_amount is null
    or cost_amount between 0 and 99999999.99
  ),

  constraint tests_cost_consistent check (
    case
      when cost_type is null then
        cost_amount is null
      when cost_type = 'free' then
        cost_amount is not null and cost_amount = 0
      else
        cost_amount is null or cost_amount > 0
    end
  ),

  constraint tests_price_source_valid check (
    price_source is null
    or char_length(btrim(price_source)) between 1 and 1000
  ),

  constraint tests_price_verification_valid check (
    price_verified_at is null
    or (
      cost_amount is not null
      and price_source is not null
    )
  )
);

create table public.test_aliases (
  alias_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  test_id uuid not null,
  alias text not null,
  language text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint test_aliases_test_same_hospital_fk
    foreign key (hospital_id, test_id)
    references public.tests (hospital_id, test_id)
    on delete cascade,

  constraint test_aliases_alias_valid check (
    char_length(btrim(alias)) between 1 and 240
  ),

  constraint test_aliases_language_valid check (
    language in ('bn', 'en', 'banglish')
  )
);

create table public.test_preparations (
  preparation_id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  test_id uuid not null,
  instruction_bn text not null,
  instruction_en text not null,
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint test_preparations_test_same_hospital_fk
    foreign key (hospital_id, test_id)
    references public.tests (hospital_id, test_id)
    on delete cascade,

  constraint test_preparations_order_unique
    unique (hospital_id, test_id, display_order),

  constraint test_preparations_instruction_bn_valid check (
    char_length(btrim(instruction_bn)) between 1 and 1500
  ),

  constraint test_preparations_instruction_en_valid check (
    char_length(btrim(instruction_en)) between 1 and 1500
  ),

  constraint test_preparations_display_order_valid check (
    display_order > 0
  )
);

create index tests_hospital_department_idx
  on public.tests (hospital_id, department_id);

create index tests_hospital_room_idx
  on public.tests (hospital_id, room_id);

create index tests_hospital_payment_room_idx
  on public.tests (hospital_id, payment_room_id);

create unique index test_aliases_unique_name_idx
  on public.test_aliases (
    hospital_id,
    test_id,
    lower(btrim(alias))
  );

create trigger tests_set_updated_at
before update on public.tests
for each row execute function public.set_updated_at();

create trigger test_aliases_set_updated_at
before update on public.test_aliases
for each row execute function public.set_updated_at();

create trigger test_preparations_set_updated_at
before update on public.test_preparations
for each row execute function public.set_updated_at();

alter table public.tests enable row level security;
alter table public.test_aliases enable row level security;
alter table public.test_preparations enable row level security;

revoke all on table
  public.tests,
  public.test_aliases,
  public.test_preparations
from anon, authenticated;

commit;