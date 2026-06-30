/* ============================================================
   FIXED COST BUCKETS
============================================================ */
export function bucketTotal(arr) {
  return (arr || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
}

/* ============================================================
   MAIN P&L CALCULATION
============================================================ */
export function computePL({ dailyRecords, zomatoWeeksInRange, fixed, rangeStart, rangeEnd }) {
  const offlineSale = dailyRecords.reduce((s, d) => s + (Number(d.offlineSale) || 0), 0);
  const variableCost = dailyRecords.reduce(
    (s, d) => s + (d.expenses || []).reduce((s2, e) => s2 + (Number(e.amount) || 0), 0), 0
  );
  const catBreak = {};
  dailyRecords.forEach((d) => (d.expenses || []).forEach((e) => {
    catBreak[e.category] = (catBreak[e.category] || 0) + (Number(e.amount) || 0);
  }));

  const onlineRevenue = zomatoWeeksInRange.reduce((s, w) => s + (Number(w.netPayout) || 0), 0);
  const onlineGross = zomatoWeeksInRange.reduce((s, w) => s + (Number(w.grossSale) || 0), 0);
  const onlineDiscount = zomatoWeeksInRange.reduce((s, w) => s + (Number(w.discount) || 0), 0);
  const onlineOrders = zomatoWeeksInRange.reduce((s, w) => s + (Number(w.orders) || 0), 0);
  const adsSpend = zomatoWeeksInRange.reduce((s, w) => s + (Number(w.adsSpend) || 0), 0);
  const onlineFeeTax = onlineGross - onlineDiscount - adsSpend - onlineRevenue;

  const daysInRange = Math.max(1, Math.round((new Date(rangeEnd + "T00:00:00") - new Date(rangeStart + "T00:00:00")) / 86400000) + 1);
  const proration = daysInRange / 30;
  const offlineOnlyFixed = bucketTotal(fixed.offlineOnly) * proration;
  const onlineOnlyFixed = bucketTotal(fixed.onlineOnly) * proration;
  const sharedFixed = bucketTotal(fixed.shared) * proration;

  const totalRevenue = offlineSale + onlineRevenue;
  const offlineShare = totalRevenue > 0 ? offlineSale / totalRevenue : 0.5;
  const onlineShare = 1 - offlineShare;

  const offlineCost = offlineOnlyFixed + sharedFixed * offlineShare + variableCost * offlineShare;
  const onlineCost = onlineOnlyFixed + sharedFixed * onlineShare + variableCost * onlineShare;

  const totalFixed = offlineOnlyFixed + onlineOnlyFixed + sharedFixed;
  const totalCost = totalFixed + variableCost;
  const netPL = totalRevenue - totalCost;

  return {
    daysInRange, offlineSale, onlineRevenue, onlineGross, onlineDiscount, onlineFeeTax, onlineOrders, adsSpend,
    variableCost, catBreak, totalFixed, totalCost, totalRevenue, netPL,
    offlineShare, onlineShare, offlineCost, onlineCost,
    offlinePL: offlineSale - offlineCost, onlinePL: onlineRevenue - onlineCost,
  };
}

/* ============================================================
   ZOMATO FEE-ANATOMY WATERFALL VALIDATION
============================================================ */
export function validateWaterfall(grossSale, discount, feeTax, adsSpend, netPayout, tolerance = 1) {
  const computed = grossSale - discount - feeTax - adsSpend;
  const diff = Math.abs(computed - netPayout);
  return { valid: diff <= tolerance, diff, computed };
}
