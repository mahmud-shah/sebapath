begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.staff_invites (
  invite_id uuid primary key default gen_random_uuid(),
  token_hash bytea not null,
  email text not null,
  hospital_id uuid not null,
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  status text not null default 'pending',
  accepted_user_id uuid,
  accepted_at timestamptz,
  revoked_by uuid,
  revoked_at timestamptz,

  constraint staff_invites_token_hash_unique unique (token_hash),
  constraint staff_invites_token_hash_valid check (octet_length(token_hash) = 32),
  constraint staff_invites_email_valid check (
    email = lower(btrim(email))
    and char_length(email) between 3 and 320
    and email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
  ),
  constraint staff_invites_expiry_valid check (expires_at > created_at),
  constraint staff_invites_status_valid check (
    status in ('pending', 'accepted', 'revoked')
  ),
  constraint staff_invites_state_valid check (
    (
      status = 'pending'
      and accepted_user_id is null
      and accepted_at is null
      and revoked_by is null
      and revoked_at is null
    )
    or (
      status = 'accepted'
      and accepted_user_id is not null
      and accepted_at is not null
      and revoked_by is null
      and revoked_at is null
    )
    or (
      status = 'revoked'
      and accepted_user_id is null
      and accepted_at is null
      and revoked_by is not null
      and revoked_at is not null
    )
  ),
  constraint staff_invites_hospital_fk
    foreign key (hospital_id)
    references public.hospitals (hospital_id)
    on delete restrict
);

create unique index staff_invites_pending_email_idx
on sebapath_private.staff_invites (email)
where status = 'pending';

create index staff_invites_hospital_created_idx
on sebapath_private.staff_invites (hospital_id, created_at desc);

alter table sebapath_private.staff_invites
enable row level security;

revoke all on table sebapath_private.staff_invites
from public, anon, authenticated, service_role;

create function public.create_staff_invite(
  p_email text,
  p_hospital_id uuid,
  p_token_hash bytea
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  caller_access jsonb;
  normalized_email text;
  created_invite sebapath_private.staff_invites;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  normalized_email := lower(btrim(p_email));

  if normalized_email is null
    or char_length(normalized_email) not between 3 and 320
    or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
  then
    raise exception using
      errcode = '22023',
      message = 'INVALID_EMAIL';
  end if;

  if p_hospital_id is null
    or p_token_hash is null
    or octet_length(p_token_hash) <> 32
  then
    raise exception using
      errcode = '22023',
      message = 'INVALID_STAFF_INVITE';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id
  for key share;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  if exists (
    select 1
    from auth.users as account
    where lower(account.email) = normalized_email
      and account.deleted_at is null
  ) then
    raise exception using
      errcode = '22023',
      message = 'STAFF_ACCOUNT_EXISTS';
  end if;

  update sebapath_private.staff_invites
  set
    status = 'revoked',
    revoked_by = (caller_access ->> 'user_id')::uuid,
    revoked_at = clock_timestamp()
  where email = normalized_email
    and status = 'pending';

  begin
    insert into sebapath_private.staff_invites (
      token_hash,
      email,
      hospital_id,
      created_by,
      expires_at
    )
    values (
      p_token_hash,
      normalized_email,
      p_hospital_id,
      (caller_access ->> 'user_id')::uuid,
      clock_timestamp() + interval '48 hours'
    )
    returning * into created_invite;
  exception
    when unique_violation then
      raise exception using
        errcode = 'P0001',
        message = 'STAFF_INVITE_CONFLICT';
  end;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'invite_id', created_invite.invite_id,
    'email', created_invite.email,
    'hospital_id', created_invite.hospital_id,
    'expires_at', created_invite.expires_at
  );
end;
$$;

revoke all on function public.create_staff_invite(text, uuid, bytea)
from public, anon, authenticated, service_role;

grant execute on function public.create_staff_invite(text, uuid, bytea)
to authenticated;

create function public.get_staff_invites(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  pending_invites jsonb;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_HOSPITAL_ID';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'invite_id', listed.invite_id,
        'email', listed.email,
        'created_at', listed.created_at,
        'expires_at', listed.expires_at,
        'expired', listed.expires_at <= clock_timestamp()
      )
      order by listed.created_at desc, listed.invite_id desc
    ),
    '[]'::jsonb
  )
  into pending_invites
  from (
    select invite.invite_id, invite.email, invite.created_at, invite.expires_at
    from sebapath_private.staff_invites as invite
    where invite.hospital_id = p_hospital_id
      and invite.status = 'pending'
    order by invite.created_at desc, invite.invite_id desc
    limit 100
  ) as listed;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'invites', pending_invites
  );
end;
$$;

revoke all on function public.get_staff_invites(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_invites(uuid)
to authenticated;

create function public.revoke_staff_invite(
  p_hospital_id uuid,
  p_invite_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  caller_access jsonb;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null or p_invite_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_STAFF_INVITE';
  end if;

  update sebapath_private.staff_invites
  set
    status = 'revoked',
    revoked_by = (caller_access ->> 'user_id')::uuid,
    revoked_at = clock_timestamp()
  where invite_id = p_invite_id
    and hospital_id = p_hospital_id
    and status = 'pending';

  if not found then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.revoke_staff_invite(uuid, uuid)
from public, anon, authenticated, service_role;

grant execute on function public.revoke_staff_invite(uuid, uuid)
to authenticated;

create function public.get_staff_invite_by_token(p_token_hash bytea)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_invite record;
begin
  if p_token_hash is null or octet_length(p_token_hash) <> 32 then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_UNAVAILABLE';
  end if;

  select
    invite.invite_id,
    invite.email,
    invite.expires_at,
    hospital.hospital_id,
    hospital.name_bn,
    hospital.name_en
  into found_invite
  from sebapath_private.staff_invites as invite
  join public.hospitals as hospital
    on hospital.hospital_id = invite.hospital_id
  where invite.token_hash = p_token_hash
    and invite.status = 'pending'
    and invite.expires_at > clock_timestamp();

  if not found then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_UNAVAILABLE';
  end if;

  return jsonb_build_object(
    'invite_id', found_invite.invite_id,
    'email', found_invite.email,
    'expires_at', found_invite.expires_at,
    'hospital_id', found_invite.hospital_id,
    'hospital_name_bn', found_invite.name_bn,
    'hospital_name_en', found_invite.name_en
  );
end;
$$;

revoke all on function public.get_staff_invite_by_token(bytea)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_invite_by_token(bytea)
to service_role;

create function public.complete_staff_invite(
  p_token_hash bytea,
  p_user_id uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  claimed_invite sebapath_private.staff_invites;
  previous_active boolean;
  previous_revision bigint;
  next_revision bigint;
begin
  if p_token_hash is null
    or octet_length(p_token_hash) <> 32
    or p_user_id is null
  then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_UNAVAILABLE';
  end if;

  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000',
      message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  select *
  into claimed_invite
  from sebapath_private.staff_invites as invite
  where invite.token_hash = p_token_hash
    and invite.status = 'pending'
    and invite.expires_at > clock_timestamp()
  for update;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_UNAVAILABLE';
  end if;

  -- The invite carries its creator's authority, so it lapses with it.
  perform 1
  from sebapath_private.super_admins as membership
  where membership.user_id = claimed_invite.created_by
    and membership.is_active = true;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_UNAVAILABLE';
  end if;

  perform 1
  from auth.users as account
  where account.id = p_user_id
    and lower(account.email) = claimed_invite.email
    and account.email_confirmed_at is not null
    and account.email_confirmed_at <= clock_timestamp()
    and account.is_anonymous = false
    and account.deleted_at is null
    and (
      account.banned_until is null
      or account.banned_until <= clock_timestamp()
    )
  for update;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'STAFF_INVITE_USER_MISMATCH';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = claimed_invite.hospital_id
  for key share;

  select membership.is_active, membership.revision
  into previous_active, previous_revision
  from public.hospital_admins as membership
  where membership.hospital_id = claimed_invite.hospital_id
    and membership.user_id = p_user_id
  for update;

  if not found then
    next_revision := 0;

    insert into public.hospital_admins (
      hospital_id,
      user_id,
      is_active,
      revision
    )
    values (
      claimed_invite.hospital_id,
      p_user_id,
      true,
      next_revision
    );
  elsif not previous_active then
    next_revision := previous_revision + 1;

    update public.hospital_admins
    set
      is_active = true,
      revision = next_revision
    where hospital_id = claimed_invite.hospital_id
      and user_id = p_user_id;
  end if;

  if next_revision is not null then
    insert into sebapath_private.hospital_admin_audit_log (
      actor_user_id,
      target_user_id,
      hospital_id,
      previous_active,
      next_active,
      previous_revision,
      next_revision
    )
    values (
      claimed_invite.created_by,
      p_user_id,
      claimed_invite.hospital_id,
      previous_active,
      true,
      previous_revision,
      next_revision
    );
  end if;

  update sebapath_private.staff_invites
  set
    status = 'accepted',
    accepted_user_id = p_user_id,
    accepted_at = clock_timestamp()
  where invite_id = claimed_invite.invite_id;

  return claimed_invite.hospital_id;
end;
$$;

revoke all on function public.complete_staff_invite(bytea, uuid)
from public, anon, authenticated, service_role;

grant execute on function public.complete_staff_invite(bytea, uuid)
to service_role;

commit;
