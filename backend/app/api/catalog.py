import json
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, redis_client

router = APIRouter(prefix="/api/catalog", tags=["Catalog & AI Suggestions"])


@router.get("/autocomplete")
async def autocomplete_items(
    q: str = Query(
        ...,
        min_length=1,
        description="As-you-type search query (e.g., 'cem' or 'mouse')",
    ),
    category_id: Optional[int] = Query(None, description="Optional category filter"),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"tf:ac:{category_id or 'all'}:{q.strip().lower()}"

    # 1. Fast path: check Memurai / Redis cache (<5ms)
    try:
        cached = await redis_client.get(cache_key)
        if cached:
            return {"source": "redis_cache", "results": json.loads(cached)}
    except Exception:
        pass  # Fall back cleanly to PostgreSQL if Memurai service is paused

    # 2. PostgreSQL pg_trgm search + Top Ranked Verified Supplier autofill
    sql = text("""
        SELECT
            ci.id::text AS item_id,
            ci.canonical_name,
            ci.standard_unit,
            ci.market_median_price,
            best_sup.supplier_id::text,
            best_sup.business_name AS default_supplier_name,
            best_sup.trust_score AS supplier_trust_score,
            COALESCE(best_sup.unit_price, ci.market_median_price) AS autofill_unit_price
        FROM catalog_items ci
        LEFT JOIN LATERAL (
            SELECT
                s.id AS supplier_id,
                s.business_name,
                s.trust_score,
                sl.unit_price
            FROM supplier_listings sl
            JOIN suppliers s ON s.id = sl.supplier_id
            WHERE sl.catalog_item_id = ci.id
              AND sl.in_stock = TRUE
              AND s.is_active = TRUE
            ORDER BY s.trust_score DESC, sl.unit_price ASC
            LIMIT 1
        ) best_sup ON TRUE
             WHERE (
            ci.canonical_name ILIKE :pattern
            OR ci.search_aliases ILIKE :pattern
            OR similarity(ci.canonical_name, :raw_q) > 0.2
        )
        AND (CAST(:cat_id AS INTEGER) IS NULL OR ci.category_id = CAST(:cat_id AS INTEGER))
        ORDER BY similarity(ci.canonical_name, :raw_q) DESC, ci.canonical_name ASC
        LIMIT 10;
    """)

    result = await db.execute(
        sql,
        {
            "pattern": f"%{q.strip()}%",
            "raw_q": q.strip(),
            "cat_id": category_id,
        },
    )
    rows = [dict(row._mapping) for row in result]

    # Convert Decimal fields to float for JSON serialization
    for r in rows:
        r["market_median_price"] = float(r["market_median_price"])
        r["autofill_unit_price"] = float(r["autofill_unit_price"])
        if r["supplier_trust_score"] is not None:
            r["supplier_trust_score"] = float(r["supplier_trust_score"])

    # Store in Redis for 5 minutes
    try:
        await redis_client.setex(cache_key, 300, json.dumps(rows))
    except Exception:
        pass

    return {"source": "postgres_trgm", "results": rows}


@router.get("/{item_id}/suggestions")
async def get_co_occurring_items(
    item_id: UUID,
    quantity: float = Query(
        1.0,
        gt=0,
        description="Quantity entered by engineer (e.g., 2000)",
    ),
    db: AsyncSession = Depends(get_db),
):
    sql = text("""
        SELECT
            ia.suggested_item_id::text AS item_id,
            ci.canonical_name,
            ci.standard_unit,
            ROUND((ia.quantity_multiplier * :qty)::numeric, 2) AS suggested_quantity,
            ia.confidence_score,
            COALESCE(best_sup.unit_price, ci.market_median_price) AS autofill_unit_price,
            best_sup.business_name AS default_supplier_name
        FROM item_associations ia
        JOIN catalog_items ci ON ci.id = ia.suggested_item_id
        LEFT JOIN LATERAL (
            SELECT s.business_name, sl.unit_price
            FROM supplier_listings sl
            JOIN suppliers s ON s.id = sl.supplier_id
            WHERE sl.catalog_item_id = ci.id AND sl.in_stock = TRUE AND s.is_active = TRUE
            ORDER BY s.trust_score DESC, sl.unit_price ASC
            LIMIT 1
        ) best_sup ON TRUE
        WHERE ia.trigger_item_id = :trigger_id
        ORDER BY ia.confidence_score DESC;
    """)

    result = await db.execute(sql, {"trigger_id": str(item_id), "qty": quantity})
    suggestions = []
    for row in result:
        d = dict(row._mapping)
        d["suggested_quantity"] = float(d["suggested_quantity"])
        d["confidence_score"] = float(d["confidence_score"])
        d["autofill_unit_price"] = float(d["autofill_unit_price"])
        suggestions.append(d)

    return {
        "trigger_item_id": str(item_id),
        "base_quantity": quantity,
        "suggestions": suggestions,
    }
