import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getUserScans } from "@/lib/firestore";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { FileText, Download, Loader2 } from "lucide-react";

export default function Reports() {
  const { user } = useAuth();
  const [scans, setScans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getUserScans(user.uid)
      .then((data) => setScans(data))
      .catch(() => toast.error("Could not load scans for reports."))
      .finally(() => setLoading(false));
  }, [user]);

  const generatePDF = () => {
    setGenerating(true);
    try {
      const doc = new jsPDF();
      const now = new Date().toLocaleString();

      // Header
      doc.setFontSize(22);
      doc.setTextColor(30, 30, 30);
      doc.text("AI Cybersecurity Suite", 14, 22);
      doc.setFontSize(12);
      doc.setTextColor(100, 100, 100);
      doc.text("Security Analysis Report", 14, 30);
      doc.text(`Generated: ${now}`, 14, 37);
      doc.text(`User: ${user?.email || "Unknown"}`, 14, 44);

      doc.setDrawColor(200, 200, 200);
      doc.line(14, 48, 196, 48);

      // Summary
      doc.setFontSize(16);
      doc.setTextColor(30, 30, 30);
      doc.text("Summary", 14, 58);

      const newsScans = scans.filter((s) => s.type === "news");
      const phishingScans = scans.filter((s) => s.type === "phishing");
      const passwordScans = scans.filter((s) => s.type === "password");

      autoTable(doc, {
        startY: 62,
        head: [["Category", "Total", "Threats Detected"]],
        body: [
          ["News Analysis", String(newsScans.length), String(newsScans.filter((s) => s.result?.verdict === "likely_fake").length)],
          ["Phishing Detection", String(phishingScans.length), String(phishingScans.filter((s) => s.result?.verdict === "phishing" || s.result?.verdict === "suspicious").length)],
          ["Password Checks", String(passwordScans.length), "N/A"],
          ["Total", String(scans.length), "—"],
        ],
        theme: "grid",
        headStyles: { fillColor: [40, 40, 40] },
      });

      // Detailed News Results
      if (newsScans.length > 0) {
        const lastY = (doc as any).lastAutoTable?.finalY || 100;
        doc.setFontSize(16);
        doc.text("News Analysis Details", 14, lastY + 14);

        autoTable(doc, {
          startY: lastY + 18,
          head: [["Input Preview", "Verdict", "Confidence"]],
          body: newsScans.slice(0, 20).map((s) => [
            (s.input || "").slice(0, 60) + "...",
            s.result?.verdict || "N/A",
            s.result?.confidence ? `${s.result.confidence}%` : "N/A",
          ]),
          theme: "striped",
          headStyles: { fillColor: [40, 40, 40] },
        });
      }

      // Detailed Phishing Results
      if (phishingScans.length > 0) {
        const lastY = (doc as any).lastAutoTable?.finalY || 140;
        doc.setFontSize(16);
        doc.text("Phishing Detection Details", 14, lastY + 14);

        autoTable(doc, {
          startY: lastY + 18,
          head: [["URL", "Verdict", "Risk Score"]],
          body: phishingScans.slice(0, 20).map((s) => [
            (s.input || "").slice(0, 50),
            s.result?.verdict || "N/A",
            s.result?.risk_score != null ? `${s.result.risk_score}/100` : "N/A",
          ]),
          theme: "striped",
          headStyles: { fillColor: [40, 40, 40] },
        });
      }

      // Footer
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(9);
        doc.setTextColor(150);
        doc.text(`AI Cybersecurity Suite — Page ${i} of ${pageCount}`, 14, doc.internal.pageSize.height - 10);
      }

      doc.save(`cybersecurity-report-${Date.now()}.pdf`);
      toast.success("Report downloaded!");
    } catch (err) {
      toast.error("Failed to generate report");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Security Reports</h1>
          <p className="text-muted-foreground mt-1">Generate PDF reports of your security analyses</p>
        </div>
        <Button onClick={generatePDF} disabled={generating || scans.length === 0} className="gap-2">
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Generate PDF Report
        </Button>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-5 text-center">
          <div className="text-3xl font-bold">{scans.filter((s) => s.type === "news").length}</div>
          <div className="text-sm text-muted-foreground mt-1">News Analyses</div>
        </Card>
        <Card className="p-5 text-center">
          <div className="text-3xl font-bold">{scans.filter((s) => s.type === "phishing").length}</div>
          <div className="text-sm text-muted-foreground mt-1">Phishing Checks</div>
        </Card>
        <Card className="p-5 text-center">
          <div className="text-3xl font-bold">{scans.filter((s) => s.type === "password").length}</div>
          <div className="text-sm text-muted-foreground mt-1">Password Tests</div>
        </Card>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-3 mb-4">
          <FileText className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Report Preview</h3>
        </div>
        {scans.length === 0 ? (
          <p className="text-muted-foreground text-sm">No scan data available. Use the tools to analyze threats first, then come back to generate a report.</p>
        ) : (
          <div className="space-y-2 text-sm">
            <p>Your report will include:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Summary of all {scans.length} scans</li>
              <li>News analysis verdicts and confidence scores</li>
              <li>Phishing detection results and risk scores</li>
              <li>Password strength assessments</li>
              <li>Threat distribution breakdown</li>
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
