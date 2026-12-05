// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffApiConfig } from '@/shared/config/staff-api';
import { staffInvitesConfig } from '@/shared/config/staff-invites';

import { fetchStaffInvites } from './fetch-staff-invites';
import { openStaffInviteLink } from './open-staff-invite-link';
import { sendStaffInvite } from './send-staff-invite';
import { sendStaffInviteAcceptance } from './send-staff-invite-acceptance';
import { sendStaffInviteRevoke } from './send-staff-invite-revoke';

const fetchMock = vi.fn<typeof fetch>();
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const inviteId = 'c0000000-0000-4000-8000-00000000000a';
const token = 'Ab9_-'.repeat(8) + 'xyz';
const password = 'correct horse battery';
const expiresAt = '2026-12-07T10:00:00.123456+00:00';
const invite = {
  invite_id: inviteId,
  email: 'staff@example.org',
  created_at: '2026-12-05T10:00:00.123456+00:00',
  expires_at: expiresAt,
  expired: false,
};
const opened = {
  email: 'staff@example.org',
  expiresAt,
  hospitalNameBn: 'ঢাকা মেডিকেল',
  hospitalNameEn: 'Dhaka Medical',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function created(inviteUrl = `${window.location.origin}${staffInvitesConfig.pagePath}#${token}`) {
  return { inviteId, email: 'staff@example.org', expiresAt, inviteUrl };
}

function sentBody() {
  return JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as unknown;
}

describe('staff invite client services', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetchStaffInvites', () => {
    it('lists the invites of a hospital', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { invites: [invite] } }));

      await expect(fetchStaffInvites({ hospitalId: hospitalId.toUpperCase() })).resolves.toEqual({
        status: 'resolved',
        data: [invite],
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        `${staffApiConfig.staffInvitesPath}?hospitalId=${hospitalId}`,
      );
    });

    it.each([
      [401, 'AUTHENTICATION_REQUIRED', 'signed-out'],
      [403, 'SUPER_ADMIN_REQUIRED', 'forbidden'],
      [404, 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
      [503, 'OTHER', 'unavailable'],
    ])('maps HTTP %s %s to %s', async (status, code, expected) => {
      fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

      await expect(fetchStaffInvites({ hospitalId })).resolves.toEqual({ status: expected });
    });

    it('rejects an invalid hospital without fetching', async () => {
      await expect(fetchStaffInvites({ hospitalId: 'x' })).resolves.toEqual({ status: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('sendStaffInvite', () => {
    it('creates an invite for the normalized email', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: created() }));

      await expect(sendStaffInvite({ hospitalId, email: ' Staff@Example.org ' })).resolves.toEqual({
        status: 'created',
        data: created(),
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(staffApiConfig.staffInvitesPath);
      expect(sentBody()).toEqual({ hospitalId, email: 'staff@example.org' });
    });

    it.each([
      {
        name: 'another origin',
        url: `https://example.invalid${staffInvitesConfig.pagePath}#${token}`,
      },
      { name: 'another path', url: `${window.location.origin}/staff#${token}` },
      {
        name: 'a query string',
        url: `${window.location.origin}${staffInvitesConfig.pagePath}?a=1#${token}`,
      },
      { name: 'a short token', url: `${window.location.origin}${staffInvitesConfig.pagePath}#abc` },
      { name: 'no token', url: `${window.location.origin}${staffInvitesConfig.pagePath}` },
      { name: 'not a URL', url: 'link' },
    ])('distrusts a link with $name', async ({ url }) => {
      fetchMock.mockResolvedValue(jsonResponse({ data: created(url) }));

      await expect(sendStaffInvite({ hospitalId, email: 'staff@example.org' })).resolves.toEqual({
        status: 'outcome-unknown',
      });
    });

    it('distrusts an invite for another email', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ data: { ...created(), email: 'other@example.org' } }),
      );

      await expect(sendStaffInvite({ hospitalId, email: 'staff@example.org' })).resolves.toEqual({
        status: 'outcome-unknown',
      });
    });

    it.each([
      [409, 'STAFF_ACCOUNT_EXISTS', 'account-exists'],
      [409, 'STAFF_INVITE_CONFLICT', 'conflict'],
      [400, 'INVALID_STAFF_INVITE', 'invalid'],
      [403, 'MFA_REQUIRED', 'mfa-required'],
      [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
      [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
      [500, 'OTHER', 'outcome-unknown'],
    ])('maps HTTP %s %s to %s', async (status, code, expected) => {
      fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

      await expect(sendStaffInvite({ hospitalId, email: 'staff@example.org' })).resolves.toEqual({
        status: expected,
      });
    });

    it('treats a lost response as an unknown outcome', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await expect(sendStaffInvite({ hospitalId, email: 'staff@example.org' })).resolves.toEqual({
        status: 'outcome-unknown',
      });
    });
  });

  describe('sendStaffInviteRevoke', () => {
    it('revokes an invite', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { revoked: true } }));

      await expect(sendStaffInviteRevoke({ hospitalId, inviteId })).resolves.toEqual({
        status: 'revoked',
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(staffApiConfig.staffInviteRevokePath);
      expect(sentBody()).toEqual({ hospitalId, inviteId });
    });

    it.each([
      [404, 'STAFF_INVITE_NOT_FOUND', 'invite-not-found'],
      [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
      [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
      [500, 'OTHER', 'outcome-unknown'],
    ])('maps HTTP %s %s to %s', async (status, code, expected) => {
      fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

      await expect(sendStaffInviteRevoke({ hospitalId, inviteId })).resolves.toEqual({
        status: expected,
      });
    });
  });

  describe('openStaffInviteLink', () => {
    it('opens an invite by its token', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: opened }));

      await expect(openStaffInviteLink({ token })).resolves.toEqual({
        status: 'opened',
        data: opened,
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(staffApiConfig.staffInviteOpenPath);
      expect(sentBody()).toEqual({ token });
    });

    it.each([
      [410, 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
      [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
      [500, 'OTHER', 'unavailable'],
    ])('maps HTTP %s %s to %s', async (status, code, expected) => {
      fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

      await expect(openStaffInviteLink({ token })).resolves.toEqual({ status: expected });
    });

    it.each([null, 'abc'])('rejects the token %j without fetching', async (value) => {
      await expect(openStaffInviteLink({ token: value })).resolves.toEqual({ status: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('sendStaffInviteAcceptance', () => {
    it('sends only the token and password', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: { accepted: true } }));

      await expect(sendStaffInviteAcceptance({ token, password })).resolves.toEqual({
        status: 'accepted',
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(staffApiConfig.staffInviteAcceptPath);
      expect(sentBody()).toEqual({ token, password });
    });

    it.each([
      [410, 'STAFF_INVITE_UNAVAILABLE', 'invite-unavailable'],
      [409, 'STAFF_ACCOUNT_EXISTS', 'account-exists'],
      [422, 'WEAK_PASSWORD', 'weak-password'],
      [503, 'STAFF_INVITES_UNAVAILABLE', 'unavailable'],
      [503, 'STAFF_INVITE_OUTCOME_UNKNOWN', 'outcome-unknown'],
      [500, 'OTHER', 'outcome-unknown'],
    ])('maps HTTP %s %s to %s', async (status, code, expected) => {
      fetchMock.mockResolvedValue(jsonResponse({ error: { code } }, status));

      await expect(sendStaffInviteAcceptance({ token, password })).resolves.toEqual({
        status: expected,
      });
    });

    it('treats a lost response as an unknown outcome', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await expect(sendStaffInviteAcceptance({ token, password })).resolves.toEqual({
        status: 'outcome-unknown',
      });
    });

    it('rejects a short password without sending', async () => {
      await expect(sendStaffInviteAcceptance({ token, password: 'short' })).resolves.toEqual({
        status: 'invalid',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
