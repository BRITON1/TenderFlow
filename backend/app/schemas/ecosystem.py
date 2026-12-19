from datetime import date
from typing import Literal, Optional
from uuid import UUID
from pydantic import BaseModel, Field


class KycReviewIn(BaseModel):
    admin_id: UUID = Field(default=UUID("11111111-1111-1111-1111-111111111111"))
    decision: Literal["verified", "rejected"]
    rejection_reason: Optional[str] = Field(None, examples=["Blurry KRA PIN certificate"])


class SupplierPriceUpdateIn(BaseModel):
    supplier_id: UUID = Field(default=UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"))
    catalog_item_id: UUID = Field(default=UUID("c1000000-0000-0000-0000-000000000001"))
    unit_price: float = Field(..., gt=0, examples=[825.0])
    min_order_qty: int = Field(default=1, ge=1)
    in_stock: bool = True


class TenderOutcomeUpdateIn(BaseModel):
    status: Literal["pending", "won", "lost", "cancelled"]
    loss_reason: Optional[Literal["price_too_high", "competitor_undercut", "timeline", "budget_cut", "other"]] = None
    winning_bid_estimate: Optional[float] = Field(None, gt=0)
    decision_date: Optional[date] = None
    notes: Optional[str] = None
