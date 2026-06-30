import * as XLSX from "xlsx";
import { CATEGORIES } from "./core.js";

/* ============================================================
   PHOTO -> BASE64
============================================================ */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function callClaude(messages, maxTokens) {
  const response = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: maxTokens, messages }),
  });
  const data = await response.json();
  if (data.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message || "AI request failed");
  const textBlock = (data.content || []).find((c) => c.type === "text");
  if (!textBlock) throw new Error("AI se koi response nahi mila");
  return textBlock.text.replace(/```json|```/g, "").trim();
}

/* ============================================================
   DAILY EXPENSE PHOTO -> structured items
============================================================ */
export async function extractDailyExpenseFromPhoto(file) {
  const base64 = await fileToBase64(file);
  const mediaType = file.type || "image/jpeg";
  const prompt = `Yeh ek Indian restaurant ke handwritten daily expense notebook page ki photo hai (Hinglish, mix of Hindi-English words). Har line "Item naam - amount" format me hai. Kuch lines me amount "+" se jude do number ka sum hai (e.g. "386+244") — unhe add kar do.

Har item ko ISI list se EXACTLY ek category do (case-sensitive match): ${JSON.stringify(CATEGORIES)}

Category guide:
- "Chicken"/"Mutton" = raw meat purchase (NOT cooked menu items like "chicken tikka")
- "Sabzi" = vegetables
- "Dairy" = dahi, curd, paneer, butter, milk
- "Oil" = refined oil, mustard oil
- "Cream" = cream purchases
- "Rashan" = groceries/spices/condiments/biscuits/kirana items
- "Gas"/"Koyla" = cylinder/coal fuel
- "Staff Salary (Cash)" = any person-name + "salary"/"adv"/"advance"/"final" payment
- "Staff Room Expense" = "staff sabji"/"staff rice" (food specifically for staff)
- "Maintenance/Repair" = repairs of any equipment
- "Packaging" = disposable, tape, foil, poly bags
- "Other" = anything that doesn't clearly fit above

Also find these SPECIAL lines if present (do NOT include them in items list):
- A line like "Today sale" or "Total sale" — capture its number as todaySale
- A line that is JUST "Zomato" (not "Zomato bill" or "Zomato payment" which ARE expense items) — capture its number as zomatoGross
- Lines with "Last Balance", "Expense" (running total), or "Total" — ignore entirely

Return ONLY valid JSON (no markdown fences, no explanation):
{"todaySale": number_or_null, "zomatoGross": number_or_null, "items": [{"category": "...", "desc": "...", "amount": number}]}`;

  const cleaned = await callClaude(
    [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } }, { type: "text", text: prompt }] }],
    2000
  );
  const parsed = JSON.parse(cleaned);
  parsed.items = (parsed.items || []).map((it) => ({
    category: CATEGORIES.includes(it.category) ? it.category : "Other",
    desc: it.desc, amount: Number(it.amount) || 0,
  }));
  return parsed;
}

/* ============================================================
   ZOMATO SETTLEMENT SCREENSHOT -> structured fields
============================================================ */
export async function extractZomatoFromPhoto(file) {
  const base64 = await fileToBase64(file);
  const mediaType = file.type || "image/jpeg";
  const prompt = `Yeh Zomato restaurant partner app ka "Settlement Summary" screenshot hai. Isse yeh fields nikaalo:
- weekStart, weekEnd: "Payout for" range ko ISO date (YYYY-MM-DD) me convert karo (year 2026 maano agar saal na likha ho)
- payoutDate: "Payout date" ko ISO date me convert karo
- orders: "Total orders" ka number
- grossSale: "Item subtotal" ka number (Net order value ke andar)
- discount: "Restaurant discount (Promos)" + "Restaurant discount (Flat offs, Freebies, Gold...)" + "Delivery charge discount" — sabka sum (positive number do, sign ignore karo)
- netPayout: "Net payout" ya "Est. payout" ka final number
- adsSpend: "Online ordering ads" / "Investments in growth" ka number (positive number do)

Return ONLY valid JSON, no markdown, exact shape:
{"weekStart":"YYYY-MM-DD","weekEnd":"YYYY-MM-DD","payoutDate":"YYYY-MM-DD","orders":number,"grossSale":number,"discount":number,"netPayout":number,"adsSpend":number}
Agar koi field screenshot me nahi dikh raha, us field ko null rakho.`;

  const cleaned = await callClaude(
    [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } }, { type: "text", text: prompt }] }],
    800
  );
  return JSON.parse(cleaned);
}

/* ============================================================
   ZOMATO PAYOUTS REPORT (.xlsx) -> structured fields
   Label-based search (not hardcoded cells) -- format shifts slightly
   between exports, so we search for label text and read the nearest
   number in the same row.
============================================================ */
function sheetToCells(sheet) {
  if (!sheet["!ref"]) return [];
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const cells = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell && cell.v !== undefined && cell.v !== "") cells.push({ row: r, col: c, value: cell.v });
    }
  }
  return cells;
}

function findLabelValue(cells, patterns) {
  for (const pat of patterns) {
    for (const c of cells) {
      if (typeof c.value === "string" && pat.test(c.value)) {
        const sameRow = cells.filter((x) => x.row === c.row && x.col > c.col).sort((a, b) => a.col - b.col);
        for (const cand of sameRow) {
          const num = parseFloat(String(cand.value).replace(/[₹,\s]/g, ""));
          if (!isNaN(num) && num !== 0) return num;
        }
      }
    }
  }
  return null;
}

function findLabelText(cells, patterns) {
  for (const pat of patterns) {
    for (const c of cells) {
      if (typeof c.value === "string" && pat.test(c.value)) {
        const sameRow = cells.filter((x) => x.row === c.row && x.col > c.col).sort((a, b) => a.col - b.col);
        for (const cand of sameRow) {
          if (typeof cand.value === "string" && cand.value.trim()) return cand.value.trim();
        }
        return c.value;
      }
    }
  }
  return null;
}

/** Parses "01 Jun 2026 - 07 Jun 2026" or "01 - 07 Jun'26" style strings into ISO dates. */
export function parsePayoutForRange(text) {
  if (!text) return { weekStart: null, weekEnd: null };
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  let m = text.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})\s*[-to]+\s*(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/i);
  if (m) {
    const mo1 = months[m[2].toLowerCase().slice(0, 3)], mo2 = months[m[5].toLowerCase().slice(0, 3)];
    if (mo1 && mo2) {
      return {
        weekStart: `${m[3]}-${String(mo1).padStart(2, "0")}-${m[1].padStart(2, "0")}`,
        weekEnd: `${m[6]}-${String(mo2).padStart(2, "0")}-${m[4].padStart(2, "0")}`,
      };
    }
  }
  m = text.match(/(\d{1,2})\s*-\s*(\d{1,2})\s+([A-Za-z]{3,})'?(\d{2,4})/i);
  if (m) {
    const mo = months[m[3].toLowerCase().slice(0, 3)];
    let yr = m[4].length === 2 ? "20" + m[4] : m[4];
    if (mo) {
      return {
        weekStart: `${yr}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`,
        weekEnd: `${yr}-${String(mo).padStart(2, "0")}-${m[2].padStart(2, "0")}`,
      };
    }
  }
  return { weekStart: null, weekEnd: null };
}

/** Parses a single date string like "10 Jun 2026" or "10 Jun'26" into ISO. */
export function parseSingleDate(text) {
  if (!text) return null;
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const m = String(text).match(/(\d{1,2})\s+([A-Za-z]{3,})'?\s*(\d{2,4})/);
  if (!m) return null;
  const mo = months[m[2].toLowerCase().slice(0, 3)];
  if (!mo) return null;
  let yr = m[3].length === 2 ? "20" + m[3] : m[3];
  return `${yr}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function extractZomatoFromExcel(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: "array" });
  const sheet = wb.Sheets["Summary"] || wb.Sheets[wb.SheetNames[0]];
  const cells = sheetToCells(sheet);

  const orders = findLabelValue(cells, [/total\s*orders/i]);
  const grossSale = findLabelValue(cells, [/item\s*subtotal/i]);
  const promoDisc = Math.abs(findLabelValue(cells, [/restaurant\s*discount\s*\(promos?\)/i]) || 0);
  const flatDisc = Math.abs(findLabelValue(cells, [/restaurant\s*discount\s*\(flat/i]) || 0);
  const delivDisc = Math.abs(findLabelValue(cells, [/delivery\s*charge\s*discount/i]) || 0);
  const netPayout = findLabelValue(cells, [/^net\s*payout$/i, /est\.?\s*payout/i]);
  const adsRaw = findLabelValue(cells, [/online\s*ordering\s*ads/i]);
  const adsSpend = adsRaw != null ? Math.abs(adsRaw) : 0;

  const payoutForText = findLabelText(cells, [/payout\s*for/i]);
  const payoutDateText = findLabelText(cells, [/payout\s*date/i]);
  const { weekStart, weekEnd } = parsePayoutForRange(payoutForText);
  const payoutDate = parseSingleDate(payoutDateText);

  return {
    orders, grossSale, discount: promoDisc + flatDisc + delivDisc, netPayout, adsSpend,
    weekStart, weekEnd, payoutDate,
  };
}

/* ============================================================
   POS ITEM-WISE SALES REPORT -> structured rows (AI parsed, since
   layout is unpredictable from PDF/Excel text extraction)
============================================================ */
export async function extractItemReportFromText(rawText) {
  const prompt = `Yeh restaurant ka item-wise sales report hai jisme do section hote hain: "Taxable" (= offline/counter sales, GST restaurant khud collect karta hai) aur "Non-Taxable" (= online/Zomato sales, GST Zomato khud pay karta hai). Har line ka format kuch aisa hai: "[restaurant name] [category words] [item name] qty my_amount discount tax gross_sales".

Har line ko parse karke return karo, section ('offline' ya 'online') ke saath. item name me category prefix mat rakho (jaise "Main Course Veg" hata do), sirf dish ka naam rakho (size variant jaise "(Full)"/"(Half)" rakho).

Return ONLY valid JSON, no markdown:
{"rows":[{"section":"offline","item":"Dal Makhni (Full)","qty":8,"myAmount":2469.05,"gross":2527.47,"tax":120.36}, ...]}

myAmount = the pre-discount listed amount (used to detect the Zomato-listed/marked-up price for online items).

Raw text:
${rawText.slice(0, 15000)}`;

  const cleaned = await callClaude([{ role: "user", content: prompt }], 8000);
  return JSON.parse(cleaned).rows || [];
}

/* ============================================================
   ITEM COMPARISON ENGINE
============================================================ */
function rangesOverlapSimple(aStart, aEnd, bStart, bEnd) {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  return start <= end;
}

/** Sums all zomato weeks overlapping [periodStart, periodEnd] and derives
 *  an effective cut% = 1 - netPayout/(gross-discount). Returns null if no overlap. */
export function deriveCutPctFromWeeks(zomatoWeeks, periodStart, periodEnd) {
  const overlapping = (zomatoWeeks || []).filter(
    (w) => w.weekStart && w.weekEnd && rangesOverlapSimple(w.weekStart, w.weekEnd, periodStart, periodEnd)
  );
  if (!overlapping.length) return { cutPct: null, weeksUsed: 0 };
  const g = overlapping.reduce((s, w) => s + (Number(w.grossSale) || 0), 0);
  const d = overlapping.reduce((s, w) => s + (Number(w.discount) || 0), 0);
  const n = overlapping.reduce((s, w) => s + (Number(w.netPayout) || 0), 0);
  const denom = g - d;
  if (denom <= 0) return { cutPct: null, weeksUsed: overlapping.length };
  return { cutPct: 1 - n / denom, weeksUsed: overlapping.length };
}

export function buildItemComparison(rows, cutPct) {
  const agg = {};
  for (const r of rows) {
    const key = r.section + "||" + r.item;
    if (!agg[key]) agg[key] = { item: r.item, section: r.section, qty: 0, gross: 0, tax: 0, myAmount: 0 };
    agg[key].qty += Number(r.qty) || 0;
    agg[key].gross += Number(r.gross) || 0;
    agg[key].tax += Number(r.tax) || 0;
    agg[key].myAmount += Number(r.myAmount) || 0;
  }
  const byItem = {};
  Object.values(agg).forEach((a) => {
    if (!byItem[a.item]) byItem[a.item] = {};
    byItem[a.item][a.section] = a;
  });
  const result = [];
  Object.entries(byItem).forEach(([item, sections]) => {
    const off = sections.offline, on = sections.online;
    if (!off || !on || off.qty === 0 || on.qty === 0) return;
    const offNet = (off.gross - off.tax) / off.qty;
    const zomatoListedPrice = on.myAmount > 0 ? on.myAmount / on.qty : null;
    const customerPaidPrice = on.gross / on.qty;
    const onNet = customerPaidPrice * (1 - cutPct);
    const gap = offNet > 0 ? (onNet / offNet - 1) * 100 : null;
    const stake = (offNet - onNet) * on.qty;
    result.push({ item, offQty: off.qty, onQty: on.qty, offNet, zomatoListedPrice, customerPaidPrice, onNet, gap, stake });
  });
  return result.sort((a, b) => b.stake - a.stake);
}
