from datetime import datetime, timedelta, timezone
from pathlib import Path
import random
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.schemas.quotation import QuotationCreateIn
from app.services.pdf_generator import OUTPUT_DIR, render_quotation_pdfs

router = APIRouter(prefix="/api/quotations", tags=["Quotations & PDF Manuscripts"])


@router.post("")
async def create_quotation(payload: QuotationCreateIn, db: AsyncSession = Depends(get_db)):
    quote_ref = f"TF-{datetime.now(timezone.utc).year}-{random.randint(1000, 9999)}"
    created_at = datetime.now(timezone.utc)
    valid_until = created_at + timedelta(days=14)

    # Fetch engineer & category metadata
    eng_res = await db.execute(
        text("""
            SELECT u.full_name, u.email, u.phone,
                   COALESCE(k.kra_pin_number, 'P051998877Z') AS kra_pin,
                   COALESCE(k.nca_or_practicing_no, 'NCA-6/2026/4412') AS nca_or_practicing_no
            FROM users u
            LEFT JOIN kyc_verifications k ON k.user_id = u.id
            WHERE u.id = :eid
        """),
        {"eid": str(payload.engineer_id)},
    )
    eng_row = eng_res.first()
    if not eng_row:
        raise HTTPException(status_code=404, detail="Engineer account not found")
    engineer = dict(eng_row._mapping)
    engineer["company_name"] = f"{engineer['full_name']} Engineering Ltd"

    cat_res = await db.execute(text("SELECT name FROM project_categories WHERE id = :cid"), {"cid": payload.category_id})
    cat_row = cat_res.first()
    category_name = cat_row[0] if cat_row else "General Procurement"

    # Calculate line items & proportional client rates (baking wastage + margin into unit prices)
    multiplier = (1 + payload.wastage_pct / 100.0) * (1 + payload.margin_pct / 100.0)
    base_cost_total = 0.0
    client_subtotal = 0.0
    override_count = 0
    total_override_savings = 0.0
    rendered_items = []

    for item in payload.items:
        display_name = item.custom_item_name
        if not display_name and item.catalog_item_id:
            ci_res = await db.execute(
                text("SELECT canonical_name FROM catalog_items WHERE id = :id"),
                {"id": str(item.catalog_item_id)},
            )
            ci_row = ci_res.first()
            display_name = ci_row[0] if ci_row else "Catalog Item"
        display_name = display_name or "Custom Line Item"

        supplier_info = None
        if item.selected_supplier_id:
            sup_res = await db.execute(
                text("""
                    SELECT s.business_name, s.county, u.phone
                    FROM suppliers s JOIN users u ON u.id = s.user_id
                    WHERE s.id = :sid
                """),
                {"sid": str(item.selected_supplier_id)},
            )
            sup_row = sup_res.first()
            if sup_row:
                supplier_info = dict(sup_row._mapping)

        is_overridden = (
            item.system_suggested_price is not None
            and abs(item.engineer_unit_cost - item.system_suggested_price) > 0.01
        )
        if is_overridden:
            override_count += 1
            if item.engineer_unit_cost < item.system_suggested_price:
                total_override_savings += (item.system_suggested_price - item.engineer_unit_cost) * item.quantity

        line_base = round(item.engineer_unit_cost * item.quantity, 2)
        client_unit = round(item.engineer_unit_cost * multiplier, 2)
        client_line = round(client_unit * item.quantity, 2)

        base_cost_total += line_base
        client_subtotal += client_line

        rendered_items.append({
            "catalog_item_id": str(item.catalog_item_id) if item.catalog_item_id else None,
            "selected_supplier_id": str(item.selected_supplier_id) if item.selected_supplier_id else None,
            "custom_item_name": item.custom_item_name,
            "display_name": display_name,
            "unit": item.unit,
            "quantity": item.quantity,
            "system_suggested_price": item.system_suggested_price,
            "engineer_unit_cost": item.engineer_unit_cost,
            "is_price_overridden": is_overridden,
            "client_billed_unit_price": client_unit,
            "client_line_total": client_line,
            "net_line_profit": round(client_line - line_base, 2),
            "supplier": supplier_info,
        })

    wastage_amount = round(base_cost_total * (payload.wastage_pct / 100.0), 2)
    taxable_amount = round(client_subtotal + payload.transport_cost, 2)
    tax_amount = round(taxable_amount * (payload.tax_pct / 100.0), 2)
    client_grand_total = round(taxable_amount + tax_amount, 2)
    projected_net_profit = round(client_subtotal - base_cost_total - wastage_amount, 2)
    effective_margin_pct = round((projected_net_profit / base_cost_total * 100.0), 1) if base_cost_total > 0 else 0.0

    quote_ctx = {
        "quote_ref": quote_ref,
        "client_name": payload.client_name,
        "client_kra_pin": payload.client_kra_pin,
        "project_title": payload.project_title,
        "site_county": payload.site_county,
        "category_name": category_name,
        "wastage_pct": payload.wastage_pct,
        "wastage_amount": wastage_amount,
        "transport_cost": payload.transport_cost,
        "margin_pct": payload.margin_pct,
        "tax_pct": payload.tax_pct,
        "tax_amount": tax_amount,
        "base_cost_total": round(base_cost_total, 2),
        "client_subtotal": round(client_subtotal, 2),
        "client_grand_total": client_grand_total,
        "projected_net_profit": projected_net_profit,
        "effective_margin_pct": effective_margin_pct,
        "created_at": created_at,
        "valid_until": valid_until,
    }

    # Generate both A4 PDFs via WeasyPrint
    client_pdf, internal_pdf = render_quotation_pdfs({
        "quote": quote_ctx,
        "engineer": engineer,
        "items": rendered_items,
        "override_count": override_count,
        "total_override_savings": total_override_savings,
    })

    # Persist quotation header, line items & pending tender outcome in PostgreSQL
    q_insert = await db.execute(
        text("""
            INSERT INTO quotations (
                quote_ref, engineer_id, category_id, client_name, client_kra_pin,
                project_title, site_county, wastage_pct, transport_cost, margin_pct,
                tax_pct, base_cost_total, client_grand_total, client_pdf_key, internal_pdf_key
            ) VALUES (
                :quote_ref, :engineer_id, :category_id, :client_name, :client_kra_pin,
                :project_title, :site_county, :wastage_pct, :transport_cost, :margin_pct,
                :tax_pct, :base_cost_total, :client_grand_total, :client_pdf_key, :internal_pdf_key
            ) RETURNING id
        """),
        {
            "quote_ref": quote_ref,
            "engineer_id": str(payload.engineer_id),
            "category_id": payload.category_id,
            "client_name": payload.client_name,
            "client_kra_pin": payload.client_kra_pin,
            "project_title": payload.project_title,
            "site_county": payload.site_county,
            "wastage_pct": payload.wastage_pct,
            "transport_cost": payload.transport_cost,
            "margin_pct": payload.margin_pct,
            "tax_pct": payload.tax_pct,
            "base_cost_total": round(base_cost_total, 2),
            "client_grand_total": client_grand_total,
            "client_pdf_key": client_pdf,
            "internal_pdf_key": internal_pdf,
        },
    )
    quotation_id = q_insert.scalar_one()

    for item in rendered_items:
        await db.execute(
            text("""
                INSERT INTO quotation_items (
                    quotation_id, catalog_item_id, selected_supplier_id, custom_item_name,
                    quantity, unit, system_suggested_price, engineer_unit_cost,
                    is_price_overridden, client_billed_unit_price
                ) VALUES (
                    :qid, :cid, :sid, :cname, :qty, :unit, :sys_p, :eng_c, :overridden, :client_p
                )
            """),
            {
                "qid": str(quotation_id),
                "cid": item["catalog_item_id"],
                "sid": item["selected_supplier_id"],
                "cname": item["custom_item_name"],
                "qty": item["quantity"],
                "unit": item["unit"],
                "sys_p": item["system_suggested_price"],
                "eng_c": item["engineer_unit_cost"],
                "overridden": item["is_price_overridden"],
                "client_p": item["client_billed_unit_price"],
            },
        )

    await db.execute(text("INSERT INTO tender_outcomes (quotation_id) VALUES (:qid)"), {"qid": str(quotation_id)})
    await db.commit()

    return {
        "quotation_id": str(quotation_id),
        "quote_ref": quote_ref,
        "base_cost_total": round(base_cost_total, 2),
        "client_grand_total": client_grand_total,
        "projected_net_profit": projected_net_profit,
        "client_pdf_download_url": f"/api/quotations/download/{client_pdf}",
        "internal_pdf_download_url": f"/api/quotations/download/{internal_pdf}",
    }


@router.get("/download/{filename}")
async def download_pdf(filename: str):
    safe_path = (OUTPUT_DIR / Path(filename).name).resolve()
    if not safe_path.exists() or safe_path.parent != OUTPUT_DIR.resolve():
        raise HTTPException(status_code=404, detail="PDF file not found")
    return FileResponse(path=str(safe_path), media_type="application/pdf", filename=safe_path.name)
