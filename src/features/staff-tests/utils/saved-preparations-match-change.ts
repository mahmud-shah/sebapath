import type {
  SavedTestPreparations,
  StaffTestPreparationsChange,
} from '../types/staff-test-preparations';

export function savedPreparationsMatchChange(
  saved: SavedTestPreparations,
  change: StaffTestPreparationsChange,
): boolean {
  return (
    saved.hospital_id === change.hospitalId &&
    saved.test_id === change.testId &&
    saved.preparations.length === change.preparations.length &&
    change.preparations.every((step, index) => {
      const savedStep = saved.preparations[index];

      return (
        savedStep !== undefined &&
        savedStep.instruction_bn === step.instructionBn &&
        savedStep.instruction_en === step.instructionEn
      );
    })
  );
}
