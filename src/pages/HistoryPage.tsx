import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { getUserScans, deleteScan } from "@/lib/firestore";
import { toast } from "sonner";
import { ScanSearch, Globe, KeyRound, Trash2, Loader2, History as HistoryIcon } from "lucide-react";

export default function HistoryPage() {
  const { user } = useAuth();
  const [scans, setScans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getUserScans(user.uid)
      .then((data) => setScans(data))
      .catch(() => {
        toast.error("Could not load scan history from Firestore.");
      })
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = filter === "all" ? scans : scans.filter((s) => s.type === filter);

  const handleDelete = async (id: string) => {
    try {
      await deleteScan(id);
      setScans((prev) => prev.filter((s) => s.id !== id));
      toast.success("Scan deleted");
    } catch {
      toast.error("Failed to delete");
    }
  };

  const typeIcon = (type: string) => {
    if (type === "news") return <ScanSearch className="h-4 w-4 text-chart-2" />;
    if (type === "phishing") return <Globe className="h-4 w-4 text-chart-1" />;
    return <KeyRound className="h-4 w-4 text-chart-4" />;
  };

  const formatDate = (ts: any) => {
    if (!ts) return "—";
    const date = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Scan History</h1>
        <p className="text-muted-foreground mt-1">Review all your past security analyses</p>
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          <TabsTrigger value="all">All ({scans.length})</TabsTrigger>
          <TabsTrigger value="news">News ({scans.filter((s) => s.type === "news").length})</TabsTrigger>
          <TabsTrigger value="phishing">Phishing ({scans.filter((s) => s.type === "phishing").length})</TabsTrigger>
          <TabsTrigger value="password">Password ({scans.filter((s) => s.type === "password").length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <HistoryIcon className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No scan history found. Start using the tools!</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((scan) => (
            <Card key={scan.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5">{typeIcon(scan.type)}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="capitalize text-xs">{scan.type}</Badge>
                    {scan.result?.verdict && <Badge variant="secondary" className="capitalize text-xs">{scan.result.verdict}</Badge>}
                    {scan.result?.confidence && <span className="text-xs text-muted-foreground">{scan.result.confidence}% confidence</span>}
                    {scan.result?.risk_score != null && <span className="text-xs text-muted-foreground">Risk: {scan.result.risk_score}/100</span>}
                  </div>
                  <p className="text-sm mt-1 text-foreground/80 line-clamp-2">{scan.input || "No input recorded"}</p>
                  <p className="text-xs text-muted-foreground mt-1">{formatDate(scan.createdAt)}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(scan.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
