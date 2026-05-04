import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getUserScans } from "@/lib/firestore";
import {
  ShieldCheck, AlertTriangle, Activity, TrendingUp,
  ScanSearch, Globe, KeyRound, BarChart3,
} from "lucide-react";
import {
  ChartContainer, ChartTooltip, ChartTooltipContent,
} from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

export default function Dashboard() {
  const { user } = useAuth();
  const [scans, setScans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getUserScans(user.uid)
      .then((data) => setScans(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const stats = useMemo(() => {
    const news = scans.filter((s) => s.type === "news");
    const phishing = scans.filter((s) => s.type === "phishing");
    const passwords = scans.filter((s) => s.type === "password");
    const fakeCount = news.filter((s) => s.result?.verdict === "likely_fake").length;
    const phishingDetected = phishing.filter((s) => s.result?.verdict === "phishing" || s.result?.verdict === "suspicious").length;
    return { total: scans.length, news: news.length, phishing: phishing.length, passwords: passwords.length, fakeCount, phishingDetected };
  }, [scans]);

  const pieData = [
    { name: "News", value: stats.news, color: "oklch(0.55 0.15 150)" },
    { name: "Phishing", value: stats.phishing, color: "oklch(0.62 0.22 27)" },
    { name: "Password", value: stats.passwords, color: "oklch(0.55 0.24 270)" },
  ].filter((d) => d.value > 0);

  const barData = [
    { name: "Safe", count: stats.total - stats.fakeCount - stats.phishingDetected },
    { name: "Threats", count: stats.fakeCount + stats.phishingDetected },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Threat Dashboard</h1>
        <p className="text-muted-foreground mt-1">Overview of your security analyses</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={BarChart3} label="Total Scans" value={stats.total} />
        <StatCard icon={ScanSearch} label="News Analyzed" value={stats.news} color="text-chart-2" />
        <StatCard icon={Globe} label="URLs Checked" value={stats.phishing} color="text-chart-1" />
        <StatCard icon={AlertTriangle} label="Threats Found" value={stats.fakeCount + stats.phishingDetected} color="text-destructive" />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="font-semibold mb-4">Scan Distribution</h3>
          {pieData.length > 0 ? (
            <ChartContainer config={{ news: { label: "News", color: "oklch(0.55 0.15 150)" }, phishing: { label: "Phishing", color: "oklch(0.62 0.22 27)" }, password: { label: "Password", color: "oklch(0.55 0.24 270)" } }} className="h-[250px]">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {pieData.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                </Pie>
                <ChartTooltip content={<ChartTooltipContent />} />
              </PieChart>
            </ChartContainer>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-muted-foreground text-sm">No scan data yet. Start analyzing!</div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold mb-4">Threat vs Safe</h3>
          <ChartContainer config={{ safe: { label: "Safe", color: "oklch(0.55 0.15 150)" }, threats: { label: "Threats", color: "oklch(0.62 0.22 27)" } }} className="h-[250px]">
            <BarChart data={barData}>
              <XAxis dataKey="name" />
              <YAxis />
              <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              <ChartTooltip content={<ChartTooltipContent />} />
            </BarChart>
          </ChartContainer>
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="font-semibold mb-4">Recent Activity</h3>
        {scans.length === 0 ? (
          <p className="text-muted-foreground text-sm">No scans yet. Use the tools in the sidebar to start analyzing threats.</p>
        ) : (
          <div className="space-y-3">
            {scans.slice(0, 5).map((scan) => (
              <div key={scan.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                {scan.type === "news" ? <ScanSearch className="h-4 w-4 text-chart-2" /> : scan.type === "phishing" ? <Globe className="h-4 w-4 text-chart-1" /> : <KeyRound className="h-4 w-4 text-chart-4" />}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{scan.input?.slice(0, 80) || "Scan"}</div>
                  <div className="text-xs text-muted-foreground capitalize">{scan.type} analysis</div>
                </div>
                <Badge variant="outline" className="text-xs capitalize">{scan.result?.verdict || scan.result?.strength || "done"}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: number | string; color?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <Icon className={`h-5 w-5 ${color || "text-primary"}`} />
        <div>
          <div className="text-2xl font-bold">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </div>
    </Card>
  );
}
