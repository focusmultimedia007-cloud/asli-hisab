export const SEED_DAILY = [
  ["2026-06-01", 32668, 17781, 24188], ["2026-06-02", 29221, 15612, 23114],
  ["2026-06-03", 36451, 19038, 21431], ["2026-06-04", 25960, 12440, 17472],
  ["2026-06-05", 38608, 18023, 32111], ["2026-06-06", 43600, 22895, 9559],
  ["2026-06-07", 43554, 22326, 28158], ["2026-06-08", 23720, 8425, 7692],
  ["2026-06-09", 16776, 9511, 5460], ["2026-06-10", 34028, 10833, 21275],
  ["2026-06-11", 27424, 12470, 23745], ["2026-06-12", 40150, 20595, 17869],
  ["2026-06-13", 51559, 20893, 18607], ["2026-06-14", 41292, 21891, 17187],
  ["2026-06-15", 31443, 10573, 34654], ["2026-06-16", 12384, 8484, 9371],
  ["2026-06-17", 32212, 11647, 33653], ["2026-06-18", 26057, 13957, 14605],
  ["2026-06-19", 38967, 16042, 10551], ["2026-06-20", 31009, 16091, 26714],
  ["2026-06-21", 51486, 25307, 20200],
];

export const SEED_ZOMATO = [
  { weekStart: "2026-06-01", weekEnd: "2026-06-07", grossSale: 181496, discount: 61532.5, netPayout: 72040.91, orders: 307, adsSpend: 15729.78, payoutDate: "2026-06-10" },
  { weekStart: "2026-06-08", weekEnd: "2026-06-14", grossSale: 147216, discount: 50662.5, netPayout: 55397.53, orders: 245, adsSpend: 15209.14, payoutDate: "2026-06-17" },
  { weekStart: "2026-06-15", weekEnd: "2026-06-21", grossSale: 144845, discount: 48869.5, netPayout: 55169.88, orders: 245, adsSpend: 14130.69, payoutDate: "2026-06-24" },
];

export const SEED_FIXED = {
  offlineOnly: [{ name: "Dining Area Rent", amount: 28000 }, { name: "Service Staff Salary (x2)", amount: 32000 }],
  onlineOnly: [{ name: "Delivery Staff Salary", amount: 15000 }],
  shared: [
    { name: "Kitchen Area Rent", amount: 16500 }, { name: "Manager Salary", amount: 21000 },
    { name: "Kitchen Staff (4 chefs+helper)", amount: 82000 }, { name: "Utility Staff Salary", amount: 13000 },
    { name: "Staff Room Rent", amount: 10000 }, { name: "Electricity (both shop)", amount: 12000 },
    { name: "Maintenance/Repair/Pest Control", amount: 10000 },
  ],
};
