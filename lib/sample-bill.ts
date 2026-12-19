import type { Bill } from "./split/types";

/** The worked example from the architecture deck. Costs $0 to demo. */
export const SAMPLE_BILL: Bill = {
  restaurant: "Spice Route, Connaught Place",
  date: "2026-12-19",
  items: [
    { id: "i1", name: "Paneer Tikka", qty: 1, amount: 32000, category: "food" },
    { id: "i2", name: "Garlic Naan", qty: 2, amount: 12000, category: "food" },
    { id: "i3", name: "Chicken Biryani", qty: 1, amount: 38000, category: "food" },
    { id: "i4", name: "Kingfisher Beer 650ml", qty: 1, amount: 30000, category: "liquor" },
  ],
  discounts: [{ id: "d1", label: "Food discount 10%", amount: 8200, appliesTo: "food" }],
  charges: [
    { id: "c1", kind: "service", label: "Service charge 5%", rate: 5, amount: 5190, appliesTo: "all" },
    { id: "c2", kind: "cgst", label: "CGST 2.5%", rate: 2.5, amount: 1845, appliesTo: "nonliquor" },
    { id: "c3", kind: "sgst", label: "SGST 2.5%", rate: 2.5, amount: 1845, appliesTo: "nonliquor" },
    { id: "c4", kind: "vat", label: "VAT 10% (liquor)", rate: 10, amount: 3000, appliesTo: "liquor" },
  ],
  roundOff: 20,
  printedTotal: 115700,
};

export const SAMPLE_OCR_TEXT = `SPICE ROUTE
Connaught Place, New Delhi
GSTIN 07ABCDE1234F1Z5
Date: 19/12/2026  Table 7
Item            Qty   Rate    Amount
PNR TKKA         1   320.00   320.00
GRLC NAAN        2    60.00   120.00
CHKN BIRYANI     1   380.00   380.00
KF BEER 650ML    1   300.00   300.00
Sub Total                    1120.00
Discount 10% (Food)           -82.00
Service Charge 5%              51.90
CGST @2.5%                     18.45
SGST @2.5%                     18.45
VAT @10% (Liquor)              30.00
Round Off                       0.20
Grand Total                  1157.00
Thank you! Visit again`;

export const SAMPLE_PEOPLE = [
  { name: "You", note: "I had the paneer tikka and half the garlic naan" },
  { name: "Riya", note: "maine aadha garlic naan aur aadhi biryani khayi" },
  { name: "Aman", note: "I had the beer and half the biryani" },
];
