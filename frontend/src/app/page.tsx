"use client";

import React, { useEffect, useState } from "react";
import { Calculator, BarChart3, Store, ShieldCheck, KeyRound } from "lucide-react";
import EngineerQuoteTerminal from "@/components/EngineerQuoteTerminal";
import EngineerAnalyticsPortal from "@/components/EngineerAnalyticsPortal";
import SupplierPortal from "@/components/SupplierPortal";
import AdminKycPortal from "@/components/AdminKycPortal";
import AuthPanel, { AuthSessionUser } from "@/components/AuthPanel";

type ActiveTab = "terminal" | "analytics" | "supplier" | "admin" | "auth";

export default function TenderFlowApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("terminal");
  const [user, setUser] = useState<AuthSessionUser | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("tf_user");
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {
        // Ignore invalid storage
      }
    }
  }, []);

  const handleAuthChange = (newUser: AuthSessionUser | null) => {
    setUser(newUser);
    if (newUser?.role === "supplier") setActiveTab("supplier");
    else if (newUser?.role === "admin") setActiveTab("admin");
    else if (newUser?.role === "engineer") setActiveTab("terminal");
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: "terminal", label: "Site Bid", icon: <Calculator className="w-3.5 h-3.5" /> },
    { id: "analytics", label: "Win/Loss", icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: "supplier", label: "Supplier", icon: <Store className="w-3.5 h-3.5" /> },
    { id: "admin", label: "Admin KYC", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: "auth", label: user ? user.role.toUpperCase() : "Login", icon: <KeyRound className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Global Multi-Role Navigation Strip */}
      <nav className="bg-slate-900 border-b border-slate-800 px-3 py-2">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                activeTab === item.id
                  ? "bg-emerald-500 text-slate-950 shadow"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Active Portal Viewport */}
      {activeTab === "terminal" && <EngineerQuoteTerminal />}
      {activeTab === "analytics" && (
        <EngineerAnalyticsPortal engineerId={user?.role === "engineer" ? user.user_id : undefined} />
      )}
      {activeTab === "supplier" && <SupplierPortal supplierId={user?.supplier_id} />}
      {activeTab === "admin" && <AdminKycPortal />}
      {activeTab === "auth" && <AuthPanel user={user} onAuthChange={handleAuthChange} />}
    </div>
  );
}
