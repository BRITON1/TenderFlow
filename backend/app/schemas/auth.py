from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserRegisterIn(BaseModel):
    full_name: str = Field(..., min_length=2, examples=["Grace Wanjiku"])
    email: EmailStr = Field(..., examples=["grace@hardwarehub.co.ke"])
    phone: str = Field(..., min_length=9, examples=["+254712345678"])
    password: str = Field(..., min_length=8, examples=["StrongPass@2026"])
    role: Literal["engineer", "supplier"]
    dpa_consent_accepted: bool = Field(..., description="Must be True under Kenya Data Protection Act 2019")

    # KYC & Business details
    business_reg_no: str = Field(..., examples=["PVT-2026-88412"])
    kra_pin_number: str = Field(..., examples=["P051889900K"])
    nca_or_practicing_no: Optional[str] = Field(None, examples=["NCA-5/2026/1190"])

    # Supplier-specific fields (required when role == 'supplier')
    business_name: Optional[str] = Field(None, examples=["Mombasa Road Hardware Ltd"])
    county: str = Field(default="Nairobi")
    physical_address: Optional[str] = Field(None, examples=["Lusaka Road, Nairobi"])


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    full_name: str
    role: str
    verification_status: str
    supplier_id: Optional[str] = None
