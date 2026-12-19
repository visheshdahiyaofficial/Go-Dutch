import type { Paise } from "../money";

export type ItemCategory = "food" | "liquor" | "beverage" | "other";
export type Scope = "all" | "food" | "liquor" | "beverage" | "nonliquor";
export type ChargeKind = "cgst" | "sgst" | "igst" | "vat" | "service" | "packaging" | "other";

export interface BillItem {
  id: string;
  name: string;
  qty: number;
  amount: Paise;
  category: ItemCategory;
}

export interface BillCharge {
  id: string;
  kind: ChargeKind;
  label: string;
  rate?: number | null;
  amount: Paise;
  appliesTo: Scope;
}

export interface BillDiscount {
  id: string;
  label: string;
  amount: Paise; // positive number, subtracted
  appliesTo: Scope;
}

export interface Bill {
  restaurant?: string | null;
  date?: string | null;
  items: BillItem[];
  charges: BillCharge[];
  discounts: BillDiscount[];
  roundOff: Paise;
  printedTotal?: Paise | null;
}

export interface Participant {
  id: string;
  name: string;
  upiId?: string | null;
}

/** fraction null = "a share" (split the unclaimed remainder equally with the other null claimers) */
export interface Claim {
  participantId: string;
  itemId: string;
  fraction: number | null;
}

export interface TipInput {
  amount: Paise;
  mode: "equal" | "proportional";
}

export interface PersonShare {
  participantId: string;
  name: string;
  items: { itemId: string; name: string; amount: Paise; fraction: number }[];
  gross: Paise;
  discount: Paise; // positive
  charges: { chargeId: string; label: string; amount: Paise }[];
  tip: Paise;
  roundOff: Paise;
  total: Paise;
}

export interface SplitResult {
  people: PersonShare[];
  grandTotal: Paise;
  unclaimedItemIds: string[];
  partlyClaimedItemIds: string[];
  overclaimedItemIds: string[];
}
