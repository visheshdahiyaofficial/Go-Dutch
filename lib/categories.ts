// Keyword rules for auto categories (no AI).
const RULES: [string, string, RegExp][] = [
  ["food", "🍽️", /\b(lunch|dinner|breakfast|brunch|restaurant|cafe|food|pizza|burger|biryani|swiggy|zomato|dhaba|snacks?|meal)\b/i],
  ["drinks", "🍺", /\b(beer|bar|pub|drinks?|wine|whisky|cocktails?|brewery)\b/i],
  ["groceries", "🛒", /\b(grocer(y|ies)|blinkit|zepto|bigbasket|instamart|vegetables|milk|kirana|dmart)\b/i],
  ["travel", "🚕", /\b(uber|ola|cab|taxi|auto|metro|train|irctc|flight|bus|petrol|diesel|fuel|toll|parking|rapido)\b/i],
  ["stay", "🏨", /\b(hotel|airbnb|hostel|stay|oyo|resort|room)\b/i],
  ["rent", "🏠", /\b(rent|maintenance|society|deposit)\b/i],
  ["utilities", "💡", /\b(electricity|wifi|internet|broadband|water bill|gas|recharge|jio|airtel|dth|wi-fi|phone bill|mobile bill)\b/i],
  ["entertainment", "🎬", /\b(movie|pvr|inox|netflix|concert|tickets?|bowling|game|spotify|prime)\b/i],
  ["shopping", "🛍️", /\b(amazon|flipkart|myntra|shopping|clothes|gift)\b/i],
];

export function autoCategory(description: string): string {
  for (const [cat, , re] of RULES) if (re.test(description)) return cat;
  return "general";
}

export function categoryEmoji(cat: string): string {
  return RULES.find(([c]) => c === cat)?.[1] ?? "🧾";
}
