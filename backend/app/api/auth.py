from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.schemas.auth import TokenOut, UserRegisterIn

router = APIRouter(prefix="/api/auth", tags=["Authentication & Onboarding"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_user(payload: UserRegisterIn, db: AsyncSession = Depends(get_db)):
    if not payload.dpa_consent_accepted:
        raise HTTPException(
            status_code=400,
            detail="You must accept the Data Protection Act (2019) privacy notice to submit KYC details.",
        )

    if payload.role == "supplier" and not payload.business_name:
        raise HTTPException(status_code=400, detail="business_name is required when registering as a supplier.")

    existing = await db.execute(
        text("SELECT id FROM users WHERE email = :email OR phone = :phone"),
        {"email": payload.email.lower(), "phone": payload.phone.strip()},
    )
    if existing.first():
        raise HTTPException(status_code=409, detail="An account with this email or phone already exists.")

    pwd_hash = hash_password(payload.password)

    user_res = await db.execute(
        text("""
            INSERT INTO users (full_name, email, phone, password_hash, role, verification_status, dpa_consent_accepted_at)
            VALUES (:name, :email, :phone, :pwd, CAST(:role AS user_role), 'pending', NOW())
            RETURNING id::text
        """),
        {
            "name": payload.full_name.strip(),
            "email": payload.email.lower(),
            "phone": payload.phone.strip(),
            "pwd": pwd_hash,
            "role": payload.role,
        },
    )
    new_user_id = user_res.scalar_one()

    await db.execute(
        text("""
            INSERT INTO kyc_verifications (user_id, business_reg_no, kra_pin_number, nca_or_practicing_no)
            VALUES (:uid, :reg, :kra, :nca)
        """),
        {
            "uid": new_user_id,
            "reg": payload.business_reg_no.strip(),
            "kra": payload.kra_pin_number.strip().upper(),
            "nca": payload.nca_or_practicing_no,
        },
    )

    if payload.role == "supplier":
        await db.execute(
            text("""
                INSERT INTO suppliers (user_id, business_name, county, physical_address)
                VALUES (:uid, :bname, :county, :addr)
            """),
            {
                "uid": new_user_id,
                "bname": payload.business_name.strip(),
                "county": payload.county.strip(),
                "addr": payload.physical_address,
            },
        )

    await db.commit()
    return {
        "user_id": new_user_id,
        "role": payload.role,
        "verification_status": "pending",
        "message": "Registration received. Your KYC details are queued for Super-Admin verification.",
    }


@router.post("/login", response_model=TokenOut)
async def login(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    res = await db.execute(
        text("""
            SELECT u.id::text, u.full_name, u.password_hash,
                   u.role::text, u.verification_status::text,
                   s.id::text AS supplier_id
            FROM users u
            LEFT JOIN suppliers s ON s.user_id = u.id
            WHERE u.email = :email
        """),
        {"email": form_data.username.lower().strip()},
    )
    user = res.first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(
        user_id=user.id,
        role=user.role,
        verification_status=user.verification_status,
    )
    return TokenOut(
        access_token=token,
        user_id=user.id,
        full_name=user.full_name,
        role=user.role,
        verification_status=user.verification_status,
        supplier_id=user.supplier_id,
    )


@router.get("/me")
async def read_current_profile(current_user: dict = Depends(get_current_user)):
    return current_user
