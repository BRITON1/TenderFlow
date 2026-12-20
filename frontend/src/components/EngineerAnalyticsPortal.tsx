"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Trophy, XCircle, Sparkles, FileText, RefreshCw } from "lucide-react";
import { apiFetch, getPdfDownloadUrl } from "@/lib/api";

const DEFAULT_ENGINEER_ID = "44444444-4444-4444-4444-444444444444";

interface AnalyticsData {
  total_quotes: number;
  won_count: number;
  lost_count: number;
  pending_count: number;
  win_rate_pct: number;
  total_quoted_value: number;
  total_won_value: number;
  avg_winning_margin_pct: number | null;
  ai_coaching_insight: string;
}

interface TenderRow {
  quotation_id: string;
  quote_ref: string;
  client_name: string;
  project_title: string;
  site_county: string;
  margin_pct: number;
  client_grand_total: number;
  client_pdf_key: string | null;
  internal_pdf_key: string | null;
  outcome_status: string;
}

export default function EngineerAnalyticsPortal({ engineerId }: { engineerId?: string }) {
  const activeEngId = engineerId || DEFAULT_ENGINEER_ID;
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [tenders, setTenders] = useState<TenderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, tRes] = await Promise.all([
        apiFetch<AnalyticsData>(`/api/engineers/${activeEngId}/analytics`),
        apiFetch<{ tenders: TenderRow[] }>(`/api/engineers/${activeEngId}/tenders`),
      ]);
      setAnalytics(aRes);
      setTenders(tRes.tenders);
    } catch {
      // Handle quietly
    } finally {
      setLoading(false);
    }
  }, [activeEngId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markOutcome = async (quotationId: string, status: "won" | "lost") => {
    await apiFetch(`/api/engineers/tenders/${quotationId}/outcome`, {
      method: "PATCH",
      body: JSON.stringify({
        status,
        loss_reason: status === "lost" ? "price_too_high" : null,
      }),
    });
    await loadData();
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white">Bid Portfolio & Win/Loss AI</h2>
          <p className="text-xs text-slate-400">Track tender awards & optimize margin bands</p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-emerald-400"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {analytics && (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
              <span className="text-[11px] text-slate-400">Win Rate</span>
              <p className="text-xl font-extrabold text-emerald-400">{analytics.win_rate_pct}%</p>
              <span className="text-[10px] text-slate-500">
                {analytics.won_count}W / {analytics.lost_count}L
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
              <span className="text-[11px] text-slate-400">Won Revenue</span>
              <p className="text-base font-extrabold text-white mt-0.5">
                KES {(analytics.total_won_value / 1000000).toFixed(2)}M
              </p>
              <span className="text-[10px] text-slate-500">{analytics.total_quotes} total quotes</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
              <span className="text-[11px] text-slate-400">Sweet-Spot Margin</span>
              <p className="text-xl font-extrabold text-amber-400">
                {analytics.avg_winning_margin_pct ? `${analytics.avg_winning_margin_pct}%` : "—"}
              </p>
              <span className="text-[10px] text-slate-500">Avg on won bids</span>
            </div>
          </div>

          <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3.5 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-100 leading-relaxed">{analytics.ai_coaching_insight}</p>
          </div>
        </>
      )}

      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Generated Tenders ({tenders.length})
        </h3>
        {tenders.map((t) => (
          <div key={t.quotation_id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-emerald-400">{t.quote_ref}</span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                      t.outcome_status === "won"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : t.outcome_status === "lost"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {t.outcome_status}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white mt-0.5">{t.project_title}</h4>
                <p className="text-xs text-slate-400">
                  {t.client_name} • {t.site_county} • Margin {t.margin_pct}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-white">
                  KES {t.client_grand_total.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
              <div className="flex items-center gap-2">
                {t.client_pdf_key && (
                  <a
                    href={getPdfDownloadUrl(`/api/quotations/download/${t.client_pdf_key}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg"
                  >
                    <FileText className="w-3 h-3 text-emerald-400" /> Client PDF
                  </a>
                )}
                {t.internal_pdf_key && (
                  <a
                    href={getPdfDownloadUrl(`/api/quotations/download/${t.internal_pdf_key}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg"
                  >
                    <FileText className="w-3 h-3 text-amber-400" /> Internal PDF
                  </a>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => markOutcome(t.quotation_id, "won")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2.5 py-1.5 rounded-lg"
                >
                  <Trophy className="w-3 h-3" /> Won
                </button>
                <button
                  type="button"
                  onClick={() => markOutcome(t.quotation_id, "lost")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 px-2.5 py-1.5 rounded-lg"
                >
                  <XCircle className="w-3 h-3" /> Lost
                </button>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
