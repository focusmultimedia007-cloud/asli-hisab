# Asli Hisaab — Happy Punjab Khata

Yeh ek real, deploy karne wala web app hai (Claude.ai ke sandboxed preview se bahar) — isliye Gallery photo upload aur Excel upload sab kaam karega, kyunki yeh ek normal website hai jo kisi bhi browser me khulegi.

## Kya hai isme

- **Dashboard**: Real Profit/Loss, channel-wise (Offline vs Online), Zomato fee anatomy waterfall, dish-wise reality check
- **Aaj ka Entry**: Roz ka offline sale + expenses — Gallery se photo upload karo, AI khud parse karega (category auto-detect)
- **Khata (History)**: Saare purane din + Zomato weeks, ek hi jagah
- **Zomato Week**: Settlement screenshot ya Excel file (.xlsx) upload karo — AI/parser khud fields nikal lega (date range bhi auto-detect)
- **Fixed Costs**: Rent, salary, etc. teen buckets me — Offline-only / Online-only / Shared (revenue-% se allocate)

Tumhara real June 2026 data already isme load hai (1-21 June ka, 3 Zomato settlement weeks ke saath).

## ⚠️ Important: Net P&L "cash-basis" pe hai

Dashboard ka Online revenue **payout date** ke hisaab se count hota hai — matlab jab Zomato ka paisa **bank me actually aaya**, tabhi. Agar koi week ka order isi date-range me hua ho par uska payout abhi tak nahi aaya (settlement me 3-9 din lagte hain), to woh us period ke total me nahi dikhega.

Isliye agar tum "Pura Data" (poore daily-entry range) select karo aur usme se koi recent week ka payout abhi pending ho, to Net P&L thoda kam ya negative dikh sakta hai — yeh bug nahi hai, sahi cash-flow picture hai. Jaise-jaise woh payout aata hai aur tum use "Zomato Week" tab me add karte ho, number apne aap sudhar jayega.

---

## Naya kya hai is build me (v2 — pichli problems fix kiye)

1. **Code 4 modules me clean split hai** (`src/lib/core.js`, `extract.js`, `calc.js`, `seedData.js`) — sab kuch independently test kiya gaya hai, koi adhoora/broken function nahi.
2. **Zomato Excel se date range bhi auto-detect hota hai** ("Payout for" aur "Payout date" labels se) — pehle sirf amounts aate the.
3. **Date-mismatch handling**: Jab tum "Dish-wise Reality Check" ke liye POS item report upload karo, app check karta hai ki uske dates kisi saved Zomato settlement week se match karte hain ya nahi:
   - **Green tick** = pura match, accurate result
   - **Yellow warning** = partial match, approximate
   - **Red warning** = koi match nahi, sirf estimate (default 45% cut) use ho raha hai
4. **Fee Anatomy waterfall** ab gracefully handle karta hai agar kisi week ka sirf Net Payout pata hai (poora breakdown nahi) — error nahi dikhata, clearly bata deta hai ki data incomplete hai.
5. **Backend module-type bug fix**: `api/claude.js` pehle galat tarike se CommonJS samjha ja sakta tha Vercel pe (deployment fail ho sakta tha) — ab `package.json` me `"type": "module"` set hai, aur build script ko `.cjs` extension diya gaya hai taaki dono saath chal sakein. Yeh maine khud test karke pakड़ा aur fix kiya.

---

## Deploy kaise karein (15 minute, ek baar ka kaam)

### Step 1: Anthropic API key lo
1. https://console.anthropic.com pe jao, account banao (agar nahi hai)
2. "API Keys" section me jaa kar ek naya key banao (starts with `sk-ant-...`)
3. Thoda balance/credit add karo (₹500-1000 kaafi mahino ke liye chalega — photo padhna bahut cheap hai, ~₹0.50-1 per photo)
4. Key ko safe jagah copy kar lo

### Step 2: Vercel pe deploy karo (free)
1. https://vercel.com pe jao, GitHub se signup karo (free)
2. Is poore folder ko GitHub pe ek naya repository bana kar upload karo
   - Ya phir Vercel CLI use karo: `npm i -g vercel` phir `vercel` command chalao isi folder me
3. Vercel pe "Import Project" karo, yeh GitHub repo select karo
4. Deploy hone se pehle "Environment Variables" me jaa kar add karo:
   - Name: `ANTHROPIC_API_KEY`
   - Value: (Step 1 wali key paste karo)
5. "Deploy" button dabao — 1-2 minute wait karo
6. Success screen pe ek live URL milega (jaisa `asli-hisaab.vercel.app`)

### Step 3: Phone pe add karo
1. Vercel wali URL apne phone ke browser me kholo
2. Browser menu se "Add to Home Screen" karo
3. Gallery upload (photo/Excel) sab kaam karenge kyunki yeh ab ek real website hai

---

## Agar code me kuch badalna ho
1. `src/App.jsx` (UI) ya `src/lib/*.js` (logic) me changes karo
2. Terminal me `node build.cjs` chalao (isse `public/bundle.js` naya banega)
3. GitHub pe push karo — Vercel khud-ba-khud naya version deploy kar dega

## Data kahan save hota hai
Tumhare phone/browser ke `localStorage` me — yeh tumhara apna data hai, kisi server pe nahi jaata (sirf photo padhne ke liye temporarily AI ko bheja jaata hai, save nahi hota wahan).

## File structure
```
src/
  App.jsx           — saari UI (5 tabs)
  main.jsx          — entry point
  lib/
    core.js         — storage, dates, categorization, text-parsing
    extract.js      — AI photo/Excel extraction, item-comparison engine
    calc.js         — P&L calculation engine
    seedData.js      — real validated June 2026 data
api/
  claude.js          — backend proxy (API key safe rakhta hai)
public/
  index.html, bundle.js, manifest.json
```

## Important note
Abhi yeh sirf TUMHARE liye hai (personal use) — agar aage doosre restaurant owners ko bechna hai, to har user ka alag account/login chahiye hoga (Supabase jaisa backend), jo agla step hoga jab yeh tumhare apne data pe achi tarah kaam kar jaye.
