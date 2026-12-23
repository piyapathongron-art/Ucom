import { useState } from "react";
import { REPAIR_STEPS, type RepairRow } from "./types";

// Lightweight per-row status step helper (cash state and modals live at page level).
export function useRepairRowActions({
  row,
  onSetStatus,
}: {
  row: RepairRow;
  onSetStatus: (id: string, status: string) => Promise<void>;
}) {
  const [settingStatus, setSettingStatus] = useState(false);

  const receivedAtStr = new Date(row.received_at).toLocaleDateString("th-TH", {
    dateStyle: "short",
  });

  const currentStepIndex = (REPAIR_STEPS as readonly string[]).indexOf(row.status);
  const isInSteps = currentStepIndex !== -1;
  const nextStep =
    isInSteps && currentStepIndex < REPAIR_STEPS.length - 1
      ? REPAIR_STEPS[currentStepIndex + 1]
      : null;
  const prevStep =
    isInSteps && currentStepIndex > 0 ? REPAIR_STEPS[currentStepIndex - 1] : null;

  async function handleSetStatus(target: string) {
    setSettingStatus(true);
    await onSetStatus(row.id, target);
    setSettingStatus(false);
  }

  return {
    settingStatus,
    receivedAtStr,
    isInSteps,
    nextStep,
    prevStep,
    handleSetStatus,
  };
}
