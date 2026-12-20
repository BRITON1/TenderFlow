"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  Sparkles,
  Plus,
  Trash2,
  FileText,
  ShieldAlert,
  CheckCircle2,
  SlidersHorizontal,
  Building2,
  Calculator,
} from "lucide-react";
import { apiFetch, getPdfDownloadUrl } from "@/lib/api";

interface AutocompleteItem {
  item_id: string;
  canonical_name: string;
  standard_unit: string;
  market_median_price: number;
  supplier_id: string | null;
  default_supplier_name: string | null;
  supplier_trust_score: number | null;
  autofill_unit_price: number;
}

interface AiSuggestion {
  item_id: string;
  canonical_name: string;
  standard_unit: string;
  suggested_quantity: number;
  confidence_score: number;
  autofill_unit_price: number;
  default_supplier_name: string | null;
}

interface QuoteLineItem {
  uid: string;
  catalog_item_id: string | null;
  selected_supplier_id: string | null;
  name: string;
  supplier_name: string | null;
  unit: string;
  quantity: number;
  system_suggested_price: number | null;
  engineer_unit_cost: number;
}

interface QuoteCreatedResponse {
  quotation_id: string;
  quote_ref: string;
  base_cost_total: number;
  client_grand_total: number;
  projected_net_profit: number;
  client_pdf_download_url: string;
  internal_pdf_download_url: string;
}

export default function EngineerQuoteTerminal() {
  // Project Header State
  const [categoryId, setCategoryId] = useState<number>(1);
  const [clientName, setClientName] = useState("Apex Towers Developers Ltd");
  const [clientKraPin, setClientKraPin] = useState("P051234567X");
  const [projectTitle, setProjectTitle] = useState("Foundation & Ground Slab Works");
  const [siteCounty, setSiteCounty] = useState("Nairobi");

  // Commercial Buffers
  const [wastagePct, setWastagePct] = useState<number>(5);
  const [transportCost, setTransportCost] = useState<number>(15000);
  const [marginPct, setMarginPct] = useState<number>(15);
  const [taxPct, setTaxPct] = useState<number>(16);
  const [showBuffers, setShowBuffers] = useState<boolean>(false);

  // Live Autocomplete & AI Suggestions
  const [query, setQuery] = useState("");
  const [searchSource, setSearchSource] = useState<string>("");
  const [results, setResults] = useState<AutocompleteItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestion[]>([]);
  const [triggerItemName, setTriggerItemName] = useState<string>("");

  // Active BOQ Basket & Submission State
  const [items, setItems] = useState<QuoteLineItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedQuote, setGeneratedQuote] = useState<QuoteCreatedResponse | null>(null);

  // Adjust default wastage when switching Civil Construction vs IT Hardware
  const handleCategoryChange = (cat: number) => {
    setCategoryId(cat);
    setWastagePct(cat === 1 ? 5 : 0);
    setMarginPct(cat === 1 ? 15 : 18);
    setResults([]);
    setAiSuggestions([]);
  };

  // Debounced Sub-20ms Autocomplete Lookup
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearchSource("");
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const data = await apiFetch<{ source: string; results: AutocompleteItem[] }>(
          `/api/catalog/autocomplete?q=${encodeURIComponent(trimmed)}&category_id=${categoryId}`
        );
        setResults(data.results);
        setSearchSource(data.source);
      } catch {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [query, categoryId]);

  // Fetch AI Co-Occurrence Ratios
  const loadAiSuggestions = async (itemId: string, itemName: string, qty: number) => {
    try {
      const data = await apiFetch<{ suggestions: AiSuggestion[] }>(
        `/api/catalog/${itemId}/suggestions?quantity=${qty}`
      );
      if (data.suggestions.length > 0) {
        setAiSuggestions(data.suggestions);
        setTriggerItemName(itemName);
      }
    } catch {
      // Ignore if no co-occurrence rule exists
    }
  };

  // Add Item from Autocomplete Dropdown
  const addCatalogItem = async (item: AutocompleteItem) => {
    const defaultQty = categoryId === 1 ? 100 : 5;
    const newLine: QuoteLineItem = {
      uid: `${item.item_id}-${Date.now()}`,
      catalog_item_id: item.item_id,
      selected_supplier_id: item.supplier_id,
      name: item.canonical_name,
      supplier_name: item.default_supplier_name,
      unit: item.standard_unit,
      quantity: defaultQty,
      system_suggested_price: item.autofill_unit_price,
      engineer_unit_cost: item.autofill_unit_price,
    };
    setItems((prev) => [...prev, newLine]);
    setQuery("");
    setResults([]);
    setGeneratedQuote(null);
    await loadAiSuggestions(item.item_id, item.canonical_name, defaultQty);
  };

  // One-Tap Accept AI Co-Occurrence Suggestion Pill
  const acceptAiSuggestion = (sug: AiSuggestion) => {
    const newLine: QuoteLineItem = {
      uid: `${sug.item_id}-${Date.now()}`,
      catalog_item_id: sug.item_id,
      selected_supplier_id: null,
      name: sug.canonical_name,
      supplier_name: sug.default_supplier_name,
      unit: sug.standard_unit,
      quantity: sug.suggested_quantity,
      system_suggested_price: sug.autofill_unit_price,
      engineer_unit_cost: sug.autofill_unit_price,
    };
    setItems((prev) => [...prev, newLine]);
    setAiSuggestions((prev) => prev.filter((s) => s.item_id !== sug.item_id));
    setGeneratedQuote(null);
  };

  // Add Custom Unlisted Line Item
  const addCustomLine = () => {
    setItems((prev) => [
      ...prev,
      {
        uid: `custom-${Date.now()}`,
        catalog_item_id: null,
        selected_supplier_id: null,
        name: "Site Labor & Installation Supervision",
        supplier_name: null,
        unit: "lot",
        quantity: 1,
        system_suggested_price: null,
        engineer_unit_cost: 25000,
      },
    ]);
    setGeneratedQuote(null);
  };

  const updateLine = (uid: string, patch: Partial<QuoteLineItem>) => {
    setItems((prev) => prev.map((line) => (line.uid === uid ? { ...line, ...patch } : line)));
    setGeneratedQuote(null);
  };

  const removeLine = (uid: string) => {
    setItems((prev) => prev.filter((line) => line.uid !== uid));
    setGeneratedQuote(null);
  };

  // Live Client-Side Financial Preview (Mirrors Backend Formula)
  const multiplier = (1 + wastagePct / 100) * (1 + marginPct / 100);
  const rawBaseCost = items.reduce((acc, i) => acc + i.engineer_unit_cost * i.quantity, 0);
  const clientSubtotal = items.reduce(
    (acc, i) => acc + Math.round(i.engineer_unit_cost * multiplier * 100) / 100 * i.quantity,
    0
  );
  const wastageReserve = rawBaseCost * (wastagePct / 100);
  const taxableTotal = clientSubtotal + transportCost;
  const vatAmount = taxableTotal * (taxPct / 100);
  const grandTotal = taxableTotal + vatAmount;
  const projectedProfit = clientSubtotal - rawBaseCost - wastageReserve;

  // Submit Quotation & Generate Dual A4 PDFs
  const handleGenerateQuotation = async () => {
    if (items.length === 0) {
      setErrorMsg("Add at least one material or hardware item before generating PDFs.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload = {
        category_id: categoryId,
        client_name: clientName,
        client_kra_pin: clientKraPin || null,
        project_title: projectTitle,
        site_county: siteCounty,
        wastage_pct: wastagePct,
        transport_cost: transportCost,
        margin_pct: marginPct,
        tax_pct: taxPct,
        items: items.map((i) => ({
          catalog_item_id: i.catalog_item_id,
          selected_supplier_id: i.selected_supplier_id,
          custom_item_name: i.catalog_item_id ? null : i.name,
          unit: i.unit,
          quantity: i.quantity,
          system_suggested_price: i.system_suggested_price,
          engineer_unit_cost: i.engineer_unit_cost,
        })),
      };

      const res = await apiFetch<QuoteCreatedResponse>("/api/quotations", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setGeneratedQuote(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate quotation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-36">
      {/* Top Sticky Mobile Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
              TF
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">TenderFlow Site Terminal</h1>
              <p className="text-[11px] text-slate-400">Instant BOQ & Dual-PDF Engine</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowBuffers(!showBuffers)}
            className="flex items-center gap-1.5 text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg text-emerald-400 font-medium"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Margin {marginPct}%</span>
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Sector Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => handleCategoryChange(1)}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition ${
              categoryId === 1
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Civil & Structural
          </button>
          <button
            type="button"
            onClick={() => handleCategoryChange(2)}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition ${
              categoryId === 2
                ? "bg-emerald-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            IT Hardware & Office
          </button>
        </div>

        {/* Collapsible Margin, Wastage & Transport Drawer */}
        {showBuffers && (
          <section className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Hidden Client Rate Buffers
              </span>
              <span className="text-[11px] text-slate-400">Baked invisibly into unit prices</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Wastage %</label>
                <input
                  type="number"
                  value={wastagePct}
                  onChange={(e) => setWastagePct(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Target Margin %</label>
                <input
                  type="number"
                  value={marginPct}
                  onChange={(e) => setMarginPct(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-emerald-400 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Transport (KES)</label>
                <input
                  type="number"
                  value={transportCost}
                  onChange={(e) => setTransportCost(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">VAT %</label>
                <input
                  type="number"
                  value={taxPct}
                  onChange={(e) => setTaxPct(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white"
                />
              </div>
            </div>
          </section>
        )}

        {/* Client & Site Scope Card */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Building2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Client & Project Scope</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="Client / Procuring Entity Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-white outline-none"
            />
            <input
              type="text"
              placeholder="Project Title (e.g., Phase 1 Slab)"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-white outline-none"
            />
            <input
              type="text"
              placeholder="Client KRA PIN (Optional)"
              value={clientKraPin}
              onChange={(e) => setClientKraPin(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-white outline-none"
            />
            <input
              type="text"
              placeholder="Site County (e.g., Nairobi)"
              value={siteCounty}
              onChange={(e) => setSiteCounty(e.target.value)}
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-white outline-none"
            />
          </div>
        </section>

        {/* Sub-20ms Live Autocomplete Search Bar */}
        <section className="relative">
          <div className="flex items-center bg-slate-900 border-2 border-slate-700 focus-within:border-emerald-500 rounded-xl px-3 py-2.5 shadow-lg">
            <Search className="w-4 h-4 text-emerald-400 mr-2.5 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                categoryId === 1
                  ? "Type material (e.g. cement, sand, ballast, d12)..."
                  : "Type IT hardware (e.g. laptop, mouse, backpack)..."
              }
              className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
            />
            {searchSource && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 shrink-0">
                {searchSource === "redis_cache" ? "<5ms CACHE" : "PG_TRGM"}
              </span>
            )}
          </div>

          {/* Live Autocomplete Dropdown */}
          {(results.length > 0 || isSearching) && (
            <div className="absolute z-20 mt-1.5 w-full bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
              {isSearching && (
                <div className="px-4 py-3 text-xs text-slate-400">Searching verified catalog...</div>
              )}
              {results.map((item) => (
                <button
                  key={item.item_id}
                  type="button"
                  onClick={() => addCatalogItem(item)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-800 border-b border-slate-800/80 last:border-none flex items-center justify-between gap-3 transition"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{item.canonical_name}</p>
                    <p className="text-xs text-slate-400">
                      {item.default_supplier_name ? (
                        <span className="text-emerald-400">
                          ★ {item.supplier_trust_score?.toFixed(2)} {item.default_supplier_name}
                        </span>
                      ) : (
                        "Market Median Benchmark"
                      )}{" "}
                      • Unit: {item.standard_unit}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-sm font-bold text-emerald-400">
                      KES {item.autofill_unit_price.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 bg-slate-800 px-2 py-0.5 rounded mt-0.5">
                      <Plus className="w-3 h-3" /> Add
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* AI Co-Occurrence Suggestion Pills */}
        {aiSuggestions.length > 0 && (
          <section className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Co-Occurrence Ratios for {triggerItemName}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {aiSuggestions.map((sug) => (
                <button
                  key={sug.item_id}
                  type="button"
                  onClick={() => acceptAiSuggestion(sug)}
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-emerald-500/20 border border-emerald-500/40 text-left px-3 py-1.5 rounded-lg text-xs transition"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-white">
                      +{sug.suggested_quantity} {sug.standard_unit}
                    </strong>{" "}
                    <span className="text-slate-300">{sug.canonical_name}</span>{" "}
                    <span className="text-emerald-400 font-mono">
                      (@ {sug.autofill_unit_price.toLocaleString()})
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Active BOQ Line Items with Manual Price Override */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active BOQ Items ({items.length})
            </h2>
            <button
              type="button"
              onClick={addCustomLine}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Custom Line Item
            </button>
          </div>

          {items.length === 0 ? (
            <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-xl p-6 text-center space-y-1">
              <Calculator className="w-6 h-6 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-400">No items in your quote yet.</p>
              <p className="text-xs text-slate-500">
                Search above (try typing &ldquo;cement&rdquo; or &ldquo;laptop&rdquo;) to autofill verified supplier rates.
              </p>
            </div>
          ) : (
            items.map((line) => {
              const isOverridden =
                line.system_suggested_price !== null &&
                Math.abs(line.engineer_unit_cost - line.system_suggested_price) > 0.01;
              const clientUnitRate = Math.round(line.engineer_unit_cost * multiplier * 100) / 100;

              return (
                <div
                  key={line.uid}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      {line.catalog_item_id ? (
                        <h3 className="text-sm font-semibold text-white">{line.name}</h3>
                      ) : (
                        <input
                          type="text"
                          value={line.name}
                          onChange={(e) => updateLine(line.uid, { name: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm text-white"
                        />
                      )}
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {line.supplier_name ? `Supplier: ${line.supplier_name}` : "Custom Line Item"}
                        {line.system_suggested_price && (
                          <span> • Benchmark: KES {line.system_suggested_price.toLocaleString()}</span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(line.uid)}
                      className="text-slate-500 hover:text-rose-400 p-1"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quantity & Manual Price Override Inputs */}
                  <div className="grid grid-cols-3 gap-2 items-end">
                    <div>
                      <label className="block text-[10px] uppercase text-slate-400 mb-1">
                        Qty ({line.unit})
                      </label>
                      <input
                        type="number"
                        min={0.1}
                        step="any"
                        value={line.quantity}
                        onChange={(e) => {
                          const newQty = Math.max(0, Number(e.target.value));
                          updateLine(line.uid, { quantity: newQty });
                          if (line.catalog_item_id && newQty > 0) {
                            loadAiSuggestions(line.catalog_item_id, line.name, newQty);
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-white outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] uppercase text-slate-400">Your Rate (KES)</label>
                        {isOverridden && (
                          <span className="text-[9px] font-bold px-1 rounded bg-amber-500/20 text-amber-300">
                            OVERRIDE
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={line.engineer_unit_cost}
                        onChange={(e) =>
                          updateLine(line.uid, { engineer_unit_cost: Math.max(0, Number(e.target.value)) })
                        }
                        className={`w-full bg-slate-950 border rounded-lg px-2.5 py-1.5 text-sm font-semibold outline-none ${
                          isOverridden
                            ? "border-amber-500/70 text-amber-300"
                            : "border-slate-700 focus:border-emerald-500 text-white"
                        }`}
                      />
                    </div>

                    <div className="bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-right">
                      <span className="block text-[10px] uppercase text-slate-500">Client Rate</span>
                      <span className="text-sm font-bold text-emerald-400">
                        {clientUnitRate.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Error Alert */}
        {errorMsg && (
          <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-rose-200">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Dual PDF Manuscript Download Card (Appears Immediately on Save) */}
        {generatedQuote && (
          <section className="bg-emerald-950/40 border-2 border-emerald-500/60 rounded-2xl p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Manuscripts Ready • {generatedQuote.quote_ref}
                  </h3>
                  <p className="text-xs text-emerald-300">
                    Net Profit Protected: +KES {generatedQuote.projected_net_profit.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={getPdfDownloadUrl(generatedQuote.client_pdf_download_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs py-3 px-4 rounded-xl transition shadow"
              >
                <FileText className="w-4 h-4" />
                <span>Download Client Quotation PDF</span>
              </a>

              <a
                href={getPdfDownloadUrl(generatedQuote.internal_pdf_download_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-xs py-3 px-4 rounded-xl transition"
              >
                <FileText className="w-4 h-4 text-amber-400" />
                <span>Download Internal Cost Sheet PDF</span>
              </a>
            </div>
          </section>
        )}
      </main>

      {/* Fixed Bottom Mobile Action Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-slate-400">
              Client Quote (Inc. {taxPct}% VAT) •{" "}
              <span className="text-emerald-400 font-semibold">
                Profit +KES {Math.round(projectedProfit).toLocaleString()}
              </span>
            </p>
            <p className="text-lg font-extrabold text-white tracking-tight">
              KES {Math.round(grandTotal).toLocaleString()}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting || items.length === 0}
            onClick={handleGenerateQuotation}
            className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-sm px-5 py-3 rounded-xl transition shadow-lg shrink-0"
          >
            {submitting ? "Generating PDFs..." : "Generate PDFs"}
          </button>
        </div>
      </footer>
    </div>
  );
}
