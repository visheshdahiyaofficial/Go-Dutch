import type { Bill, Claim } from "./split/types";

export interface BillParticipant {
  id: string;
  name: string;
  upiId?: string | null;
  userId?: string | null;
  guest?: boolean;
}

/** by = who made the claim; src tells voice-note claims (replaced by the next note) from taps. */
export type TaggedClaim = Claim & { by: string; src?: "voice" | "tap" };

export interface BillState {
  id: string;
  token: string;
  status: string;
  ocrSource: string | null;
  bill: Bill;
  participants: BillParticipant[];
  claims: TaggedClaim[];
  transcripts: Record<string, string>;
  payers: Record<string, number>;
  tip: { amount: number; mode: "equal" | "proportional" };
  groupId: string | null;
  expenseId: string | null;
  createdBy: string | null;
  updatedAt: string;
}
