import type { PlayerRecord } from "../db/schema/index.js";

export function isPlayerAssignedToAdmin(
  player: Pick<PlayerRecord, "assignedAdminId" | "assignedAdminName">,
  adminId: string,
  adminName: string,
): boolean {
  if (player.assignedAdminId) {
    return player.assignedAdminId === adminId;
  }
  return (
    player.assignedAdminName.trim().toLowerCase() ===
    adminName.trim().toLowerCase()
  );
}
