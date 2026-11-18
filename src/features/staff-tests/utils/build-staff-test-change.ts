import type { StaffTest } from '../types/staff-test';

type Requirement = '' | 'yes' | 'no';

export type StaffTestFormValues = Readonly<{
  slug: string;
  nameBn: string;
  nameEn: string;
  departmentId: string;
  explanationBn: string;
  explanationEn: string;
  roomId: string;
  paymentRoomId: string;
  operatingHoursBn: string;
  operatingHoursEn: string;
  sampleCollectionHoursBn: string;
  sampleCollectionHoursEn: string;
  reportDeliveryBn: string;
  reportDeliveryEn: string;
  fastingRequired: Requirement;
  tokenRequired: Requirement;
  appointmentRequired: Requirement;
  costType: '' | 'free' | 'subsidized' | 'paid';
  costAmount: string;
  priceSource: string;
  priceVerified: boolean;
  isActive: boolean;
}>;

const banglaDigits = '০১২৩৪৫৬৭৮৯';

function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(banglaDigits.indexOf(digit)));
}

function optionalText(value: string): string | null {
  return value.trim() === '' ? null : value;
}

function optionalId(value: string): string | null {
  return value === '' ? null : value;
}

function toRequirement(value: boolean | null): Requirement {
  return value === null ? '' : value ? 'yes' : 'no';
}

function fromRequirement(value: Requirement): boolean | null {
  return value === '' ? null : value === 'yes';
}

function parseAmount(value: string): number | null {
  const normalized = toAsciiDigits(value.trim());

  if (normalized === '') {
    return null;
  }

  return /^\d{1,8}(\.\d{1,2})?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export function getStaffTestFormValues(test: StaffTest | null): StaffTestFormValues {
  return {
    slug: test?.slug ?? '',
    nameBn: test?.name_bn ?? '',
    nameEn: test?.name_en ?? '',
    departmentId: test?.department_id ?? '',
    explanationBn: test?.explanation_bn ?? '',
    explanationEn: test?.explanation_en ?? '',
    roomId: test?.room_id ?? '',
    paymentRoomId: test?.payment_room_id ?? '',
    operatingHoursBn: test?.operating_hours_bn ?? '',
    operatingHoursEn: test?.operating_hours_en ?? '',
    sampleCollectionHoursBn: test?.sample_collection_hours_bn ?? '',
    sampleCollectionHoursEn: test?.sample_collection_hours_en ?? '',
    reportDeliveryBn: test?.report_delivery_bn ?? '',
    reportDeliveryEn: test?.report_delivery_en ?? '',
    fastingRequired: toRequirement(test?.fasting_required ?? null),
    tokenRequired: toRequirement(test?.token_required ?? null),
    appointmentRequired: toRequirement(test?.appointment_required ?? null),
    costType: test?.cost_type ?? '',
    costAmount:
      test === null || test.cost_type === 'free' || test.cost_amount === null
        ? ''
        : String(test.cost_amount),
    priceSource: test?.price_source ?? '',
    priceVerified: false,
    isActive: test?.is_active ?? true,
  };
}

export function buildStaffTestChange(
  hospitalId: string,
  test: StaffTest | null,
  values: StaffTestFormValues,
) {
  const costType = values.costType === '' ? null : values.costType;

  return {
    hospitalId,
    testId: test?.test_id ?? null,
    departmentId: values.departmentId,
    roomId: optionalId(values.roomId),
    paymentRoomId: optionalId(values.paymentRoomId),
    slug: values.slug,
    nameBn: values.nameBn,
    nameEn: values.nameEn,
    explanationBn: values.explanationBn,
    explanationEn: values.explanationEn,
    operatingHoursBn: optionalText(values.operatingHoursBn),
    operatingHoursEn: optionalText(values.operatingHoursEn),
    sampleCollectionHoursBn: optionalText(values.sampleCollectionHoursBn),
    sampleCollectionHoursEn: optionalText(values.sampleCollectionHoursEn),
    reportDeliveryBn: optionalText(values.reportDeliveryBn),
    reportDeliveryEn: optionalText(values.reportDeliveryEn),
    fastingRequired: fromRequirement(values.fastingRequired),
    tokenRequired: fromRequirement(values.tokenRequired),
    appointmentRequired: fromRequirement(values.appointmentRequired),
    costType,
    costAmount: costType === null ? null : costType === 'free' ? 0 : parseAmount(values.costAmount),
    priceSource: costType === null ? null : optionalText(values.priceSource),
    priceVerified: costType !== null && values.priceVerified,
    isActive: values.isActive,
    expectedRevision: test?.revision ?? null,
  };
}
