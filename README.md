# AI-Powered Cybersecurity Suite (SaaS)

A comprehensive, AI-powered cybersecurity platform built as a modern SaaS web application. It combines **fake news detection**, **phishing URL analysis**, **password strength testing**, an **AI chat assistant**, **PDF report generation**, and full **scan history** — all backed by Firebase Authentication and Firestore for persistent data storage.

---

## 🚀 Features

### 🔐 Authentication (Firebase)
- **Email/Password** sign-up and sign-in
- **Google OAuth** one-click login
- Protected routes — all tools require authentication
- Secure session management via Firebase Auth

### 📊 Threat Dashboard (`/dashboard`)
- Real-time overview of all security analyses
- **KPI cards**: Total scans, news analyzed, URLs checked, threats found
- **Pie chart**: Scan distribution across tool types
- **Bar chart**: Threats vs safe results
- **Recent activity feed** with latest scans

### 📰 News Analyzer (`/news`)
- Paste any article, headline, or social post
- AI-powered verdict: `likely_real` / `uncertain` / `likely_fake`
- Confidence score, sentiment & bias detection
- Red flags and credibility signals
- Per-claim verifiability assessment
- Powered by Groq's `llama-3.3-70b-versatile` with structured tool-calling

### 🌐 PhishGuard (`/phishing`)
- Enter any URL for comprehensive phishing analysis
- Heuristic rule-based scoring (HTTPS, IP host, punycode, brand impersonation, etc.)
- WHOIS enrichment via WhoisXMLAPI
- AI verdict: `safe` / `suspicious` / `phishing` with risk score
- Detailed breakdown with collapsible panels

### 🔑 Password Lab (`/password`)
- Real-time strength scoring (entropy, character classes, patterns)
- Crack-time estimates against multiple attack scenarios
- Strong password generator with customizable settings
- 100% client-side — passwords never leave the browser

### 🤖 AI Chat Assistant (`/chat`)
- Cybersecurity Q&A over **Groq** (same Edge Function stack as the News analyzer)
- **Tool integration**: Say "Analyze news: [text]" or paste a `https://...` link to run news / PhishGuard from chat
- Markdown-rendered responses
- Chat history persisted in Firestore
- Offline-style fallback answers if the Edge Function is unavailable

### 📄 PDF Reports (`/reports`)
- Generate comprehensive PDF security reports
- Summary tables with threat statistics
- Detailed breakdowns for news and phishing analyses
- Professional formatting with headers, tables, and page numbers
- One-click download

### 📜 Scan History (`/history`)
- Complete log of all past analyses
- Filter by scan type (news, phishing, password)
- View verdict, confidence, and risk scores
- Delete individual scans
- All data persisted in Firestore

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite 7 |
| Routing | react-router-dom v7 |
| Styling | Tailwind CSS v4 + shadcn/ui + Radix |
| State / Data | TanStack Query |
| Charts | Recharts |
| PDF Generation | jsPDF + jspdf-autotable |
| Markdown | react-markdown |
| Auth | Firebase Authentication |
| Database | Cloud Firestore |
| Backend Functions | Supabase Edge Functions (Deno) |
| AI | Groq API (llama-3.3-70b-versatile) |
| WHOIS | WhoisXMLAPI |

---

## 📁 Project Structure

```
src/
├── App.tsx                    # Router + auth-protected routes
├── main.tsx                   # Entry point with AuthProvider
├── contexts/
│   └── AuthContext.tsx         # Firebase auth context
├── components/
│   ├── AppShell.tsx            # Sidebar layout for authenticated pages
│   └── ui/                    # shadcn components
├── lib/
│   ├── firebase.ts            # Firebase config & initialization
│   ├── firestore.ts           # Firestore CRUD operations
│   ├── api.ts                 # Edge function invocation helper
│   └── utils.ts               # Utility functions
├── pages/
│   ├── Login.tsx              # Auth page (sign in / sign up / Google)
│   ├── Dashboard.tsx          # Threat dashboard with charts
│   ├── Home.tsx               # News analyzer
│   ├── Phishing.tsx           # PhishGuard URL scanner
│   ├── Password.tsx           # Password strength lab
│   ├── Chat.tsx               # AI chat assistant
│   ├── Reports.tsx            # PDF report generator
│   └── HistoryPage.tsx        # Scan history viewer
└── integrations/supabase/     # Auto-generated Supabase client

supabase/functions/
├── analyze-news/index.ts      # Groq: fake-news analysis OR AI assistant chat (`messages` in body)
└── analyze-phishing/index.ts  # Heuristics + WHOIS + Groq phishing detection
```

---

## 🔥 Firebase Setup

### Firestore Collections

| Collection | Fields |
|---|---|
| `scans` | `userId`, `type` (news/phishing/password), `input`, `source`, `result`, `createdAt` |
| `chats` | `userId`, `role` (user/assistant), `content`, `createdAt` |

### Firestore Security Rules

Copy these rules into your Firebase Console → Firestore → Rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can only read/write their own scans
    match /scans/{scanId} {
      allow read, write: if request.auth != null && request.auth.uid == resource.data.userId;
      allow create: if request.auth != null && request.auth.uid == request.resource.data.userId;
    }

    // Users can only read/write their own chat messages
    match /chats/{chatId} {
      allow read, write: if request.auth != null && request.auth.uid == resource.data.userId;
      allow create: if request.auth != null && request.auth.uid == request.resource.data.userId;
    }

    // Deny all other access
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### Firebase Authentication Setup

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project: `cybersecurity-saas`
3. Navigate to **Authentication → Sign-in method**
4. Enable **Email/Password**
5. Enable **Google** (select a support email)

---

## ☁️ Backend: Lovable Cloud

**Supabase** (Edge Functions + anon client env) and **server-side secrets** are managed through **Lovable Cloud**, not only from this repo’s `.env`.

There is **no separate “AI assistant” Edge Function**. The app uses **one** function — **`analyze-news`** — for both:

| App screen | Request body | Same Groq secret |
|---|---|---|
| News analyzer (Home) | `{ content, source? }` | `GROQ_API_KEY` |
| AI assistant (Chat) | `{ messages: [...] }` | same |

The handler in `supabase/functions/analyze-news/index.ts` branches on the body. The client wraps both in `analyzeNewsArticle` / `analyzeNewsAssistantChat` in `src/lib/api.ts` so it is obvious they are the same backend.

**Lovable** must deploy whatever is in `supabase/functions/` for this repo (e.g. when you push changes). If Chat misbehaves but News works, Lovable is often still running an **older** `analyze-news` bundle without the `{ messages }` branch — update the function there; you are not wiring a second AI service.

**Secrets** in Lovable (`Deno.env.get`):

- `GROQ_API_KEY` — news, assistant chat, and (via other functions) phishing Groq calls  
- `WHOISXML_API_KEY` — optional for phishing enrichment

---

## 🛠️ Local Development

```bash
# Install dependencies
bun install

# Start dev server
bun run dev
```

The app will be available at `http://localhost:5173`.

### Environment Variables

Lovable typically **auto-manages** `.env` with Supabase **URL + anon (publishable) key** for local and hosted builds. Those keys are safe in the browser; they **cannot** deploy Edge Functions or read Groq secrets.

Firebase client config lives in `src/lib/firebase.ts`.

### Optional: deploy Edge Functions from your machine

If you also use the Supabase CLI with a **personal access token** (not the anon key), you can run:

```bash
npm run supabase:deploy
```

That runs `scripts/supabase-deploy.ps1` (Windows), deploys `analyze-news` and `analyze-phishing`, and can push `GROQ_API_KEY` / `WHOISXML_API_KEY` from `.env` if you set them. **Lovable users** can ignore this and rely on Lovable Cloud instead.

---

## 📦 Deployment

### Vercel

1. Push to GitHub
2. Import in Vercel → framework: **Vite**
3. Build command: `bun run build`
4. Output directory: `dist`
5. SPA routing handled by `vercel.json`

### Firebase Setup Checklist

- [ ] Enable Email/Password auth in Firebase Console
- [ ] Enable Google Sign-In in Firebase Console
- [ ] Deploy Firestore security rules (see above)
- [ ] Create Firestore indexes (auto-prompted by Firebase)

---

## 🔒 Security Notes

- All API keys (Groq, WhoisXML) are stored as server-side secrets — never exposed to the browser
- Firebase Auth handles session management securely
- Firestore rules enforce per-user data isolation
- Password Lab is fully client-side — passwords never leave the browser
- Edge functions enforce CORS and request validation

---

## 📊 Data Flow

```
User → Firebase Auth → Protected Routes → Tools (News/Phishing/Password/Chat)
                                              ↓
                                    Edge Functions (Groq AI + WHOIS)
                                              ↓
                                    Results → Firestore (persisted)
                                              ↓
                                    Dashboard / History / PDF Reports
```

---

## 📝 License

MIT
