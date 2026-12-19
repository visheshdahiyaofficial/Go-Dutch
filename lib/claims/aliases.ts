// Spoken word -> canonical bill token. Covers common Indian menu spellings and bill abbreviations.
export const ALIASES: Record<string, string> = {
  nan: "naan", naans: "naan", roti: "roti", rotis: "roti", chapati: "roti", chapatti: "roti", phulka: "roti",
  panir: "paneer", pnr: "paneer",
  chkn: "chicken", ckn: "chicken", chick: "chicken", murg: "chicken", murgh: "chicken",
  biriyani: "biryani", briyani: "biryani", biriani: "biryani", bryani: "biryani", biryanis: "biryani",
  tika: "tikka", tkka: "tikka", tikkas: "tikka",
  grlc: "garlic", lahsun: "garlic", lehsun: "garlic",
  btr: "butter", makhan: "butter", makhani: "butter",
  msl: "masala", masaala: "masala",
  dal: "dal", daal: "dal", dhal: "dal",
  beers: "beer", kf: "kingfisher", bud: "budweiser",
  coke: "coke", cola: "coke", pepsi: "pepsi",
  lassi: "lassi", lassis: "lassi",
  fries: "fries", chips: "fries",
  momo: "momos", momos: "momos",
  pizza: "pizza", pizzas: "pizza",
  burger: "burger", burgers: "burger",
  paani: "water", pani: "water",
  chawal: "rice", rice: "rice", jeera: "jeera",
  aloo: "aloo", alu: "aloo",
  gobi: "gobi", gobhi: "gobi",
  mutton: "mutton", gosht: "mutton",
  machli: "fish", fish: "fish",
  chai: "tea", tea: "tea",
  coffee: "coffee", kaafi: "coffee",
  icecream: "ice cream", kulfi: "kulfi",
  sweets: "dessert", meetha: "dessert", dessert: "dessert",
};

// Hindi number / fraction words (Latin and Devanagari) mapped to fractions of one item.
export const FRACTION_WORDS: [RegExp, number][] = [
  [/\b(half|aadha|aadhi|aadhe|adha|adhi|aadha|aadhaa|आधा|आधी|आधे)\b/i, 1 / 2],
  [/\b(a\s+third|one\s+third|third|tihai|तिहाई)\b/i, 1 / 3],
  [/\b(two\s+thirds?)\b/i, 2 / 3],
  [/\b(a\s+quarter|one\s+quarter|quarter|chauthai|paav|पाव|चौथाई)\b/i, 1 / 4],
  [/\b(three\s+quarters?|paune)\b/i, 3 / 4],
  [/\b(whole|full|entire|all\s+of|poora|poori|pura|puri|पूरा|पूरी)\b/i, 1],
];

export const NUMBER_WORDS: Record<string, number> = {
  one: 1, ek: 1, "एक": 1, a: 1, an: 1,
  two: 2, do: 2, "दो": 2,
  three: 3, teen: 3, "तीन": 3,
  four: 4, char: 4, chaar: 4, "चार": 4,
  five: 5, paanch: 5, panch: 5, "पांच": 5, "पाँच": 5,
  six: 6, chhe: 6, cheh: 6,
};

export const STOPWORDS = new Set(
  (
    "i me my mine we our had have ate eat eaten drank drink drunk took take got get the a an of some just only also too " +
    "was were is it its that this those these one ones bit little piece pieces plate plates glass glasses bottle bottles " +
    "for from on in with by to and or but then plus also " +
    "maine mainey maine' mai main mera meri mere humne hum ne ka ki ke ko se aur bhi tha thi the hai hain khaya khayi khaye kha " +
    "piya pi pee liya li le lena wala wali wale walla thoda thodi sa si kuch bas sirf ek do"
  ).split(/\s+/),
);

export const SHARED_WITH = /\b(with|between|saath|sath|saat)\b|के\s*साथ/i;
export const NEGATION = /\b(didn'?t|did\s+not|don'?t|not|no|never|nahi|nahin|nhi|na|नहीं|मत)\b/i;
