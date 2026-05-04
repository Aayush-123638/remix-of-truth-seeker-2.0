import { useState, useEffect, useMemo } from "react";
import { invokeFn } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { saveScan } from "@/lib/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import {
  ShieldCheck, ShieldAlert, ShieldX, Link2, Loader2, Brain, AlertTriangle,
  CheckCircle2, History, HelpCircle, Trash2, Globe, Activity,
  Shuffle, RotateCcw, Copy, Download, ScanSearch, Lock, Unlock, Hash,
  Fingerprint, Server, BarChart3, ChevronDown,
} from "lucide-react";

type Verdict = "safe" | "suspicious" | "phishing";
type Result = {
  verdict: Verdict; confidence: number; risk_score: number; summary: string;
  red_flags: string[]; safe_signals: string[]; impersonation_target: string;
  category: string; recommendation: string; features: any;
  rule: { score: number; reasons: string[] };
  whois?: {
    domain?: string; registrar?: string; createdDate?: string; expiresDate?: string;
    ageDays?: number | null; registrantCountry?: string; nameServers?: string[];
    error?: string; details?: Record<string, string | number>;
    contacts?: Record<string, Record<string, string | number>>;
  } | null;
};
type HistoryItem = { id: string; ts: number; url: string; result: Result };

const SAMPLE_POOL: { label: string; tone: "phish" | "safe" | "sus"; url: string }[] = [
  { label: "PayPal lookalike", tone: "phish", url: "http://paypal-account-verify.security-update.tk/login" },
  { label: "IP-only login", tone: "phish", url: "http://192.168.45.21/secure-bank/login.php" },
  { label: "@-spoof", tone: "phish", url: "http://google.com@phishy-site.xyz/verify" },
  { label: "Punycode bait", tone: "phish", url: "http://xn--pple-43d.com/account" },
  { label: "Microsoft scam", tone: "phish", url: "http://microsoft-office365-login.support-update.click/auth" },
  { label: "Crypto drainer", tone: "phish", url: "http://metamask-wallet-restore.gq/connect" },
  { label: "Shortened link", tone: "sus", url: "http://bit.ly/3xY4abc" },
  { label: "Long params URL", tone: "sus", url: "http://shop-deals-now.top/checkout?ref=aff&utm=fb&id=2384&promo=BLACKFRIDAY%20%2070%25%20OFF" },
  { label: "Google", tone: "safe", url: "https://www.google.com" },
  { label: "GitHub", tone: "safe", url: "https://github.com/login" },
  { label: "Wikipedia", tone: "safe", url: "https://en.wikipedia.org/wiki/Phishing" },
  { label: "BBC News", tone: "safe", url: "https://www.bbc.com/news" },
];

function pickSamples(n = 3) {
  const shuffled = [...SAMPLE_POOL].sort(() => Math.random() - 0.5);
  const tones = new Set<string>();
  const picked: typeof SAMPLE_POOL = [];
  for (const s of shuffled) if (picked.length < n && !tones.has(s.tone)) { picked.push(s); tones.add(s.tone); }
  for (const s of shuffled) { if (picked.length >= n) break; if (!picked.includes(s)) picked.push(s); }
  return picked;
}

const HISTORY_KEY = "phishguard.history.v1";

function verdictMeta(v: Verdict) {
  if (v === "safe") return { label: "Safe", icon: ShieldCheck, color: "text-[oklch(0.55_0.15_150)]", bg: "bg-[oklch(0.55_0.15_150)]/10", ring: "ring-[oklch(0.55_0.15_150)]/30" };
  if (v === "phishing") return { label: "Phishing", icon: ShieldX, color: "text-destructive", bg: "bg-destructive/10", ring: "ring-destructive/30" };
  return { label: "Suspicious", icon: ShieldAlert, color: "text-[oklch(0.62_0.18_75)]", bg: "bg-[oklch(0.62_0.18_75)]/10", ring: "ring-[oklch(0.62_0.18_75)]/30" };
}

export default function Phishing() {
  const { user } = useAuth();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [samples, setSamples] = useState(() => pickSamples(3));
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [tab, setTab] = useState("scan");

  useEffect(() => { try { const raw = localStorage.getItem(HISTORY_KEY); if (raw) setHistory(JSON.parse(raw)); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 25))); } catch {} }, [history]);

  const stats = useMemo(() => {
    const total = history.length;
    const phish = history.filter((h) => h.result.verdict === "phishing").length;
    const safe = history.filter((h) => h.result.verdict === "safe").length;
    const sus = history.filter((h) => h.result.verdict === "suspicious").length;
    const avg = total ? Math.round(history.reduce((a, h) => a + h.result.risk_score, 0) / total) : 0;
    return { total, phish, safe, sus, avg };
  }, [history]);

  const scan = async () => {
    if (!url.trim()) { toast.error("Enter a URL to scan."); return; }
    setLoading(true); setResult(null);
    try {
      const r = await invokeFn<Result>("analyze-phishing", { url: url.trim() });
      setResult(r);
      setHistory((h) => [{ id: crypto.randomUUID(), ts: Date.now(), url: url.trim(), result: r }, ...h].slice(0, 25));
      if (user) saveScan(user.uid, { type: "phishing", input: url.trim(), result: r }).catch(() => {});
      toast.success("Scan complete");
    } catch (e: any) { toast.error(e?.message || "Scan failed"); } finally { setLoading(false); }
  };

  return (
    <div className="bg-background text-foreground">
      <Toaster richColors position="top-center" />

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "repeating-linear-gradient(0deg, currentColor 0 1px, transparent 1px 32px), repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 32px)" }} />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-8 sm:pb-10">
          <div className="max-w-3xl">
            <Badge className="mb-5 bg-accent/10 text-accent border-accent/20" variant="outline">Don't get hooked</Badge>
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.1]" style={{ fontFamily: "Georgia, 'Playfair Display', serif" }}>
              Detect <span className="italic text-accent">phishing</span> URLs in seconds.
            </h1>
            <p className="mt-4 sm:mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
              Paste any link. We extract 20+ lexical features (length, entropy, TLD, brand cues, punycode, IP hosts) and combine a rule-based ML scorer with an AI reasoner for a calibrated phishing verdict.
            </p>
            <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 max-w-2xl">
              <DashStat icon={BarChart3} label="Scans" value={stats.total} />
              <DashStat icon={ShieldX} label="Phishing" value={stats.phish} accent="destructive" />
              <DashStat icon={ShieldCheck} label="Safe" value={stats.safe} accent="success" />
              <DashStat icon={Fingerprint} label="Avg risk" value={`${stats.avg}%`} />
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-12 sm:pb-16">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <div className="mb-5 -mx-4 sm:mx-0 overflow-x-auto">
            <TabsList className="mx-4 sm:mx-0">
              <TabsTrigger value="scan" className="gap-1.5 sm:gap-2"><Link2 className="h-4 w-4" /> Scan URL</TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 sm:gap-2"><History className="h-4 w-4" /> History <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{history.length}</Badge></TabsTrigger>
              <TabsTrigger value="about" className="gap-1.5 sm:gap-2"><HelpCircle className="h-4 w-4" /> About</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="scan" className="mt-0">
            <Card className="p-4 sm:p-6 md:p-8 shadow-[var(--shadow-elegant)] border-border/60">
              <div className="flex items-center gap-2 mb-4"><Link2 className="h-4 w-4 text-accent" /><span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">URL Input</span></div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") scan(); }} placeholder="https://example.com/login" className="h-11 flex-1 font-mono text-sm" />
                <Button onClick={scan} disabled={loading} size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 sm:min-w-[160px]">
                  {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Scanning…</> : <><Brain className="h-4 w-4 mr-2" /> Scan</>}
                </Button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground mr-1">Try a sample:</span>
                {samples.map((s) => (
                  <Button key={s.label} size="sm" variant="outline" onClick={() => setUrl(s.url)} className="text-xs h-8">
                    {s.label}
                    <span className={`ml-1.5 h-1.5 w-1.5 rounded-full ${s.tone === "phish" ? "bg-destructive" : s.tone === "safe" ? "bg-[oklch(0.55_0.15_150)]" : "bg-[oklch(0.62_0.18_75)]"}`} />
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => { setSamples(pickSamples(3)); toast.success("New samples"); }} className="text-xs h-8 gap-1.5"><Shuffle className="h-3.5 w-3.5" /> Shuffle</Button>
                {url && <Button size="sm" variant="ghost" onClick={() => { setUrl(""); setResult(null); }} className="text-xs h-8 gap-1.5 text-muted-foreground"><RotateCcw className="h-3.5 w-3.5" /> Clear</Button>}
              </div>
            </Card>

            {result && <PhishResult r={result} url={url} />}

            {!result && !loading && (
              <div className="grid md:grid-cols-3 gap-4 mt-10">
                {[
                  { icon: Fingerprint, title: "Feature Extraction", body: "20+ lexical features: length, hyphens, digits, TLD, subdomain depth, punycode, IP hosts, brand keywords." },
                  { icon: Hash, title: "ML Rule Scorer", body: "Weighted heuristic model produces a base risk score, mirroring classic URL ML classifiers." },
                  { icon: Brain, title: "AI Reasoning", body: "An LLM cross-checks features and rule output for a calibrated final verdict + impersonation target." },
                ].map((f) => (
                  <Card key={f.title} className="p-5 border-border/60 hover:border-accent/40 transition-colors">
                    <f.icon className="h-5 w-5 text-accent mb-3" />
                    <div className="font-semibold mb-1">{f.title}</div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{f.body}</p>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-0">
            {history.length === 0 ? (
              <Card className="p-12 text-center border-dashed border-border/60">
                <History className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
                <div className="font-semibold mb-1">No scans yet</div>
                <p className="text-sm text-muted-foreground">Past URL scans will appear here.</p>
              </Card>
            ) : (
              <Card className="p-5 border-border/60">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2"><History className="h-4 w-4 text-accent" /><span className="text-sm font-semibold uppercase tracking-wide">Recent scans</span></div>
                  <Button size="sm" variant="ghost" onClick={() => { setHistory([]); toast.success("Cleared"); }} className="text-xs gap-1.5 text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /> Clear all</Button>
                </div>
                <ScrollArea className="max-h-[480px]">
                  <div className="space-y-2 pr-2">
                    {history.map((h) => {
                      const m = verdictMeta(h.result.verdict);
                      return (
                        <div key={h.id} className="group flex items-start gap-3 p-3 rounded-md border border-border/50 hover:border-accent/40 hover:bg-muted/30 transition-colors">
                          <div className={`h-9 w-9 shrink-0 rounded-md grid place-items-center ${m.bg} ${m.color}`}><m.icon className="h-4 w-4" /></div>
                          <button onClick={() => { setUrl(h.url); setResult(h.result); setTab("scan"); }} className="flex-1 text-left min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mb-0.5">
                              <span className={`font-semibold ${m.color}`}>{m.label}</span>
                              <span>· risk {h.result.risk_score}%</span>
                              <span className="sm:ml-auto font-mono">{new Date(h.ts).toLocaleString()}</span>
                            </div>
                            <p className="text-sm font-mono truncate">{h.url}</p>
                          </button>
                          <Button size="sm" variant="ghost" onClick={() => setHistory((arr) => arr.filter((x) => x.id !== h.id))} className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 h-7 w-7 p-0 shrink-0"><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="about" className="mt-0">
            <div className="grid md:grid-cols-2 gap-5">
              <Card className="p-6 border-border/60">
                <div className="flex items-center gap-2 mb-3"><Brain className="h-4 w-4 text-accent" /><span className="text-sm font-semibold uppercase tracking-wide">How PhishGuard works</span></div>
                <ol className="space-y-3 text-sm text-muted-foreground">
                  <li><span className="font-semibold text-foreground">1. Parse URL.</span> Decompose into scheme, host, path, query — flag IP hosts, ports, '@' tricks.</li>
                  <li><span className="font-semibold text-foreground">2. Extract features.</span> Length, hyphens, digits, subdomains, TLD risk, punycode, brand keyword hits.</li>
                  <li><span className="font-semibold text-foreground">3. Rule-based ML score.</span> Weighted feature score (0–100).</li>
                  <li><span className="font-semibold text-foreground">4. AI calibration.</span> An LLM reasons over features + rule score and returns the final verdict.</li>
                </ol>
              </Card>
              <Card className="p-6 border-border/60">
                <div className="flex items-center gap-2 mb-3"><ShieldCheck className="h-4 w-4 text-[oklch(0.55_0.15_150)]" /><span className="text-sm font-semibold uppercase tracking-wide">Limitations</span></div>
                <ul className="space-y-2 text-sm text-muted-foreground list-disc pl-5">
                  <li>URL-only analysis — no live page content fetch (privacy + safety).</li>
                  <li>Brand-new phishing domains may evade lexical heuristics.</li>
                  <li>Use alongside browser warnings, not as a replacement.</li>
                </ul>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </section>

    </div>
  );
}

function PhishResult({ r, url }: { r: Result; url: string }) {
  const meta = verdictMeta(r.verdict);
  const Icon = meta.icon;
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ url, result: r, exported_at: new Date().toISOString() }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `phishguard-report-${Date.now()}.json`; a.click();
    toast.success("Report downloaded");
  };
  const copyReport = async () => {
    const txt = `PhishGuard Report\nURL: ${url}\nVerdict: ${meta.label} (${r.confidence}%)\nRisk: ${r.risk_score}%\nCategory: ${r.category}\nImpersonates: ${r.impersonation_target}\n\n${r.summary}\n\nRed flags:\n${r.red_flags.map((x) => `- ${x}`).join("\n") || "- none"}\n\nRecommendation: ${r.recommendation}`;
    await navigator.clipboard.writeText(txt); toast.success("Copied");
  };
  return (
    <div className="mt-8 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className={`p-5 sm:p-6 md:p-8 border-2 ring-2 ${meta.ring} ${meta.bg}`}>
        <div className="flex items-start gap-3 sm:gap-4">
          <div className={`h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-full grid place-items-center bg-background ${meta.color}`}><Icon className="h-5 w-5 sm:h-7 sm:w-7" /></div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Verdict</div>
            <div className={`text-2xl sm:text-3xl font-bold ${meta.color}`} style={{ fontFamily: "Georgia, serif" }}>{meta.label}</div>
            <p className="mt-2 text-foreground/90 leading-relaxed">{r.summary}</p>
            <div className="mt-4 grid sm:grid-cols-2 gap-3">
              <ProgressBlock label="Confidence" value={r.confidence} />
              <ProgressBlock label="Risk score" value={r.risk_score} danger />
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <Stat label="Category" value={r.category} />
              <Stat label="Impersonates" value={r.impersonation_target} />
              <Stat label="Rule score" value={`${r.rule.score}%`} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={copyReport} className="gap-1.5 h-8 text-xs"><Copy className="h-3.5 w-3.5" /> Copy</Button>
              <Button size="sm" variant="outline" onClick={exportJson} className="gap-1.5 h-8 text-xs"><Download className="h-3.5 w-3.5" /> Export JSON</Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-5">
        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-4"><AlertTriangle className="h-4 w-4 text-destructive" /><span className="text-sm font-semibold uppercase tracking-wide">Red Flags</span></div>
          {r.red_flags.length === 0 ? <p className="text-sm text-muted-foreground">None detected.</p> : <ul className="space-y-2">{r.red_flags.map((x, i) => <li key={i} className="text-sm flex gap-2"><span className="text-destructive mt-1">▸</span><span>{x}</span></li>)}</ul>}
        </Card>
        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-4"><CheckCircle2 className="h-4 w-4 text-[oklch(0.55_0.15_150)]" /><span className="text-sm font-semibold uppercase tracking-wide">Safe Signals</span></div>
          {r.safe_signals.length === 0 ? <p className="text-sm text-muted-foreground">None detected.</p> : <ul className="space-y-2">{r.safe_signals.map((x, i) => <li key={i} className="text-sm flex gap-2"><span className="text-[oklch(0.55_0.15_150)] mt-1">▸</span><span>{x}</span></li>)}</ul>}
        </Card>
      </div>

      <Card className="p-6 border-border/60">
        <div className="flex items-center gap-2 mb-4"><Fingerprint className="h-4 w-4 text-accent" /><span className="text-sm font-semibold uppercase tracking-wide">URL Features</span></div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          <Feat icon={r.features.https ? Lock : Unlock} label="Scheme" value={r.features.scheme.toUpperCase()} warn={!r.features.https} />
          <Feat icon={Server} label="Host" value={r.features.host} mono />
          <Feat label="URL length" value={r.features.urlLength} warn={r.features.urlLength > 90} />
          <Feat label="Subdomains" value={r.features.numSubdomains} warn={r.features.numSubdomains >= 3} />
          <Feat label="Hyphens" value={r.features.numHyphens} warn={r.features.numHyphens >= 3} />
          <Feat label="Digits in host" value={r.features.numDigitsHost} warn={r.features.numDigitsHost >= 4} />
          <Feat label="TLD" value={`.${r.features.tld}`} warn={r.features.suspiciousTld} />
          <Feat label="IP host" value={r.features.isIp ? "yes" : "no"} warn={r.features.isIp} />
          <Feat label="@-symbol" value={r.features.hasAtSymbol ? "yes" : "no"} warn={r.features.hasAtSymbol} />
          <Feat label="Punycode" value={r.features.punycode ? "yes" : "no"} warn={r.features.punycode} />
          <Feat label="Shortener" value={r.features.isShortener ? "yes" : "no"} warn={r.features.isShortener} />
          <Feat label="Brand hits" value={r.features.brandKeywords.length} warn={r.features.brandKeywords.length > 0} />
        </div>
        {r.rule.reasons.length > 0 && (
          <div className="mt-5 pt-5 border-t border-border/40">
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Rule scorer reasons</div>
            <ul className="space-y-1">
              {r.rule.reasons.map((x, i) => <li key={i} className="text-xs flex gap-2 text-muted-foreground"><span className="text-accent">▸</span><span>{x}</span></li>)}
            </ul>
          </div>
        )}
      </Card>

      <Card className="p-6 border-l-4 border-l-accent bg-muted/30">
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Recommendation</div>
        <p className="text-sm leading-relaxed">{r.recommendation}</p>
      </Card>

      {r.whois && <WhoisCard whois={r.whois} />}
    </div>
  );
}

function WhoisCard({ whois }: { whois: NonNullable<Result["whois"]> }) {
  const [open, setOpen] = useState(false);
  if (whois.error) {
    return (
      <Card className="p-6 border-border/60">
        <div className="flex items-center gap-2 mb-2">
          <Globe className="h-4 w-4 text-accent" />
          <span className="text-sm font-semibold uppercase tracking-wide">WHOIS Domain Record</span>
          <Badge variant="outline" className="ml-2 text-[10px]">{whois.error}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">WHOIS lookup unavailable for this domain.</p>
      </Card>
    );
  }
  type Tile = { label: string; value: string | number; warn?: boolean; mono?: boolean };
  const primary: Tile[] = [];
  if (whois.domain) primary.push({ label: "Domain", value: whois.domain, mono: true });
  if (whois.registrar) primary.push({ label: "Registrar", value: whois.registrar });
  if (whois.registrantCountry) primary.push({ label: "Country", value: whois.registrantCountry });
  if (whois.createdDate) primary.push({ label: "Created", value: new Date(whois.createdDate).toLocaleDateString() });
  if (whois.expiresDate) primary.push({ label: "Expires", value: new Date(whois.expiresDate).toLocaleDateString() });
  if (typeof whois.ageDays === "number") primary.push({ label: "Age (days)", value: whois.ageDays, warn: whois.ageDays < 90 });

  const shownKeys = new Set(["Domain Name", "Registrar", "Created", "Expires"]);
  const extraDetails = Object.entries(whois.details || {}).filter(([k]) => !shownKeys.has(k));
  const contactEntries = Object.entries(whois.contacts || {}).filter(([, v]) => v && Object.keys(v).length > 0);
  const hasMore = extraDetails.length > 0 || contactEntries.length > 0 || (whois.nameServers && whois.nameServers.length > 0);

  const contactLabel = (k: string) => ({ registrant: "Registrant", administrativeContact: "Administrative Contact", technicalContact: "Technical Contact", billingContact: "Billing Contact" } as Record<string, string>)[k] || k;

  return (
    <Card className="p-6 border-border/60">
      <div className="flex items-center gap-2 mb-4"><Globe className="h-4 w-4 text-accent" /><span className="text-sm font-semibold uppercase tracking-wide">WHOIS Domain Record</span></div>
      {primary.length === 0 ? (
        <p className="text-sm text-muted-foreground">No public WHOIS data available for this domain.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {primary.map((t) => <Feat key={t.label} label={t.label} value={t.value} warn={t.warn} mono={t.mono} />)}
        </div>
      )}
      {hasMore && (
        <Collapsible open={open} onOpenChange={setOpen} className="mt-4">
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs">
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
              {open ? "Hide details" : "Show more details"}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-4 space-y-5">
            {extraDetails.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">All WHOIS fields</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {extraDetails.map(([k, v]) => (
                    <Feat key={k} label={k} value={typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v).toLocaleString() : v} />
                  ))}
                </div>
              </div>
            )}
            {whois.nameServers && whois.nameServers.length > 0 && (
              <div className="px-3 py-2 rounded-md border border-border/60 bg-muted/30">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Name servers</div>
                <div className="text-xs font-mono break-all">{whois.nameServers.join(", ")}</div>
              </div>
            )}
            {contactEntries.map(([k, fields]) => (
              <div key={k}>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">{contactLabel(k)}</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(fields).map(([fk, fv]) => <Feat key={fk} label={fk} value={fv} />)}
                </div>
              </div>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </Card>
  );
}

function ProgressBlock({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5"><span className="text-muted-foreground">{label}</span><span className={`font-mono font-semibold ${danger && value > 60 ? "text-destructive" : ""}`}>{value}%</span></div>
      <Progress value={value} className="h-2" />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="px-3 py-2 rounded-md bg-muted/50 border border-border/50">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold capitalize">{String(value).replace(/_/g, " ")}</div>
    </div>
  );
}

function Feat({ icon: Icon, label, value, warn, mono }: { icon?: any; label: string; value: any; warn?: boolean; mono?: boolean }) {
  return (
    <div className={`px-3 py-2 rounded-md border ${warn ? "border-destructive/40 bg-destructive/5" : "border-border/60 bg-muted/30"}`}>
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-muted-foreground">{Icon && <Icon className="h-3 w-3" />} {label}</div>
      <div className={`text-sm font-semibold mt-0.5 truncate ${warn ? "text-destructive" : ""} ${mono ? "font-mono text-xs" : ""}`}>{String(value)}</div>
    </div>
  );
}

function DashStat({ icon: Icon, label, value, accent }: { icon: any; label: string; value: number | string; accent?: "destructive" | "success" }) {
  const color = accent === "destructive" ? "text-destructive" : accent === "success" ? "text-[oklch(0.55_0.15_150)]" : "text-accent";
  return (
    <div className="rounded-md border border-border/60 bg-card/40 backdrop-blur px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground"><Icon className={`h-3 w-3 ${color}`} /> {label}</div>
      <div className="text-xl font-bold mt-0.5" style={{ fontFamily: "Georgia, serif" }}>{value}</div>
    </div>
  );
}
