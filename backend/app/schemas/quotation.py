from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, Field


class QuoteLineItemIn(BaseModel):
    catalog_item_id: Optional[UUID] = None
    selected_supplier_id: Optional[UUID] = None
    custom_item_name: Optional[str] = None
    unit: str = Field(..., examples=["bags", "pcs"])
    quantity: float = Field(..., gt=0, examples=[2000])
    system_suggested_price: Optional[float] = Field(None, examples=[835.0])
    engineer_unit_cost: float = Field(..., ge=0, examples=[600.0])


class QuotationCreateIn(BaseModel):
    engineer_id: UUID = Field(default=UUID("44444444-4444-4444-4444-444444444444"))
    category_id: int = Field(..., examples=[1])
    client_name: str = Field(..., examples=["Apex Towers Developers Ltd"])
    client_kra_pin: Optional[str] = Field(None, examples=["P051234567X"])
    project_title: str = Field(..., examples=["Foundation & Ground Slab Concrete Works"])
    site_county: str = Field(default="Nairobi")
    wastage_pct: float = Field(default=5.0, ge=0, le=50)
    transport_cost: float = Field(default=0.0, ge=0)
    margin_pct: float = Field(default=15.0, ge=0, le=200)
    tax_pct: float = Field(default=16.0, ge=0, le=50)
    items: List[QuoteLineItemIn] = Field(..., min_length=1)
