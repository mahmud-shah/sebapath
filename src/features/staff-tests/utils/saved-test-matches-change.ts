import type { StaffTest, StaffTestChange } from '../types/staff-test';

export function savedTestMatchesChange(test: StaffTest, change: StaffTestChange): boolean {
  const previousRevision = change.expectedRevision;
  const validRevision =
    previousRevision === null
      ? test.revision === 0
      : test.revision === previousRevision ||
        (previousRevision < Number.MAX_SAFE_INTEGER && test.revision === previousRevision + 1);

  const validVerification = !change.priceVerified || test.price_verified_at !== null;

  return (
    test.hospital_id === change.hospitalId &&
    (change.testId === null || test.test_id === change.testId) &&
    test.department_id === change.departmentId &&
    test.room_id === change.roomId &&
    test.payment_room_id === change.paymentRoomId &&
    test.slug === change.slug &&
    test.name_bn === change.nameBn &&
    test.name_en === change.nameEn &&
    test.explanation_bn === change.explanationBn &&
    test.explanation_en === change.explanationEn &&
    test.operating_hours_bn === change.operatingHoursBn &&
    test.operating_hours_en === change.operatingHoursEn &&
    test.sample_collection_hours_bn === change.sampleCollectionHoursBn &&
    test.sample_collection_hours_en === change.sampleCollectionHoursEn &&
    test.report_delivery_bn === change.reportDeliveryBn &&
    test.report_delivery_en === change.reportDeliveryEn &&
    test.fasting_required === change.fastingRequired &&
    test.token_required === change.tokenRequired &&
    test.appointment_required === change.appointmentRequired &&
    test.cost_type === change.costType &&
    test.cost_amount === change.costAmount &&
    test.price_source === change.priceSource &&
    test.is_active === change.isActive &&
    validVerification &&
    validRevision
  );
}
