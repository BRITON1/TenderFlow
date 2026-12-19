from datetime import date
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.schemas.ecosystem import TenderOutcomeUpdateIn

router = APIRouter(prefix="/api/engineers", tags=["Engineer Portfolio & Win/Loss Analytics"])


@router.get("/{engineer_id}/tenders")
async def list_engineer_tenders(engineer_id: UUID, db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        text("""
            SELECT
                q.id::text AS quotation_id,
                q.quote_ref,
                q.client_name,
                q.project_title,
                q.site_county,
                q.margin_pct,
                q.client_grand_total,
                q.client_pdf_key,
                q.internal_pdf_key,
                q.created_at,
                COALESCE(t.status::text, 'pending') AS outcome_status,
                t.loss_reason::text
            FROM quotations q
            LEFT JOIN tender_outcomes t ON t.quotation_id = q.id
            WHERE q.engineer_id = :eid
            ORDER BY q.created_at DESC;
        """),
        {"eid": str(engineer_id)},
    )
    tenders = []
    for r in res:
        d = dict(r._mapping)
        d["margin_pct"] = float(d["margin_pct"])
        d["client_grand_total"] = float(d["client_grand_total"])
        tenders.append(d)
    return {"engineer_id": str(engineer_id), "tenders": tenders}


@router.patch("/tenders/{quotation_id}/outcome")
async def record_tender_outcome(quotation_id: UUID, payload: TenderOutcomeUpdateIn, db: AsyncSession = Depends(get_db)):
    check = await db.execute(text("SELECT id FROM quotations WHERE id = :qid"), {"qid": str(quotation_id)})
    if not check.first():
        raise HTTPException(status_code=404, detail="Quotation not found")

    await db.execute(
        text("""
            INSERT INTO tender_outcomes (quotation_id, status, loss_reason, winning_bid_estimate, decision_date, notes)
            VALUES (:qid, CAST(:status AS tender_status), CAST(:reason AS loss_category), :win_est, :dt, :notes)
            ON CONFLICT (quotation_id)
            DO UPDATE SET
                status = EXCLUDED.status,
                loss_reason = EXCLUDED.loss_reason,
                winning_bid_estimate = EXCLUDED.winning_bid_estimate,
                decision_date = EXCLUDED.decision_date,
                notes = EXCLUDED.notes;
        """),
        {
            "qid": str(quotation_id),
            "status": payload.status,
            "reason": payload.loss_reason if payload.status == "lost" else None,
            "win_est": payload.winning_bid_estimate,
            "dt": payload.decision_date or date.today(),
            "notes": payload.notes,
        },
    )
    await db.commit()
    return {"quotation_id": str(quotation_id), "status": payload.status}


@router.get("/{engineer_id}/analytics")
async def get_engineer_analytics(engineer_id: UUID, db: AsyncSession = Depends(get_db)):
    summary_res = await db.execute(
        text("""
            SELECT
                COUNT(q.id) AS total_quotes,
                COUNT(*) FILTER (WHERE t.status = 'won') AS won_count,
                COUNT(*) FILTER (WHERE t.status = 'lost') AS lost_count,
                COUNT(*) FILTER (WHERE t.status = 'pending' OR t.status IS NULL) AS pending_count,
                COALESCE(SUM(q.client_grand_total), 0) AS total_quoted_value,
                COALESCE(SUM(q.client_grand_total) FILTER (WHERE t.status = 'won'), 0) AS total_won_value,
                ROUND(AVG(q.margin_pct) FILTER (WHERE t.status = 'won'), 2) AS avg_winning_margin_pct,
                ROUND(AVG(q.margin_pct) FILTER (WHERE t.status = 'lost'), 2) AS avg_losing_margin_pct
            FROM quotations q
            LEFT JOIN tender_outcomes t ON t.quotation_id = q.id
            WHERE q.engineer_id = :eid;
        """),
        {"eid": str(engineer_id)},
    )
    s = dict(summary_res.first()._mapping)

    decided = s["won_count"] + s["lost_count"]
    win_rate_pct = round((s["won_count"] / decided) * 100.0, 1) if decided > 0 else 0.0

    # Generate actionable AI coaching insight
    if decided == 0:
        ai_insight = "Mark your pending quotes as Won or Lost after client feedback to unlock margin win-rate intelligence."
    elif s["avg_winning_margin_pct"] and s["avg_losing_margin_pct"] and s["avg_losing_margin_pct"] > s["avg_winning_margin_pct"]:
        ai_insight = (
            f"Your winning bids average a {float(s['avg_winning_margin_pct'])}% margin, while lost bids averaged "
            f"{float(s['avg_losing_margin_pct'])}%. Keeping margins near {float(s['avg_winning_margin_pct'])}% maximizes awards."
        )
    else:
        ai_insight = f"Current win rate is {win_rate_pct}% across {decided} decided tenders. Keep leveraging supplier overrides to protect margins."

    return {
        "engineer_id": str(engineer_id),
        "total_quotes": s["total_quotes"],
        "won_count": s["won_count"],
        "lost_count": s["lost_count"],
        "pending_count": s["pending_count"],
        "win_rate_pct": win_rate_pct,
        "total_quoted_value": float(s["total_quoted_value"]),
        "total_won_value": float(s["total_won_value"]),
        "avg_winning_margin_pct": float(s["avg_winning_margin_pct"]) if s["avg_winning_margin_pct"] else None,
        "avg_losing_margin_pct": float(s["avg_losing_margin_pct"]) if s["avg_losing_margin_pct"] else None,
        "ai_coaching_insight": ai_insight,
    }
