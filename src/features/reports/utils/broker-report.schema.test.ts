import { describe, expect, it } from 'vitest';

import { reportsConfig } from '@/shared/config/reports';

import { brokerReportSchema } from './broker-report.schema';

const roomId = '30000000-0000-4000-8000-000000000001';

describe('brokerReportSchema', () => {
  it.each(reportsConfig.categories)(
    'accepts category "%s" without requiring a room',
    (category) => {
      expect(brokerReportSchema.parse({ category })).toEqual({
        category,
      });
    },
  );

  it('accepts a valid optional room ID', () => {
    expect(
      brokerReportSchema.parse({
        category: 'overcharging',
        room_id: roomId,
      }),
    ).toEqual({
      category: 'overcharging',
      room_id: roomId,
    });
  });

  it('accepts an explicitly unknown room', () => {
    expect(
      brokerReportSchema.parse({
        category: 'broker_solicitation',
        room_id: null,
      }),
    ).toEqual({
      category: 'broker_solicitation',
      room_id: null,
    });
  });

  it.each(reportsConfig.places)('accepts the place "%s"', (place) => {
    expect(brokerReportSchema.parse({ category: 'overcharging', place })).toEqual({
      category: 'overcharging',
      place,
    });
  });

  it('accepts an explicitly unknown place', () => {
    expect(brokerReportSchema.parse({ category: 'overcharging', place: null })).toEqual({
      category: 'overcharging',
      place: null,
    });
  });

  it.each(['canteen', '', 'Pharmacy', 'main gate'])('rejects the place "%s"', (place) => {
    expect(brokerReportSchema.safeParse({ category: 'overcharging', place }).success).toBe(false);
  });

  it('rejects a room and a place together', () => {
    expect(
      brokerReportSchema.safeParse({
        category: 'overcharging',
        room_id: roomId,
        place: 'pharmacy',
      }).success,
    ).toBe(false);
  });

  it('accepts a place with an explicitly unknown room', () => {
    expect(
      brokerReportSchema.parse({ category: 'overcharging', room_id: null, place: 'pharmacy' }),
    ).toEqual({ category: 'overcharging', room_id: null, place: 'pharmacy' });
  });

  it('rejects an unsupported category', () => {
    expect(
      brokerReportSchema.safeParse({
        category: 'other',
      }).success,
    ).toBe(false);
  });

  it('rejects a malformed room ID', () => {
    expect(
      brokerReportSchema.safeParse({
        category: 'overcharging',
        room_id: 'room-101',
      }).success,
    ).toBe(false);
  });

  it('rejects a missing category', () => {
    expect(brokerReportSchema.safeParse({}).success).toBe(false);
  });

  it.each(['description', 'name', 'phone', 'status', 'hospital_id'])(
    'rejects the unexpected field "%s"',
    (field) => {
      expect(
        brokerReportSchema.safeParse({
          category: 'overcharging',
          [field]: 'unexpected value',
        }).success,
      ).toBe(false);
    },
  );
});
