"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Store, CheckCircle2, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";

const DEFAULT_SUPPLIER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

interface ListingRow {
  listing_id: string;
  catalog_item_id: string;
  canonical_name: string;
  standard_unit: string;
  unit_price: number;
  min_order_qty: number;
  in_stock: boolean;
}

export default function SupplierPortal({ supplierId }: { supplierId?: string | null }) {
  const activeSupplierId = supplierId || DEFAULT_SUPPLIER_ID;
  const [listings, setListings] = useState<ListingRow[]>([]);
  const [draftPrices, setDraftPrices] = useState<Record<string, number>>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const loadListings = useCallback(async () => {
    try {
      const res = await apiFetch<{ listings: ListingRow[] }>(`/api/suppliers/${activeSupplierId}/listings`);
      setListings(res.listings);
      const map: Record<string, number> = {};
      res.listings.forEach((l) => {
        map[l.catalog_item_id] = l.unit_price;
      });
      setDraftPrices(map);
    } catch {
      // Handle quietly
    }
  }, [activeSupplierId]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const publishPrice = async (item: ListingRow) => {
    const newPrice = draftPrices[item.catalog_item_id] ?? item.unit_price;
    await apiFetch("/api/suppliers/listings/price", {
      method: "PUT",
      body: JSON.stringify({
        supplier_id: activeSupplierId,
        catalog_item_id: item.catalog_item_id,
        unit_price: newPrice,
        min_order_qty: item.min_order_qty,
        in_stock: item.in_stock,
      }),
    });
    setSavedBanner(`Published KES ${newPrice.toLocaleString()} for ${item.canonical_name} & flushed Redis cache.`);
    await loadListings();
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="h-9 w-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
          <Store className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-white">Verified Supplier Price Feed</h2>
          <p className="text-xs text-slate-400">Live updates immediately propagate to engineer autocomplete</p>
        </div>
      </div>

      {savedBanner && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {listings.map((item) => (
          <div key={item.listing_id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">{item.canonical_name}</h3>
                <p className="text-xs text-slate-400">
                  Unit: {item.standard_unit} • MOQ: {item.min_order_qty}
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                IN STOCK
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="block text-[10px] uppercase text-slate-400 mb-1">
                  Published Unit Rate (KES)
                </label>
                <input
                  type="number"
                  value={draftPrices[item.catalog_item_id] ?? item.unit_price}
                  onChange={(e) =>
                    setDraftPrices((prev) => ({
                      ...prev,
                      [item.catalog_item_id]: Number(e.target.value),
                    }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm font-bold text-white outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => publishPrice(item)}
                className="mt-4 inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-lg"
              >
                <Save className="w-3.5 h-3.5" /> Publish
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
