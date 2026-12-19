# Go Dutch

**Go Dutch splits restaurant bills by who ate what.** Snap the bill, let everyone say what they had in a quick voice note (English or Hindi), and Go Dutch works out each person's exact share — GST, service charge, discount, tip and round-off included, to the paisa — then hands everyone a UPI payment link. Groups, balances, settle up and an activity feed work like Splitwise.

**Use it:** https://go-dutch-beryl.vercel.app

---

## Try it in 30 seconds

1. Open the link on your phone and tap **Try a sample bill without an account**.
2. Add two friends, then tap (or say) who had what.
3. See everyone's exact share and the UPI pay links.

An equal split of the sample lunch (₹1,157) would make one friend quietly overpay ₹138.

## What it does

**Splitting a bill**
- **Scan:** the photo is read *on your phone* (Tesseract.js) and checked: items + charges − discounts + round-off must match the printed total within ₹1. Only if it doesn't add up is the photo sent to **Claude Haiku 5.5**.
- **Review:** every item, tax, service charge and discount is editable, with a live "adds up" check.
- **People, payers and tip:** one or several payers; tip split equally or by what each person ate.
- **Voice notes:** "I had the paneer tikka and half the garlic naan" / "maine aadha garlic naan aur aadhi biryani khayi". A rules parser handles English, Hinglish and Devanagari, fractions ("half", "aadha"), "shared with X" and bill abbreviations ("PNR TKKA" = paneer tikka). Only phrases it can't place go to one batched Haiku call. Browsers without speech recognition hide voice notes and say to use Chrome or Safari.
- **Add people fast:** tap your friends or the group's members to add them, or show a QR code on the People step so everyone joins from their own phone (no account needed). People who join pop into the list live.
- **Tap to claim** any item, or claim on your own phone after joining by QR.
- **The split:** discounts are spread in proportion to what each person ordered, each tax only over the items it applies to (liquor VAT only on drinkers, GST only on food), then tip and round-off. Largest-remainder rounding makes the shares add up to the printed total exactly.
- **Pay:** a UPI deep link and QR for every payment, GPay/PhonePe/Paytm buttons on iPhone, copy UPI ID, and a WhatsApp summary.

**Splitwise-style money tracking**
- Groups with invite links and QR codes, plain-name members who can claim their balance when they join.
- Manual expenses split equally, by exact amounts, percentages or shares; automatic categories.
- Simplified debts (fewest payments), settle up by UPI or cash with the payee confirming receipt.
- Friends tab with per-friend balances, WhatsApp payment reminders.
- Recurring expenses (weekly / monthly) added automatically by a daily Vercel Cron job.
- Activity feed (all / bills / payments) with an unread dot, comments on expenses.
- Spending insights (your share by category and by month) and a receipt vault you can search by restaurant or dish.
- Import members from phone contacts (Chrome on Android; hidden elsewhere).
- Username + password sign-up and Google sign-in, profile with phone and UPI ID.
- Installable PWA, phone-first layout, dark mode.

## Design

A "receipt and stamp" look: warm paper neutrals, one Dutch-orange accent, green for money coming to you and rose for money you owe, Geist for text and Geist Mono for every amount (tabular figures, so totals don't jitter).

- **Motion that shows cause and effect, and can be interrupted:** spring animations (Motion) retarget mid-flight instead of queueing. Claims pop onto items, amounts roll to their new value, the step bar fills, the active person and payer get a sliding ring, the reconcile badge swaps when the bill adds up, and the finished split gets a stamp.
- **Sheets you can throw away:** add expense, settle up, invite and the join QR open as bottom sheets you can drag down, tap outside or close with Esc.
- **Every state designed:** skeletons while loading, empty states that say what to do next, inline errors with a way to recover, toasts for success, an inline two-step delete instead of a browser dialog, a route error screen and a 404.
- **Phone first, not phone only:** a bottom tab bar with a raised Scan key on phones; a side rail with a Scan button and a wider column on desktop; a full-width landing page with a live demo of the split.
- **Accessible:** visible focus rings, labelled controls, `aria-live` for voice results, 44 px+ tap targets, and `prefers-reduced-motion` turns the movement off.

## Keeping the AI bill tiny

The $2 API key has to last for many evaluations, so the code does the work and the AI is a fallback:

| Guard | What it does |
| --- | --- |
| Code first | On-device OCR + rules for bills; rules parser for voice notes |
| Hard cap | Every call's tokens and cost are logged; AI stops at **$1.80** |
| Daily limits | 20 AI bill reads and 60 voice fallbacks per person per day |
| Cache | Same photo or same leftover phrases → saved answer, $0 |
| Test mode | `AI_MODE=mock` (or no key) uses saved answers, $0 |

Measured with Claude Haiku 5.5 ($0.10 / $0.50 per million tokens): **$0.0004 per AI bill read** (1,952 in / 434 out tokens, every line and tax read correctly) and **$0.0001 per voice fallback**. The account page shows spend so far; `npm run ai:usage` prints it from the database.

## Stack

Next.js 16 (App Router, Server Actions) on Vercel · Neon Postgres + Drizzle ORM · Better Auth (username plugin + Google) · Tailwind CSS v4 · Motion · Tesseract.js · Web Speech API · `@anthropic-ai/sdk` with structured outputs · Vitest.

Architecture: see the slide deck made before building (system overview, bill and voice pipelines, split engine, data model, AI budget).

## Run it locally

```bash
git clone https://github.com/visheshdahiyaofficial/Go-Dutch && cd Go-Dutch
npm install
# .env.local: DATABASE_URL (Neon/Postgres)
# .env.development.local: BETTER_AUTH_SECRET, BETTER_AUTH_URL=http://localhost:3000,
#   optional ANTHROPIC_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, CRON_SECRET, AI_MODE=mock
npm run db:push     # create tables
npm run dev
npm test            # split engine, bill parser, voice parser, landing demo totals
```

## Not built yet

Web push notifications, trip mode with multiple currencies, and an edit history for expenses.

## Project layout

- `lib/split/engine.ts` — the split engine (integer paise, exact rounding); `simplify.ts` — fewest payments
- `lib/bill/parse-text.ts` — Indian bill OCR text → items, taxes, discounts, total
- `lib/claims/parse.ts` — voice note → item claims (English / Hindi rules)
- `lib/ai/` — Haiku fallbacks, budget guard and cache
- `components/split-flow.tsx` — the scan → people → who had what → pay flow
- `components/motion.tsx`, `components/ui.tsx`, `app/globals.css` — the design system: tokens, buttons, sheets, segmented controls, rolling amounts, stamp
- `app/actions/` — server actions for bills, groups, expenses and settlements
