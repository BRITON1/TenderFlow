from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.schemas.ecosystem import KycReviewIn

router = APIRouter(prefix="/api/admin", tags=["Super-Admin KYC & Governance"])


@router.get("/kyc/pending")
async def list_pending_verifications(db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        text("""
            SELECT
                u.id::text AS user_id,
                u.full_name,
                u.email,
                u.phone,
                u.role::text,
                u.verification_status::text,
                u.dpa_consent_accepted_at,
                k.business_reg_no,
                k.kra_pin_number,
                k.nca_or_practicing_no,
                k.vault_object_key
            FROM users u
            LEFT JOIN kyc_verifications k ON k.user_id = u.id
            WHERE u.verification_status = 'pending'
            ORDER BY u.created_at ASC;
        """)
    )
    return {"pending_accounts": [dict(r._mapping) for r in res]}


@router.patch("/kyc/{user_id}/review")
async def review_user_kyc(user_id: UUID, payload: KycReviewIn, db: AsyncSession = Depends(get_db)):
    user_check = await db.execute(text("SELECT id FROM users WHERE id = :uid"), {"uid": str(user_id)})
    if not user_check.first():
        raise HTTPException(status_code=404, detail="User not found")

    await db.execute(
        text("UPDATE users SET verification_status = CAST(:status AS verification_state) WHERE id = :uid"),
        {"status": payload.decision, "uid": str(user_id)},
    )

    await db.execute(
        text("""
            UPDATE kyc_verifications
            SET reviewed_by_admin_id = :aid,
                rejection_reason = :reason,
                verified_at = CASE WHEN :status = 'verified' THEN NOW() ELSE NULL END
            WHERE user_id = :uid
        """),
        {
            "aid": str(payload.admin_id),
            "reason": payload.rejection_reason if payload.decision == "rejected" else None,
            "status": payload.decision,
            "uid": str(user_id),
        },
    )
    await db.commit()
    return {"user_id": str(user_id), "new_status": payload.decision}


@router.post("/dpa/purge-expired-docs")
async def purge_expired_kyc_documents(db: AsyncSession = Depends(get_db)):
    """Kenya Data Protection Act (2019) Storage Limitation: nulls raw ID/doc keys 30 days after verification."""
    res = await db.execute(
        text("""
            UPDATE kyc_verifications
            SET vault_object_key = NULL,
                document_purged_at = NOW()
            WHERE verified_at IS NOT NULL
              AND verified_at < NOW() - INTERVAL '30 days'
              AND vault_object_key IS NOT NULL
            RETURNING user_id::text;
        """)
    )
    purged_ids = [r[0] for r in res]
    await db.commit()
    return {"purged_count": len(purged_ids), "purged_user_ids": purged_ids}
