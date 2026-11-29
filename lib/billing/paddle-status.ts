/** Paddle statuses that grant paid access immediately (no grace window). */
export const ENTITLED_PADDLE_STATUSES = ["active", "trialing"] as const;

export type EntitledPaddleStatus = (typeof ENTITLED_PADDLE_STATUSES)[number];

export function isEntitledPaddleStatus(status: string | null | undefined): status is EntitledPaddleStatus {
  return status === "active" || status === "trialing";
}
