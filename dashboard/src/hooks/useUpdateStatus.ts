import type { UpdateStatus } from "../api/modules/update";

// Do not read legacy cached releases, poll the network or show an upgrade badge.
export function useUpdateStatus() {
  return { status: null as UpdateStatus | null, hasUpdate: false };
}
