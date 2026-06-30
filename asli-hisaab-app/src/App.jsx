import React, { useState, useEffect, useMemo } from "react";
import {
  Plus, Trash2, Save, ChevronRight, ChevronDown, Calendar, Upload,
  Settings, BookOpen, Receipt, LayoutDashboard, Loader2, Search, Type, Info,
  History as HistoryIcon, AlertTriangle, CheckCircle2,
} from "lucide-react";

import { safeGet, safeSet, safeList, safeDelete, CATEGORIES, parseBulkText, todayISO, rangeOverlap } from "./lib/core.js";
import {
  extractDailyExpenseFromPhoto, extractZomatoFromPhoto, extractZomatoFromExcel,
  extractItemReportFromText, deriveCutPctFromWeeks, buildItemComparison,
} from "./lib/extract.js";
import { computePL, bucketTotal } from "./lib/calc.js";
import { SEED_DAILY, SEED_ZOMATO, SEED_FIXED } from "./lib/seedData.js";

const inr = (n) => "\u20b9" + Math.round(n || 0).toLocaleString("en-IN");
const pct = (n) => (isFinite(n) ? n.toFixed(1) + "%" : "—");

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState({});
  const [zomato, setZomato] = useState([]);
  const [fixed, setFixed] = useState(SEED_FIXED);
  const [itemReports, setItemReports] = useState([]);
  const [toast, setToast] = useState("");
  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  useEffect(() => {
    (async () => {
      const seeded = await safeGet("meta:seeded");
      if (!seeded) {
        for (const [date, todaySale, zomatoGross, expense] of SEED_DAILY) {
          await safeSet(`daily:${date}`, {
            date, offlineSale: todaySale - zomatoGross,
            expenses: [{ category: "Other", desc: "Imported from June notebook (uncategorized)", amount: expense }],
          });
        }
        for (const w of SEED_ZOMATO) await safeSet(`zomato:${w.weekStart}`, w);
        await safeSet("fixed:current", SEED_FIXED);
        await safeSet("meta:seeded", true);
      }
      const dailyKeys = await safeList("daily:");
      const dailyEntries = {};
      for (const k of dailyKeys) { const v = await safeGet(k); if (v) dailyEntries[v.date] = v; }
      const zomatoKeys = await safeList("zomato:");
      const zomatoEntries = [];
      for (const k of zomatoKeys) { const v = await safeGet(k); if (v) zomatoEntries.push(v); }
      zomatoEntries.sort((a, b) => a.weekStart.localeCompare(b.weekStart));
      const fx = (await safeGet("fixed:current")) || SEED_FIXED;
      const reportKeys = await safeList("itemreport:");
      const reports = [];
      for (const k of reportKeys) { const v = await safeGet(k); if (v) reports.push(v); }
      reports.sort((a, b) => a.startDate.localeCompare(b.startDate));
      setDaily(dailyEntries); setZomato(zomatoEntries); setFixed(fx); setItemReports(reports); setLoading(false);
    })();
  }, []);

  const allDates = Object.keys(daily).sort();
  const [rangeStart, setRangeStart] = useState("2026-06-01");
  const [rangeEnd, setRangeEnd] = useState("2026-06-21");
  useEffect(() => { if (allDates.length) { setRangeStart(allDates[0]); setRangeEnd(allDates[allDates.length - 1]); } }, [allDates.length]);

  const calc = useMemo(() => {
    const inRangeDaily = Object.values(daily).filter((d) => d.date >= rangeStart && d.date <= rangeEnd);
    const zomatoInRange = zomato.filter((w) => w.payoutDate && w.payoutDate >= rangeStart && w.payoutDate <= rangeEnd);
    return computePL({ dailyRecords: inRangeDaily, zomatoWeeksInRange: zomatoInRange, fixed, rangeStart, rangeEnd });
  }, [daily, zomato, fixed, rangeStart, rangeEnd]);

  const saveDaily = async (entry) => { await safeSet(`daily:${entry.date}`, entry); setDaily((p) => ({ ...p, [entry.date]: entry })); showToast("Din ka entry save ho gaya"); };
  const deleteDaily = async (date) => { await safeDelete(`daily:${date}`); setDaily((p) => { const c = { ...p }; delete c[date]; return c; }); };
  const saveZomatoWeek = async (w) => {
    await safeSet(`zomato:${w.weekStart}`, w);
    setZomato((p) => [...p.filter((x) => x.weekStart !== w.weekStart), w].sort((a, b) => a.weekStart.localeCompare(b.weekStart)));
    showToast("Zomato week save ho gaya");
  };
  const deleteZomatoWeek = async (weekStart) => { await safeDelete(`zomato:${weekStart}`); setZomato((p) => p.filter((x) => x.weekStart !== weekStart)); };
  const saveFixed = async (fx) => { await safeSet("fixed:current", fx); setFixed(fx); showToast("Fixed cost save ho gaya"); };
  const saveItemReport = async (report) => {
    await safeSet(`itemreport:${report.startDate}`, report);
    setItemReports((p) => [...p.filter((r) => r.startDate !== report.startDate), report].sort((a, b) => a.startDate.localeCompare(b.startDate)));
    showToast("Item report save ho gaya");
  };

  if (loading) return (<div style={{ ...wrapStyle, display: "flex", alignItems: "center", justifyContent: "center" }}><Loader2 className="spin" size={28} color="#9a8f74" /><GlobalStyle /></div>);

  return (
    <div style={wrapStyle}>
      <GlobalStyle />
      {toast && <div className="toast">{toast}</div>}
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "1.25rem 1rem 3rem" }}>
        <div style={{ marginBottom: "1.1rem" }}>
          <div style={{ fontSize: "0.66rem", letterSpacing: "0.15em", color: "#8c8270", textTransform: "uppercase" }}>Asli Hisaab &middot; Khata</div>
          <h1 className="serif" style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0.15rem 0 0", color: "#f3ecd8" }}>
            Happy Punjab <span style={{ color: "#9a8f74" }}>— Rajender Nagar</span>
          </h1>
        </div>
        <Nav tab={tab} setTab={setTab} />
        {tab === "dashboard" && (
          <DashboardTab calc={calc} rangeStart={rangeStart} rangeEnd={rangeEnd} setRangeStart={setRangeStart} setRangeEnd={setRangeEnd}
            allDates={allDates} itemReports={itemReports} onSaveItemReport={saveItemReport} zomatoWeeks={zomato} />
        )}
        {tab === "entry" && <EntryTab daily={daily} onSave={saveDaily} />}
        {tab === "history" && <HistoryTab daily={daily} weeks={zomato} onDelete={deleteDaily} />}
        {tab === "zomato" && <ZomatoTab weeks={zomato} onSave={saveZomatoWeek} onDelete={deleteZomatoWeek} />}
        {tab === "setup" && <SetupTab fixed={fixed} onSave={saveFixed} />}
      </div>
    </div>
  );
}

const wrapStyle = { background: "#1c1a17", minHeight: "100vh", fontFamily: "'IBM Plex Mono', monospace", color: "#e8e0d0" };
function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&display=swap');
      * { box-sizing: border-box; }
      .serif { font-family:'Fraunces', serif; }
      .ledger-card { background:#f3ecd8; color:#2a241c; border-radius:3px; }
      .ink-red { color:#9a2e2e; } .ink-black { color:#22281f; } .ink-amber { color:#9a6a2e; }
      .stamp { display:inline-block; transform: rotate(-6deg); border: 3px solid #9a2e2e; color:#9a2e2e; padding: 0.15rem 0.85rem; border-radius: 6px; font-family:'Fraunces', serif; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; font-size: 0.9rem; white-space:nowrap; }
      .stamp.profit { border-color:#22281f; color:#22281f; }
      input, select, textarea { background:#fffdf7; border:1px solid #d8cdaa; border-radius:4px; color:#2a241c; padding:0.5rem 0.6rem; font-family:'IBM Plex Mono',monospace; font-size:0.82rem; width:100%; }
      input:focus, select:focus { outline:2px solid #9a2e2e; }
      label { font-size:0.7rem; color:#6b6353; text-transform:uppercase; letter-spacing:0.05em; display:block; margin-bottom:0.25rem; }
      .btn { background:#22281f; color:#f3ecd8; border:none; border-radius:4px; padding:0.55rem 1rem; font-family:'IBM Plex Mono',monospace; font-size:0.8rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:0.4rem; }
      .btn:hover { background:#384235; } .btn:disabled { opacity:0.5; cursor:default; }
      .btn.danger { background:#9a2e2e; } .btn.danger:hover { background:#b33a3a; }
      .btn.ghost { background:transparent; border:1px solid #46402f; color:#e8e0d0; }
      table { border-collapse: collapse; width:100%; }
      th, td { text-align:left; padding: 0.5rem 0.5rem; font-size: 0.76rem; }
      thead th { font-family:'Fraunces',serif; font-weight:600; color:#6b6353; border-bottom: 1px solid #d8cdaa; }
      tbody tr { border-bottom: 1px solid #e6ddc4; } tbody tr:hover { background: #ece2c4; }
      .spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
      .toast { position: fixed; top: 1rem; right: 1rem; background:#22281f; color:#f3ecd8; padding: 0.6rem 1rem; border-radius: 4px; font-size: 0.8rem; z-index: 50; box-shadow: 0 6px 20px rgba(0,0,0,0.4); }
      .dropzone { border: 2px dashed #46402f; border-radius: 8px; padding: 1.5rem; text-align:center; cursor:pointer; transition: 0.15s; }
      .dropzone:hover { border-color: #9a2e2e; background: rgba(154,46,46,0.06); }
      .warn-box { background: #3a2e1a; border: 1px solid #9a6a2e; border-radius: 6px; padding: 0.7rem 0.9rem; font-size: 0.76rem; color: #e8d8b8; display:flex; gap:0.5rem; align-items:flex-start; }
      .good-box { background: #1a2e1f; border: 1px solid #2e6a3a; border-radius: 6px; padding: 0.7rem 0.9rem; font-size: 0.76rem; color: #c8e8d0; display:flex; gap:0.5rem; align-items:flex-start; }
      .err-box { background: #3a1a1a; border: 1px solid #9a2e2e; border-radius: 6px; padding: 0.7rem 0.9rem; font-size: 0.76rem; color: #e8c0c0; display:flex; gap:0.5rem; align-items:flex-start; }
    `}</style>
  );
}

function Nav({ tab, setTab }) {
  const items = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "entry", label: "Aaj ka Entry", icon: BookOpen },
    { id: "history", label: "Khata (History)", icon: HistoryIcon },
    { id: "zomato", label: "Zomato Week", icon: Receipt },
    { id: "setup", label: "Fixed Costs", icon: Settings },
  ];
  return (
    <div style={{ display: "flex", gap: "0.4rem", marginBottom: "1.1rem", flexWrap: "wrap" }}>
      {items.map((it) => {
        const Icon = it.icon; const active = tab === it.id;
        return (
          <button key={it.id} onClick={() => setTab(it.id)} className="btn"
            style={{ background: active ? "#9a2e2e" : "transparent", border: active ? "1px solid #9a2e2e" : "1px solid #46402f", color: active ? "#f3ecd8" : "#9a8f74" }}>
            <Icon size={14} /> {it.label}
          </button>
        );
      })}
    </div>
  );
}

function DashboardTab({ calc, rangeStart, rangeEnd, setRangeStart, setRangeEnd, allDates, itemReports, onSaveItemReport, zomatoWeeks }) {
  const profit = calc.netPL >= 0;
  const [showItems, setShowItems] = useState(false);
  const [showFeeAnatomy, setShowFeeAnatomy] = useState(true);
  const [selectedReportKey, setSelectedReportKey] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [reportStart, setReportStart] = useState("");
  const [reportEnd, setReportEnd] = useState("");
  const [reportText, setReportText] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reportError, setReportError] = useState("");

  const sortedReports = [...itemReports].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const activeReport = sortedReports.find((r) => `${r.startDate}_${r.endDate}` === selectedReportKey) || sortedReports[0];

  const handleProcessReport = async () => {
    if (!reportStart || !reportEnd || !reportText.trim()) { setReportError("Start date, end date, aur report text — teeno chahiye."); return; }
    setReportLoading(true); setReportError(""); setReportNote("");
    try {
      const rows = await extractItemReportFromText(reportText);
      if (!rows.length) { setReportError("Report se koi item nahi mila. Text format check karo."); return; }
      const { cutPct, weeksUsed } = deriveCutPctFromWeeks(zomatoWeeks, reportStart, reportEnd);
      const effectiveCut = cutPct != null ? cutPct : 0.45;
      const computed = buildItemComparison(rows, effectiveCut);
      const report = { startDate: reportStart, endDate: reportEnd, computed, cutPctUsed: effectiveCut, weeksUsedForCut: weeksUsed };
      await onSaveItemReport(report);
      setSelectedReportKey(`${reportStart}_${reportEnd}`);
      setReportText(""); setShowUpload(false);
      if (weeksUsed > 0) {
        setReportNote(`${computed.length} dishes match hui. Cut% (${(effectiveCut * 100).toFixed(1)}%) ${weeksUsed} Zomato settlement week${weeksUsed > 1 ? "s" : ""} se nikala gaya jo is period se overlap karti hai.`);
      } else {
        setReportNote(`${computed.length} dishes match hui. Is period (${reportStart} se ${reportEnd}) ke liye koi Zomato settlement week nahi mili — default 45% cut estimate use kiya. Accurate result ke liye pehle "Zomato Week" tab me is period ki settlement add karo.`);
      }
    } catch (e) {
      console.error(e);
      setReportError("Report process karne me error aaya: " + e.message);
    } finally { setReportLoading(false); }
  };

  const coverage = activeReport ? checkCoverage(activeReport, zomatoWeeks) : null;

  return (
    <div>
      <div className="ledger-card" style={{ padding: "1rem 1.2rem", marginBottom: "1rem", display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
        <Calendar size={16} />
        <div><label>Start</label><input type="date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} style={{ width: 150 }} /></div>
        <div><label>End</label><input type="date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} style={{ width: 150 }} /></div>
        <div style={{ display: "flex", gap: "0.4rem", marginLeft: "auto" }}>
          <button className="btn ghost" onClick={() => { if (allDates.length) { setRangeStart(allDates[0]); setRangeEnd(allDates[allDates.length - 1]); } }}>Pura Data</button>
          <button className="btn ghost" onClick={() => { if (allDates.length) { setRangeStart(allDates[Math.max(0, allDates.length - 7)]); setRangeEnd(allDates[allDates.length - 1]); } }}>Last 7 din</button>
        </div>
      </div>

      <div className="ledger-card" style={{ padding: "1.5rem", boxShadow: "0 12px 30px rgba(0,0,0,0.35)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.7rem", color: "#6b6353", textTransform: "uppercase", letterSpacing: "0.1em" }}>Net Profit / Loss ({calc.daysInRange} din)</div>
            <div className={"serif " + (profit ? "ink-black" : "ink-red")} style={{ fontSize: "2.3rem", fontWeight: 700, lineHeight: 1.1, marginTop: "0.2rem" }}>{profit ? "+" : ""}{inr(calc.netPL)}</div>
            <div style={{ fontSize: "0.78rem", color: "#6b6353" }}>Revenue {inr(calc.totalRevenue)} − Total Cost {inr(calc.totalCost)}</div>
          </div>
          <span className={"stamp " + (profit ? "profit" : "")}>{profit ? "Munafa" : "Nuksan"}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginTop: "1.25rem" }}>
          <ChannelCard title="Offline (Counter)" revenue={calc.offlineSale} cost={calc.offlineCost} pl={calc.offlinePL} share={calc.offlineShare} color="#22281f" />
          <ChannelCard title="Online (Zomato net)" revenue={calc.onlineRevenue} cost={calc.onlineCost} pl={calc.onlinePL} share={calc.onlineShare} color="#9a2e2e"
            footnote={calc.onlineOrders ? `${calc.onlineOrders} orders \u00b7 ads ${inr(calc.adsSpend)}` : null} />
        </div>
        <div style={{ fontSize: "0.68rem", color: "#8c8270", marginTop: "0.8rem", display: "flex", gap: "0.4rem" }}>
          <Info size={12} style={{ flexShrink: 0, marginTop: 1 }} />
          Online revenue yahan "cash-basis" pe hai — matlab jab Zomato ka paisa bank me actually credit hua (Payout Date), tabhi count hota hai. Agar koi week ka order isi range me hua par payout abhi tak nahi aaya (settlement lag ~3-9 din), to woh is total me nahi dikhega — yeh galti nahi, sahi hai.
        </div>
      </div>

      <div className="ledger-card" style={{ marginTop: "1rem" }}>
        <button onClick={() => setShowFeeAnatomy((v) => !v)} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.3rem", background: "transparent", border: "none", cursor: "pointer", color: "#2a241c" }}>
          <h3 className="serif" style={{ fontSize: "1rem", margin: 0 }}>Zomato Paisa Kahan Jaata Hai? (fee anatomy)</h3>
          {showFeeAnatomy ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </button>
        {showFeeAnatomy && calc.onlineGross > 0 && (
          <div style={{ padding: "0 1.3rem 1.2rem" }}>
            <WaterfallRow label="Gross Sale (menu-listed price pe jo bika)" value={calc.onlineGross} bold />
            <WaterfallRow label="− Tumhara apna Discount (Promo/Flat/Gold)" value={-calc.onlineDiscount} />
            <WaterfallRow label="− Zomato Commission + Tax (GST/TDS)" value={-calc.onlineFeeTax} />
            <WaterfallRow label="− Ads Spend" value={-calc.adsSpend} />
            <div style={{ borderTop: "2px solid #22281f", marginTop: "0.4rem", paddingTop: "0.4rem" }}>
              <WaterfallRow label="= Net Payout (jo bank me aaya)" value={calc.onlineRevenue} bold highlight />
            </div>
            <div style={{ fontSize: "0.74rem", color: "#6b6353", marginTop: "0.6rem" }}>Matlab: Gross ka sirf <strong>{pct((calc.onlineRevenue / calc.onlineGross) * 100)}</strong> hi asal me wapas aata hai.</div>
          </div>
        )}
        {showFeeAnatomy && calc.onlineGross === 0 && calc.onlineRevenue > 0 && (
          <div style={{ padding: "0 1.3rem 1.2rem" }}>
            <WaterfallRow label="= Net Payout (jo bank me aaya)" value={calc.onlineRevenue} bold highlight />
            <div className="warn-box" style={{ marginTop: "0.6rem" }}><AlertTriangle size={14} style={{ flexShrink: 0 }} />Is settlement week ka pura breakdown (Gross/Discount/Ads) save nahi hai — sirf Net Payout pata hai. "Zomato Week" tab me jaa kar pure details add karo taaki yeh waterfall poora dikhe.</div>
          </div>
        )}
        {showFeeAnatomy && calc.onlineGross === 0 && calc.onlineRevenue === 0 && (<div style={{ padding: "0 1.3rem 1.2rem", fontSize: "0.78rem", color: "#8c8270" }}>Is period me koi Zomato week credited nahi hui (koi payout date is range me nahi aati).</div>)}
      </div>

      <div className="ledger-card" style={{ padding: "1.25rem 1.5rem", marginTop: "1rem" }}>
        <h3 className="serif" style={{ fontSize: "1rem", margin: "0 0 0.75rem" }}>Cost Breakdown</h3>
        <Row label="Fixed Cost (prorated)" value={calc.totalFixed} />
        <Row label="Variable Cost (raw material, staff cash, etc.)" value={calc.variableCost} />
        <div style={{ borderTop: "1px solid #d8cdaa", margin: "0.5rem 0" }} />
        {Object.entries(calc.catBreak).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (<Row key={cat} label={cat} value={amt} small />))}
        {Object.keys(calc.catBreak).length === 0 && (<div style={{ fontSize: "0.78rem", color: "#8c8270" }}>Is period me koi daily expense entry nahi hai.</div>)}
      </div>

      <div className="ledger-card" style={{ marginTop: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "1rem 1.3rem", flexWrap: "wrap", gap: "0.6rem" }}>
          <div>
            <h3 className="serif" style={{ fontSize: "1rem", margin: 0 }}>Dish-wise Reality Check</h3>
            {activeReport && <div style={{ fontSize: "0.7rem", color: "#8c8270" }}>{activeReport.startDate} se {activeReport.endDate}</div>}
          </div>
          <button onClick={() => setShowItems((v) => !v)} style={{ background: "transparent", border: "none", cursor: "pointer", color: "#2a241c" }}>{showItems ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</button>
        </div>

        {showItems && (
          <div style={{ padding: "0 1.3rem 1.2rem" }}>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.8rem" }}>
              <label style={{ margin: 0 }}>Period:</label>
              <select value={selectedReportKey || (sortedReports[0] && `${sortedReports[0].startDate}_${sortedReports[0].endDate}`) || ""} onChange={(e) => setSelectedReportKey(e.target.value)} style={{ width: "auto" }}>
                {sortedReports.map((r) => (<option key={r.startDate} value={`${r.startDate}_${r.endDate}`}>{r.startDate} → {r.endDate}</option>))}
              </select>
              <button className="btn ghost" onClick={() => setShowUpload((v) => !v)}><Upload size={13} /> Naya Report Add Karo</button>
            </div>

            {showUpload && (
              <div style={{ background: "#ece2c4", borderRadius: 6, padding: "0.9rem", marginBottom: "0.9rem" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginBottom: "0.5rem" }}>
                  <div><label>Report Start Date</label><input type="date" value={reportStart} onChange={(e) => setReportStart(e.target.value)} /></div>
                  <div><label>Report End Date</label><input type="date" value={reportEnd} onChange={(e) => setReportEnd(e.target.value)} /></div>
                </div>
                <label>POS / Item-wise Report (raw text paste karo)</label>
                <textarea rows={6} value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder="Taxable aur Non-Taxable section, jaisa POS report me dikhta hai, copy-paste karo..." style={{ fontFamily: "'IBM Plex Mono',monospace" }} />
                <button className="btn" style={{ marginTop: "0.6rem" }} onClick={handleProcessReport} disabled={reportLoading}>
                  {reportLoading ? <Loader2 className="spin" size={14} /> : <ChevronRight size={14} />} Process Karo
                </button>
                {reportError && <div className="err-box" style={{ marginTop: "0.6rem" }}><AlertTriangle size={14} style={{ flexShrink: 0 }} />{reportError}</div>}
              </div>
            )}
            {reportNote && <div className="good-box" style={{ marginBottom: "0.8rem" }}><Info size={14} style={{ flexShrink: 0 }} />{reportNote}</div>}

            {activeReport && coverage && coverage.type !== "full" && (
              <div className={coverage.type === "none" ? "err-box" : "warn-box"} style={{ marginBottom: "0.8rem" }}>
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                {coverage.type === "none"
                  ? `Is report period (${activeReport.startDate} se ${activeReport.endDate}) ke liye koi Zomato settlement week nahi mili — estimated cut% (${(activeReport.cutPctUsed * 100).toFixed(1)}%) use ho raha hai, accurate nahi hai.`
                  : `Partial match: Zomato settlement sirf ${coverage.weeksUsed} week ka data cover karti hai is poore period ke liye. Cut% (${(activeReport.cutPctUsed * 100).toFixed(1)}%) approximate hai.`}
              </div>
            )}
            {activeReport && coverage && coverage.type === "full" && (
              <div className="good-box" style={{ marginBottom: "0.8rem" }}><CheckCircle2 size={14} style={{ flexShrink: 0 }} />Dates match hain — yeh analysis accurate hai (cut% {(activeReport.cutPctUsed * 100).toFixed(1)}%, {coverage.weeksUsed} settlement week se).</div>
            )}

            {activeReport ? (
              <div style={{ maxHeight: 420, overflowY: "auto" }}>
                <table>
                  <thead><tr><th>Dish</th><th style={{ textAlign: "right" }}>Off ₹/plate</th><th style={{ textAlign: "right" }}>Zomato Listed</th><th style={{ textAlign: "right" }}>Aap ko Mila</th><th style={{ textAlign: "right" }}>Gap</th><th style={{ textAlign: "right" }}>Asar (₹)</th></tr></thead>
                  <tbody>
                    {activeReport.computed.map((r, i) => (
                      <tr key={i}>
                        <td>{r.item}</td>
                        <td style={{ textAlign: "right" }}>₹{r.offNet.toFixed(0)}</td>
                        <td style={{ textAlign: "right", color: "#8c8270" }}>{r.zomatoListedPrice != null ? "₹" + r.zomatoListedPrice.toFixed(0) : "—"}</td>
                        <td style={{ textAlign: "right" }}>₹{r.onNet.toFixed(0)}</td>
                        <td className="ink-red" style={{ textAlign: "right" }}>{r.gap != null ? r.gap.toFixed(1) + "%" : "—"}</td>
                        <td className="ink-red" style={{ textAlign: "right", fontWeight: 600 }}>{inr(r.stake)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (<div style={{ fontSize: "0.8rem", color: "#8c8270" }}>Koi item report nahi mila. "Naya Report Add Karo" se ek upload karo.</div>)}

            <div style={{ fontSize: "0.72rem", color: "#8c8270", marginTop: "0.6rem", display: "flex", gap: "0.4rem" }}>
              <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              Yeh revenue-side gap hai (raw material cost shamil nahi) — dish ka pura profit/loss nahi, sirf channel-difference dikhata hai.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function checkCoverage(report, zomatoWeeks) {
  const overlapping = (zomatoWeeks || []).filter((w) => w.weekStart && w.weekEnd && rangeOverlap(report.startDate, report.endDate, w.weekStart, w.weekEnd));
  if (!overlapping.length) return { type: "none", weeksUsed: 0 };
  const coveredStart = overlapping.reduce((min, w) => (w.weekStart < min ? w.weekStart : min), overlapping[0].weekStart);
  const coveredEnd = overlapping.reduce((max, w) => (w.weekEnd > max ? w.weekEnd : max), overlapping[0].weekEnd);
  const full = coveredStart <= report.startDate && coveredEnd >= report.endDate;
  return { type: full ? "full" : "partial", weeksUsed: overlapping.length };
}

function WaterfallRow({ label, value, bold, highlight }) {
  const neg = value < 0;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.3rem 0", fontSize: bold ? "0.92rem" : "0.8rem", fontWeight: bold ? 700 : 400, color: highlight ? "#22281f" : neg ? "#9a2e2e" : "#2a241c" }}>
      <span>{label}</span><span>{neg ? "−" : ""}{inr(Math.abs(value))}</span>
    </div>
  );
}
function ChannelCard({ title, revenue, cost, pl, share, color, footnote }) {
  const profit = pl >= 0;
  return (
    <div style={{ borderTop: `2px solid ${color}`, paddingTop: "0.6rem" }}>
      <div style={{ fontSize: "0.7rem", color: "#6b6353", textTransform: "uppercase" }}>{title} <span style={{ opacity: 0.6 }}>({pct(share * 100)})</span></div>
      <div className="serif" style={{ fontSize: "1.25rem", fontWeight: 700, color: profit ? "#22281f" : "#9a2e2e" }}>{profit ? "+" : ""}{inr(pl)}</div>
      <div style={{ fontSize: "0.72rem", color: "#8c8270" }}>Rev {inr(revenue)} − Cost {inr(cost)}</div>
      {footnote && <div style={{ fontSize: "0.7rem", color: "#8c8270", marginTop: 2 }}>{footnote}</div>}
    </div>
  );
}
function Row({ label, value, small }) {
  return (<div style={{ display: "flex", justifyContent: "space-between", padding: small ? "0.2rem 0" : "0.35rem 0", fontSize: small ? "0.74rem" : "0.85rem", color: small ? "#6b6353" : "#2a241c" }}><span>{label}</span><span style={{ fontWeight: small ? 400 : 600 }}>{inr(value)}</span></div>);
}

function EntryTab({ daily, onSave }) {
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [offlineSale, setOfflineSale] = useState("");
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState("photo");
  const [bulkText, setBulkText] = useState("");
  const [parseNote, setParseNote] = useState("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState("");

  useEffect(() => {
    const existing = daily[date];
    if (existing) {
      setOfflineSale(String(existing.offlineSale ?? ""));
      setRows(existing.expenses?.length ? existing.expenses.map((e) => ({ ...e, amount: String(e.amount) })) : []);
    } else { setOfflineSale(""); setRows([]); }
    setBulkText(""); setParseNote(""); setOcrError("");
  }, [date]);

  const applyParsed = (todaySale, zomatoGross, items, source) => {
    setRows(items.map((it) => ({ category: it.category, desc: it.desc, amount: String(it.amount) })));
    let note = `${items.length} items ${source} se mil gaye — neeche category review kar lo.`;
    if (todaySale != null && zomatoGross != null) {
      const off = todaySale - zomatoGross;
      setOfflineSale(String(off));
      note += ` Offline Sale auto = ${inr(todaySale)} − ${inr(zomatoGross)} = ${inr(off)}.`;
    } else if (todaySale != null) note += ` "Zomato" line nahi mili, Offline Sale manually bharo.`;
    setParseNote(note);
  };

  const handlePhoto = async (file) => {
    if (!file) return;
    setOcrLoading(true); setOcrError(""); setParseNote("");
    try {
      const result = await extractDailyExpenseFromPhoto(file);
      if (!result.items || !result.items.length) { setOcrError("Photo me koi item samajh nahi aaya, dobara saaf photo try karo."); return; }
      applyParsed(result.todaySale, result.zomatoGross, result.items, "photo");
    } catch (e) {
      console.error(e);
      setOcrError("Photo padhne me error aaya: " + e.message);
    } finally { setOcrLoading(false); }
  };

  const handleParseText = () => {
    if (!bulkText.trim()) return;
    const { todaySale, zomatoGross, items } = parseBulkText(bulkText);
    if (!items.length) { setParseNote('Koi item samajh nahi aaya — format check karo ("Item - Amount" per line).'); return; }
    applyParsed(todaySale, zomatoGross, items, "text");
  };

  const updateRow = (i, field, val) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, [field]: val } : row)));
  const addRow = () => setRows((r) => [...r, { category: "Chicken", desc: "", amount: "" }]);
  const removeRow = (i) => setRows((r) => r.filter((_, idx) => idx !== i));
  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const handleSave = () => {
    const cleanRows = rows.filter((r) => r.amount !== "" && !isNaN(Number(r.amount)));
    onSave({ date, offlineSale: Number(offlineSale) || 0, expenses: cleanRows.map((r) => ({ category: r.category, desc: r.desc, amount: Number(r.amount) })) });
  };

  return (
    <div>
      <div className="ledger-card" style={{ padding: "1.1rem 1.4rem", marginBottom: "1rem" }}>
        <div style={{ marginBottom: "0.75rem" }}><label>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 180 }} /></div>

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.8rem" }}>
          <button className="btn" style={{ background: mode === "photo" ? "#9a2e2e" : "#46402f" }} onClick={() => setMode("photo")}><Upload size={14} /> Gallery se Photo</button>
          <button className="btn" style={{ background: mode === "type" ? "#9a2e2e" : "#46402f" }} onClick={() => setMode("type")}><Type size={14} /> Type Karo</button>
        </div>

        {mode === "photo" && (
          <div>
            <label htmlFor="photo-input">
              <div className="dropzone">
                {ocrLoading ? (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem", color: "#9a8f74" }}>
                    <Loader2 className="spin" size={26} /><span style={{ fontSize: "0.8rem" }}>Photo padh rahe hain... (10-15 sec)</span>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem", color: "#9a8f74" }}>
                    <Upload size={26} /><span style={{ fontSize: "0.85rem" }}>Gallery se notebook page ki photo chuno</span>
                    <span style={{ fontSize: "0.7rem" }}>AI khud item, amount, aur category nikal lega</span>
                  </div>
                )}
              </div>
            </label>
            <input id="photo-input" type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handlePhoto(e.target.files?.[0])} disabled={ocrLoading} />
            <div style={{ fontSize: "0.68rem", color: "#8c8270", marginTop: "0.4rem" }}>Pehle apne phone ke Camera/Gallery app se photo khinch lo, fir yahan se select karo.</div>
            {ocrError && <div className="err-box" style={{ marginTop: "0.5rem" }}><AlertTriangle size={14} style={{ flexShrink: 0 }} />{ocrError}</div>}
          </div>
        )}

        {mode === "type" && (
          <div>
            <textarea rows={6} value={bulkText} onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Milk biscuit - 120\nDahi - 386+244\nChicken - 2250\nRamesh salary adv - 500\n...\nToday sale - 29221\nZomato - 15612"}
              style={{ fontFamily: "'IBM Plex Mono',monospace", resize: "vertical" }} />
            <button className="btn" style={{ marginTop: "0.5rem" }} onClick={handleParseText}><ChevronRight size={14} /> Parse Karo</button>
          </div>
        )}
        {parseNote && <div style={{ fontSize: "0.72rem", color: "#6b6353", marginTop: "0.5rem" }}>{parseNote}</div>}
      </div>

      <div className="ledger-card" style={{ padding: "1.25rem 1.4rem" }}>
        <div style={{ marginBottom: "1rem" }}><label>Offline (Counter) Sale ₹</label><input type="number" value={offlineSale} onChange={(e) => setOfflineSale(e.target.value)} placeholder="0" style={{ maxWidth: 220 }} /></div>

        <label style={{ marginBottom: "0.4rem" }}>Aaj ke Expenses ({rows.length})</label>
        {rows.length === 0 && <div style={{ fontSize: "0.78rem", color: "#8c8270", marginBottom: "0.5rem" }}>Gallery se photo chuno ya type karo upar — items yahan dikhenge.</div>}
        {rows.map((row, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 0.8fr auto", gap: "0.4rem", marginBottom: "0.4rem" }}>
            <select value={row.category} onChange={(e) => updateRow(i, "category", e.target.value)} style={row.category === "Other" ? { borderColor: "#c9a063" } : {}}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input placeholder="Vendor / detail" value={row.desc} onChange={(e) => updateRow(i, "desc", e.target.value)} />
            <input type="number" placeholder="₹" value={row.amount} onChange={(e) => updateRow(i, "amount", e.target.value)} />
            <button className="btn danger" onClick={() => removeRow(i)} style={{ padding: "0.4rem" }}><Trash2 size={14} /></button>
          </div>
        ))}
        <button className="btn ghost" onClick={addRow} style={{ marginTop: "0.3rem" }}><Plus size={14} /> Item add karo</button>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem", borderTop: "1px solid #d8cdaa", paddingTop: "0.75rem" }}>
          <div style={{ fontSize: "0.85rem" }}>Total Expense: <strong>{inr(total)}</strong></div>
          <button className="btn" onClick={handleSave}><Save size={14} /> Din Save Karo</button>
        </div>
      </div>
    </div>
  );
}

function HistoryTab({ daily, weeks, onDelete }) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [section, setSection] = useState("daily");
  const dates = Object.keys(daily).sort().reverse().filter((d) => d.includes(search));

  const monthTotal = dates.reduce((acc, d) => {
    const e = daily[d];
    const exp = (e.expenses || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
    acc.sale += Number(e.offlineSale) || 0; acc.exp += exp; return acc;
  }, { sale: 0, exp: 0 });

  return (
    <div>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.9rem" }}>
        <button className="btn" style={{ background: section === "daily" ? "#9a2e2e" : "#46402f" }} onClick={() => setSection("daily")}><BookOpen size={14} /> Daily Records</button>
        <button className="btn" style={{ background: section === "zomato" ? "#9a2e2e" : "#46402f" }} onClick={() => setSection("zomato")}><Receipt size={14} /> Zomato Weeks</button>
      </div>

      {section === "daily" && (
        <>
          <div className="ledger-card" style={{ padding: "1rem 1.2rem", marginBottom: "1rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 8, top: 11 }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Date dhoondo (2026-06-15)" style={{ paddingLeft: "1.7rem", width: 220 }} />
            </div>
            <div style={{ fontSize: "0.78rem", color: "#6b6353" }}>{dates.length} din &middot; Sale {inr(monthTotal.sale)} &middot; Expense {inr(monthTotal.exp)}</div>
          </div>

          <div className="ledger-card" style={{ overflow: "hidden" }}>
            {dates.map((d) => {
              const entry = daily[d];
              const exp = (entry.expenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0);
              const isOpen = expanded === d;
              const net = (Number(entry.offlineSale) || 0) - exp;
              return (
                <div key={d} style={{ borderBottom: "1px solid #e6ddc4" }}>
                  <div onClick={() => setExpanded(isOpen ? null : d)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.7rem 1rem", cursor: "pointer" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<strong style={{ fontSize: "0.82rem" }}>{d}</strong></div>
                    <div style={{ display: "flex", gap: "1.2rem", fontSize: "0.78rem" }}>
                      <span>Sale: {inr(entry.offlineSale)}</span>
                      <span className="ink-red">Exp: {inr(exp)}</span>
                      <span style={{ fontWeight: 600, color: net >= 0 ? "#22281f" : "#9a2e2e" }}>Net: {inr(net)}</span>
                      <button className="btn danger" style={{ padding: "0.15rem 0.4rem" }} onClick={(e) => { e.stopPropagation(); onDelete(d); }}><Trash2 size={12} /></button>
                    </div>
                  </div>
                  {isOpen && (
                    <div style={{ padding: "0 1rem 0.8rem 2.2rem" }}>
                      <table>
                        <thead><tr><th>Category</th><th>Detail</th><th style={{ textAlign: "right" }}>₹</th></tr></thead>
                        <tbody>{(entry.expenses || []).map((e, i) => (<tr key={i}><td>{e.category}</td><td style={{ color: "#6b6353" }}>{e.desc}</td><td style={{ textAlign: "right" }}>{inr(e.amount)}</td></tr>))}</tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
            {dates.length === 0 && <div style={{ padding: "1.2rem", fontSize: "0.8rem", color: "#8c8270" }}>Koi record nahi mila.</div>}
          </div>
        </>
      )}

      {section === "zomato" && (
        <div className="ledger-card" style={{ padding: "1rem 1.2rem", overflowX: "auto" }}>
          <div style={{ fontSize: "0.78rem", color: "#6b6353", marginBottom: "0.6rem" }}>{weeks.length} settled weeks &middot; Total Net Payout {inr(weeks.reduce((s, w) => s + (Number(w.netPayout) || 0), 0))}</div>
          <table>
            <thead><tr><th>Week</th><th style={{ textAlign: "right" }}>Gross</th><th style={{ textAlign: "right" }}>Discount</th><th style={{ textAlign: "right" }}>Net Payout</th><th style={{ textAlign: "right" }}>Orders</th><th style={{ textAlign: "right" }}>Ads</th><th>Payout Date</th></tr></thead>
            <tbody>
              {weeks.slice().reverse().map((w) => (
                <tr key={w.weekStart}>
                  <td>{w.weekStart} → {w.weekEnd}</td>
                  <td style={{ textAlign: "right" }}>{inr(w.grossSale)}</td>
                  <td className="ink-red" style={{ textAlign: "right" }}>{inr(w.discount)}</td>
                  <td className="ink-red" style={{ textAlign: "right", fontWeight: 600 }}>{inr(w.netPayout)}</td>
                  <td style={{ textAlign: "right" }}>{w.orders}</td>
                  <td style={{ textAlign: "right" }}>{inr(w.adsSpend)}</td>
                  <td>{w.payoutDate}</td>
                </tr>
              ))}
              {weeks.length === 0 && <tr><td colSpan={7} style={{ color: "#8c8270" }}>Koi Zomato week save nahi hui abhi.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ZomatoTab({ weeks, onSave, onDelete }) {
  const blank = { weekStart: "", weekEnd: "", grossSale: "", discount: "", netPayout: "", orders: "", adsSpend: "", payoutDate: "" };
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const set = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const applyExtracted = (ex, source) => {
    setForm((f) => ({
      weekStart: ex.weekStart || f.weekStart, weekEnd: ex.weekEnd || f.weekEnd, payoutDate: ex.payoutDate || f.payoutDate,
      grossSale: ex.grossSale != null ? String(ex.grossSale) : f.grossSale,
      discount: ex.discount != null ? String(ex.discount) : f.discount,
      netPayout: ex.netPayout != null ? String(ex.netPayout) : f.netPayout,
      orders: ex.orders != null ? String(ex.orders) : f.orders,
      adsSpend: ex.adsSpend != null ? String(ex.adsSpend) : f.adsSpend,
    }));
    const missingDates = !ex.weekStart || !ex.weekEnd || !ex.payoutDate;
    setNote(`${source} se data mil gaya — neeche check kar lo${missingDates ? " (kuch dates khud bharo, file me clearly nahi mile)" : " (dates bhi auto-detect ho gaye)"}.`);
  };

  const handlePhoto = async (file) => {
    if (!file) return;
    setLoading(true); setError(""); setNote("");
    try { applyExtracted(await extractZomatoFromPhoto(file), "Screenshot"); }
    catch (e) { console.error(e); setError("Screenshot padhne me error aaya: " + e.message); }
    finally { setLoading(false); }
  };
  const handleExcel = async (file) => {
    if (!file) return;
    setLoading(true); setError(""); setNote("");
    try {
      const buf = await file.arrayBuffer();
      applyExtracted(extractZomatoFromExcel(buf), "Excel file");
    } catch (e) { console.error(e); setError("Excel padhne me error aaya: " + e.message); }
    finally { setLoading(false); }
  };

  const handleSave = () => {
    if (!form.weekStart || !form.netPayout) { setError("Week Start aur Net Payout — dono zaroori hain."); return; }
    onSave({
      weekStart: form.weekStart, weekEnd: form.weekEnd, payoutDate: form.payoutDate,
      grossSale: Number(form.grossSale) || 0, discount: Number(form.discount) || 0,
      netPayout: Number(form.netPayout) || 0, orders: Number(form.orders) || 0, adsSpend: Number(form.adsSpend) || 0,
    });
    setForm(blank); setNote(""); setError("");
  };

  return (
    <div>
      <div className="ledger-card" style={{ padding: "1.1rem 1.4rem", marginBottom: "1rem" }}>
        <h3 className="serif" style={{ fontSize: "0.95rem", margin: "0 0 0.6rem" }}>Settlement Upload Karo</h3>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <label htmlFor="zomato-photo">
            <div className="dropzone" style={{ padding: "1rem 1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Upload size={18} /><span style={{ fontSize: "0.8rem" }}>Gallery se Screenshot</span>
            </div>
          </label>
          <input id="zomato-photo" type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handlePhoto(e.target.files?.[0])} disabled={loading} />
          <label htmlFor="zomato-excel">
            <div className="dropzone" style={{ padding: "1rem 1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Upload size={18} /><span style={{ fontSize: "0.8rem" }}>Excel File (Payouts Report)</span>
            </div>
          </label>
          <input id="zomato-excel" type="file" accept=".xlsx,.xls" style={{ display: "none" }} onChange={(e) => handleExcel(e.target.files?.[0])} disabled={loading} />
        </div>
        {loading && <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginTop: "0.6rem", color: "#9a8f74", fontSize: "0.8rem" }}><Loader2 className="spin" size={16} /> Padh rahe hain...</div>}
        {note && <div className="good-box" style={{ marginTop: "0.6rem" }}><CheckCircle2 size={14} style={{ flexShrink: 0 }} />{note}</div>}
        {error && <div className="err-box" style={{ marginTop: "0.6rem" }}><AlertTriangle size={14} style={{ flexShrink: 0 }} />{error}</div>}
      </div>

      <div className="ledger-card" style={{ padding: "1.25rem 1.4rem" }}>
        <h3 className="serif" style={{ fontSize: "0.95rem", margin: "0 0 0.75rem" }}>Review &amp; Save</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.6rem" }}>
          <div><label>Week Start</label><input type="date" value={form.weekStart} onChange={(e) => set("weekStart", e.target.value)} /></div>
          <div><label>Week End</label><input type="date" value={form.weekEnd} onChange={(e) => set("weekEnd", e.target.value)} /></div>
          <div><label>Payout Date</label><input type="date" value={form.payoutDate} onChange={(e) => set("payoutDate", e.target.value)} /></div>
          <div><label>Gross Sale (Item Subtotal) ₹</label><input type="number" value={form.grossSale} onChange={(e) => set("grossSale", e.target.value)} /></div>
          <div><label>Tumhara Discount (Promo+Flat) ₹</label><input type="number" value={form.discount} onChange={(e) => set("discount", e.target.value)} /></div>
          <div><label>Net Payout (actual credited) ₹</label><input type="number" value={form.netPayout} onChange={(e) => set("netPayout", e.target.value)} /></div>
          <div><label>Orders</label><input type="number" value={form.orders} onChange={(e) => set("orders", e.target.value)} /></div>
          <div><label>Ads Spend ₹</label><input type="number" value={form.adsSpend} onChange={(e) => set("adsSpend", e.target.value)} /></div>
        </div>
        <button className="btn" style={{ marginTop: "1rem" }} onClick={handleSave}><Save size={14} /> Week Save Karo</button>
      </div>

      <div className="ledger-card" style={{ marginTop: "1rem", padding: "1rem 1.2rem", overflowX: "auto" }}>
        <h3 className="serif" style={{ fontSize: "0.95rem", margin: "0 0 0.6rem" }}>Saare Settled Weeks ({weeks.length})</h3>
        <table>
          <thead><tr><th>Week</th><th style={{ textAlign: "right" }}>Gross</th><th style={{ textAlign: "right" }}>Discount</th><th style={{ textAlign: "right" }}>Net Payout</th><th style={{ textAlign: "right" }}>Orders</th><th style={{ textAlign: "right" }}>Ads</th><th>Payout Date</th><th></th></tr></thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.weekStart}>
                <td>{w.weekStart} → {w.weekEnd}</td>
                <td style={{ textAlign: "right" }}>{inr(w.grossSale)}</td>
                <td className="ink-red" style={{ textAlign: "right" }}>{inr(w.discount)}</td>
                <td className="ink-red" style={{ textAlign: "right", fontWeight: 600 }}>{inr(w.netPayout)}</td>
                <td style={{ textAlign: "right" }}>{w.orders}</td>
                <td style={{ textAlign: "right" }}>{inr(w.adsSpend)}</td>
                <td>{w.payoutDate}</td>
                <td><button className="btn danger" style={{ padding: "0.25rem 0.5rem" }} onClick={() => onDelete(w.weekStart)}><Trash2 size={12} /></button></td>
              </tr>
            ))}
            {weeks.length === 0 && <tr><td colSpan={8} style={{ color: "#8c8270" }}>Koi week save nahi hui abhi.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SetupTab({ fixed, onSave }) {
  const [local, setLocal] = useState(fixed);
  useEffect(() => setLocal(fixed), [fixed]);
  const updateLine = (bucket, i, field, val) => setLocal((f) => { const arr = [...f[bucket]]; arr[i] = { ...arr[i], [field]: val }; return { ...f, [bucket]: arr }; });
  const addLine = (bucket) => setLocal((f) => ({ ...f, [bucket]: [...f[bucket], { name: "", amount: "" }] }));
  const removeLine = (bucket, i) => setLocal((f) => ({ ...f, [bucket]: f[bucket].filter((_, idx) => idx !== i) }));
  const handleSave = () => { const clean = (arr) => arr.map((x) => ({ name: x.name, amount: Number(x.amount) || 0 })); onSave({ offlineOnly: clean(local.offlineOnly), onlineOnly: clean(local.onlineOnly), shared: clean(local.shared) }); };
  const buckets = [
    { key: "offlineOnly", label: "Offline-Only (sirf counter ke liye)", color: "#22281f", help: "Dining rent, service staff — sirf offline channel ko lagta hai" },
    { key: "onlineOnly", label: "Online-Only (sirf Zomato ke liye)", color: "#9a2e2e", help: "Delivery staff jaisa kharcha — sirf online ko lagta hai" },
    { key: "shared", label: "Shared (dono channel allocate hoga, revenue% se)", color: "#6b6353", help: "Kitchen, manager, electricity, maintenance — dono use karte hain" },
  ];
  return (
    <div>
      {buckets.map((b) => (
        <div key={b.key} className="ledger-card" style={{ padding: "1.1rem 1.3rem", marginBottom: "0.9rem", borderLeft: `4px solid ${b.color}` }}>
          <h3 className="serif" style={{ fontSize: "0.95rem", margin: "0 0 0.15rem" }}>{b.label}</h3>
          <div style={{ fontSize: "0.72rem", color: "#6b6353", marginBottom: "0.6rem" }}>{b.help}</div>
          {local[b.key].map((line, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr auto", gap: "0.4rem", marginBottom: "0.35rem" }}>
              <input value={line.name} onChange={(e) => updateLine(b.key, i, "name", e.target.value)} placeholder="Item naam" />
              <input type="number" value={line.amount} onChange={(e) => updateLine(b.key, i, "amount", e.target.value)} placeholder="₹/month" />
              <button className="btn danger" style={{ padding: "0.4rem" }} onClick={() => removeLine(b.key, i)}><Trash2 size={14} /></button>
            </div>
          ))}
          <button className="btn ghost" onClick={() => addLine(b.key)}><Plus size={14} /> Add</button>
          <div style={{ textAlign: "right", marginTop: "0.5rem", fontWeight: 600, fontSize: "0.85rem" }}>Total: {inr(bucketTotal(local[b.key]))}</div>
        </div>
      ))}
      <button className="btn" onClick={handleSave}><Save size={14} /> Fixed Costs Save Karo</button>
    </div>
  );
}
