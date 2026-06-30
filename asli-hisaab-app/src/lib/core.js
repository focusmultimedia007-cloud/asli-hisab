/* ============================================================
   STORAGE — real localStorage, works in any standalone browser
============================================================ */
export async function safeGet(key) {
  try { const v = localStorage.getItem("ah:" + key); return v ? JSON.parse(v) : null; }
  catch (e) { return null; }
}
export async function safeSet(key, value) {
  try { localStorage.setItem("ah:" + key, JSON.stringify(value)); return true; }
  catch (e) { console.error("storage set failed", key, e); return false; }
}
export async function safeList(prefix) {
  try {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("ah:" + prefix)) out.push(k.slice(3));
    }
    return out;
  } catch (e) { return []; }
}
export async function safeDelete(key) { try { localStorage.removeItem("ah:" + key); } catch (e) {} }

/* ============================================================
   DATE UTILITIES
============================================================ */
export function toDateObj(s) { return new Date(s + "T00:00:00"); }
export function daysBetween(a, b) { return Math.round((toDateObj(b) - toDateObj(a)) / 86400000) + 1; }
export function todayISO() { return new Date().toISOString().slice(0, 10); }

/** Returns the overlap [start,end] of two date ranges, or null if no overlap. */
export function rangeOverlap(aStart, aEnd, bStart, bEnd) {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (start > end) return null;
  return { start, end };
}

/** Classifies how well a settlement week's dates align with an item-report's date range. */
export function overlapQuality(reportStart, reportEnd, otherStart, otherEnd) {
  const ov = rangeOverlap(reportStart, reportEnd, otherStart, otherEnd);
  if (!ov) return { quality: "none", overlap: null };
  const fullyContained = otherStart >= reportStart && otherEnd <= reportEnd;
  const reportFullyContained = reportStart >= otherStart && reportEnd <= otherEnd;
  if (fullyContained || reportFullyContained) return { quality: "full", overlap: ov };
  return { quality: "partial", overlap: ov };
}

/* ============================================================
   CATEGORIZATION (text fallback) — built from real notebook vocabulary
============================================================ */
export const CATEGORIES = [
  "Chicken", "Mutton", "Sabzi", "Dairy", "Oil", "Cream", "Rashan",
  "Gas", "Koyla", "Staff Salary (Cash)", "Staff Room Expense",
  "Maintenance/Repair", "Packaging", "Other",
];

export function categorize(rawName) {
  const n = rawName.toLowerCase();
  if (/staff\s*(sabji|sabzi|rice|khana)/.test(n)) return "Staff Room Expense";
  if (/(salary|salay|\badv\b|advance|final)/.test(n)) return "Staff Salary (Cash)";
  if (/biscuit/.test(n)) return "Rashan";
  if (/chicken/.test(n) && !/(lollypop|tikka|kabab|biryani|roll|momos|seekh|handi|lababdar|masala\b)/.test(n)) return "Chicken";
  if (/mutton/.test(n)) return "Mutton";
  if (/(sabzi|sabji|onion|potato|aloo\b|adrak|shimla|mirch|nimbu|capsicum|mushroom)/.test(n)) return "Sabzi";
  if (/(dairy|dahi|curd|paneer|\bbutter\b|\bmilk\b)/.test(n)) return "Dairy";
  if (/cream/.test(n)) return "Cream";
  if (/(refined|mustard\s*oil|\boil\b)/.test(n)) return "Oil";
  if (/cylinder|\bgas\b/.test(n)) return "Gas";
  if (/koyla/.test(n)) return "Koyla";
  if (/(repair|electric\s*board|extension\s*board|wifi|mixer|knife\s*repair|safai|fan\s)/.test(n)) return "Maintenance/Repair";
  if (/(disposable|\btape\b|silver\s*foil|\bpoly\b|jhadu)/.test(n)) return "Packaging";
  if (/(rashan|ration|masale?|maida|\batta\b|ketchup|mayo|vinegar|\bsugar\b|\bsalt\b|rumali|kaju|magaz|dalbir|hyperpure|elachi|\bhoney\b|boondi|pickle|jamun|cornflour|\bdip\b|sauf|saunf|naan\b|tea\b|chai\b)/.test(n)) return "Rashan";
  return "Other";
}

/** Parses a whole pasted notebook page into structured rows + today's sale figures. */
export function parseBulkText(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  let todaySale = null, zomatoGross = null;
  const items = [];
  const skipExact = ["expense", "total"];
  for (let raw of lines) {
    if (/balance/.test(raw.toLowerCase())) continue;
    const clean = raw.replace(/[★*]/g, "").trim();
    let name, amountStr;
    let m = clean.match(/^(.*?)[\s]*[-:][\s]*(-?[\d.,+\s]+)$/);
    if (m) { name = m[1].trim(); amountStr = m[2].trim(); }
    else {
      let m2 = clean.match(/^(.*?)\s+(-?[\d.,+]+)$/);
      if (!m2) continue;
      name = m2[1].trim(); amountStr = m2[2].trim();
    }
    if (!name) continue;
    const amount = amountStr.split("+").reduce((s, part) => {
      const v = parseFloat(part.replace(/,/g, "").trim());
      return s + (isNaN(v) ? 0 : v);
    }, 0);
    if (!amount) continue;
    const nameLower = name.toLowerCase().trim();
    if (/^(today|total)\s*sale$/.test(nameLower)) { todaySale = amount; continue; }
    if (/^zomato$/.test(nameLower)) { zomatoGross = amount; continue; }
    if (skipExact.includes(nameLower)) continue;
    items.push({ category: categorize(nameLower), desc: name, amount });
  }
  return { todaySale, zomatoGross, items };
}

/* ============================================================
   FUZZY ITEM-NAME MATCHING (Levenshtein) — for matching dish names
   across reports that may spell things slightly differently
============================================================ */
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}
export function normalizeItemName(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
/** Returns similarity 0..1 (1 = identical after normalization). */
export function nameSimilarity(a, b) {
  const na = normalizeItemName(a), nb = normalizeItemName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  return 1 - dist / maxLen;
}
