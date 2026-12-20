"use client";

import React, { useState } from "react";
import { Lock, UserPlus, CheckCircle2, ShieldAlert, LogOut } from "lucide-react";
import { apiFetch, clearAuthSession, setAuthSession } from "@/lib/api";

export interface AuthSessionUser {
  access_token: string;
  user_id: string;
  full_name: string;
  role: string;
  verification_status: string;
  supplier_id?: string | null;
}

interface Props {
  user: AuthSessionUser | null;
  onAuthChange: (user: AuthSessionUser | null) => void;
}

export default function AuthPanel({ user, onAuthChange }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("admin@tenderflow.co.ke");
  const [password, setPassword] = useState("TenderFlow@2026");

  // Registration fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"engineer" | "supplier">("engineer");
  const [businessRegNo, setBusinessRegNo] = useState("");
  const [kraPin, setKraPin] = useState("");
  const [ncaNo, setNcaNo] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [county, setCounty] = useState("Nairobi");
  const [dpaAccepted, setDpaAccepted] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const form = new URLSearchParams();
      form.append("username", email);
      form.append("password", password);

      const data = await apiFetch<AuthSessionUser>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      });
      setAuthSession(data);
      onAuthChange(data);
      setSuccessMsg(`Signed in as ${data.full_name} (${data.role.toUpperCase()})`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          password,
          role,
          dpa_consent_accepted: dpaAccepted,
          business_reg_no: businessRegNo,
          kra_pin_number: kraPin,
          nca_or_practicing_no: ncaNo || null,
          business_name: role === "supplier" ? businessName : null,
          county,
        }),
      });
      setSuccessMsg(res.message);
      setMode("login");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    onAuthChange(null);
    setSuccessMsg(null);
  };

  const quickFillAccount = (presetEmail: string) => {
    setMode("login");
    setEmail(presetEmail);
    setPassword("TenderFlow@2026");
    setError(null);
  };

  return (
    <div className="max-w-xl mx-auto px-4 pt-5 pb-28 space-y-4">
      {user && (
        <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
              Active JWT Session
            </p>
            <h2 className="text-base font-bold text-white">{user.full_name}</h2>
            <p className="text-xs text-slate-300">
              Role: <strong className="uppercase text-emerald-300">{user.role}</strong> • Status:{" "}
              <span className="uppercase">{user.verification_status}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-rose-950 border border-slate-700 text-rose-300 text-xs font-semibold px-3 py-2 rounded-xl"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      )}

      {/* One-Tap Seeded Demo Switcher */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Quick-Fill Seeded Demo Accounts (Password: TenderFlow@2026)
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => quickFillAccount("kamau@civilworks.co.ke")}
            className="bg-slate-950 hover:border-emerald-500 border border-slate-800 rounded-lg py-2 px-2 text-xs text-slate-200 font-medium"
          >
            Engineer
          </button>
          <button
            type="button"
            onClick={() => quickFillAccount("sales@iabuilders.co.ke")}
            className="bg-slate-950 hover:border-emerald-500 border border-slate-800 rounded-lg py-2 px-2 text-xs text-slate-200 font-medium"
          >
            Supplier
          </button>
          <button
            type="button"
            onClick={() => quickFillAccount("admin@tenderflow.co.ke")}
            className="bg-slate-950 hover:border-emerald-500 border border-slate-800 rounded-lg py-2 px-2 text-xs text-slate-200 font-medium"
          >
            Super-Admin
          </button>
        </div>
      </section>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setMode("login")}
          className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
            mode === "login" ? "bg-emerald-500 text-slate-950" : "text-slate-400"
          }`}
        >
          <Lock className="w-3.5 h-3.5" /> Sign In
        </button>
        <button
          type="button"
          onClick={() => setMode("register")}
          className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
            mode === "register" ? "bg-emerald-500 text-slate-950" : "text-slate-400"
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" /> KYC Onboarding
        </button>
      </div>

      {error && (
        <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-rose-200">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {mode === "login" ? (
        <form onSubmit={handleLogin} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm py-3 rounded-xl transition"
          >
            {loading ? "Authenticating..." : "Authenticate & Issue JWT"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRole("engineer")}
              className={`py-2 rounded-lg text-xs font-semibold border ${
                role === "engineer"
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                  : "border-slate-800 bg-slate-950 text-slate-400"
              }`}
            >
              Engineer / Contractor
            </button>
            <button
              type="button"
              onClick={() => setRole("supplier")}
              className={`py-2 rounded-lg text-xs font-semibold border ${
                role === "supplier"
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                  : "border-slate-800 bg-slate-950 text-slate-400"
              }`}
            >
              Verified Supplier
            </button>
          </div>

          <input
            type="text"
            required
            placeholder="Full Legal Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              required
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="Phone (+2547...)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>
          <input
            type="password"
            required
            placeholder="Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
          />

          {role === "supplier" && (
            <input
              type="text"
              required
              placeholder="Registered Hardware / Company Name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="CR12 / Business Reg No"
              value={businessRegNo}
              onChange={(e) => setBusinessRegNo(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="KRA PIN (e.g. P051...)"
              value={kraPin}
              onChange={(e) => setKraPin(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="NCA / EBK Reg (Optional)"
              value={ncaNo}
              onChange={(e) => setNcaNo(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              placeholder="County (e.g. Nairobi)"
              value={county}
              onChange={(e) => setCounty(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-300 pt-1">
            <input
              type="checkbox"
              checked={dpaAccepted}
              onChange={(e) => setDpaAccepted(e.target.checked)}
              className="mt-0.5 accent-emerald-500"
            />
            <span>
              I consent to KYC verification under the <strong>Kenya Data Protection Act (2019)</strong>. Raw documents are purged 30 days post-verification.
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm py-3 rounded-xl transition"
          >
            {loading ? "Submitting KYC..." : "Submit KYC Application"}
          </button>
        </form>
      )}
    </div>
  );
}
