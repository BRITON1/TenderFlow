from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db, redis_client
from app.schemas.ecosystem import SupplierPriceUpdateIn

router = APIRouter(prefix="/api/suppliers", tags=["Verified Supplier Portal"])


@router.get("/{supplier_id}/listings")
async def get_supplier_listings(supplier_id: UUID, db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        text("""
            SELECT
                sl.id::text AS listing_id,
                ci.id::text AS catalog_item_id,
                ci.canonical_name,
                ci.standard_unit,
                sl.unit_price,
                sl.min_order_qty,
                sl.in_stock,
                sl.price_updated_at
            FROM supplier_listings sl
            JOIN catalog_items ci ON ci.id = sl.catalog_item_id
            WHERE sl.supplier_id = :sid
            ORDER BY ci.canonical_name ASC;
        """),
        {"sid": str(supplier_id)},
    )
    rows = []
    for r in res:
        d = dict(r._mapping)
        d["unit_price"] = float(d["unit_price"])
        rows.append(d)
    return {"supplier_id": str(supplier_id), "listings": rows}


@router.put("/listings/price")
async def upsert_supplier_price(payload: SupplierPriceUpdateIn, db: AsyncSession = Depends(get_db)):
    # Confirm supplier exists & is verified
    sup_res = await db.execute(
        text("""
            SELECT s.id, u.verification_status::text
            FROM suppliers s JOIN users u ON u.id = s.user_id
            WHERE s.id = :sid
        """),
        {"sid": str(payload.supplier_id)},
    )
    sup = sup_res.first()
    if not sup:
        raise HTTPException(status_code=404, detail="Supplier profile not found")
    if sup[1] != "verified":
        raise HTTPException(status_code=403, detail="Supplier must be verified by Admin before publishing prices")

    await db.execute(
        text("""
            INSERT INTO supplier_listings (supplier_id, catalog_item_id, unit_price, min_order_qty, in_stock, price_updated_at)
            VALUES (:sid, :cid, :price, :moq, :stock, NOW())
            ON CONFLICT (supplier_id, catalog_item_id)
            DO UPDATE SET
                unit_price = EXCLUDED.unit_price,
                min_order_qty = EXCLUDED.min_order_qty,
                in_stock = EXCLUDED.in_stock,
                price_updated_at = NOW();
        """),
        {
            "sid": str(payload.supplier_id),
            "cid": str(payload.catalog_item_id),
            "price": payload.unit_price,
            "moq": payload.min_order_qty,
            "stock": payload.in_stock,
        },
    )
    await db.commit()

    # Invalidate cached autocomplete keys in Memurai/Redis so engineers see new prices immediately
    try:
        async for key in redis_client.scan_iter("tf:ac:*"):
            await redis_client.delete(key)
    except Exception:
        pass

    return {
        "status": "price_published",
        "supplier_id": str(payload.supplier_id),
        "catalog_item_id": str(payload.catalog_item_id),
        "new_unit_price": payload.unit_price,
    }
