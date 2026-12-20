"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Check, X, Trash2, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface PendingAccount {
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  business_reg_no: string | null;
  kra_pin_number: string | null;
  nca_or_practicing_no: string | null;
}

export default function AdminKycPortal() {
  const [pending, setPending] = useState<PendingAccount[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    try {
      const res = await apiFetch<{ pending_accounts: PendingAccount[] }>("/api/admin/kyc/pending");
      setPending(res.pending_accounts);
    } catch {
      // Handle quietly
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleDecision = async (userId: string, decision: "verified" | "rejected") => {
    await apiFetch(`/api/admin/kyc/${userId}/review`, {
      method: "PATCH",
      body: JSON.stringify({
        decision,
        rejection_reason: decision === "rejected" ? "Invalid KRA PIN or CR12 document" : null,
      }),
    });
    setStatusMsg(`Account marked as ${decision.toUpperCase()}.`);
    await loadPending();
  };

  const runDpaPurge = async () => {
    const res = await apiFetch<{ purged_count: number }>("/api/admin/dpa/purge-expired-docs", {
      method: "POST",
    });
    setStatusMsg(`Kenya DPA (2019) Compliance Purge completed: ${res.purged_count} expired document(s) scrubbed.`);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Super-Admin KYC Gatekeeper</h2>
            <p className="text-xs text-slate-400">Verify KRA PIN, CR12 & NCA credentials</p>
          </div>
        </div>

        <button
          type="button"
          onClick={runDpaPurge}
          className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 text-xs font-semibold px-3 py-2 rounded-xl"
        >
          <Trash2 className="w-3.5 h-3.5" /> DPA Purge
        </button>
      </div>

      {statusMsg && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {pending.length === 0 ? (
        <div className="bg-slate-900/60 border border-dashed border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
          No pending KYC applications in queue. Register a new Engineer or Supplier in the Account tab to test verification.
        </div>
      ) : (
        <div className="space-y-2.5">
          {pending.map((acc) => (
            <div key={acc.user_id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                    {acc.role} • Pending KYC
                  </span>
                  <h3 className="text-sm font-bold text-white mt-1">{acc.full_name}</h3>
                  <p className="text-xs text-slate-400">
                    {acc.email} • {acc.phone}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs">
                <div>
                  <span className="block text-[10px] text-slate-500">KRA PIN</span>
                  <strong className="text-slate-200">{acc.kra_pin_number || "—"}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">CR12 / Reg</span>
                  <strong className="text-slate-200">{acc.business_reg_no || "—"}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">NCA / Practicing</span>
                  <strong className="text-slate-200">{acc.nca_or_practicing_no || "N/A"}</strong>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDecision(acc.user_id, "verified")}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs py-2.5 rounded-lg"
                >
                  <Check className="w-4 h-4" /> Approve & Verify
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(acc.user_id, "rejected")}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-rose-950 hover:bg-rose-900 border border-rose-500/40 text-rose-200 font-semibold text-xs py-2.5 rounded-lg"
                >
                  <X className="w-4 h-4" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
