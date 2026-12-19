from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import settings
from app.core.database import get_db

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 12  # 12-hour shift token for on-site engineers

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def hash_password(plain_password: str) -> str:
    return pwd_context.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(user_id: str, role: str, verification_status: str, expires_delta: Optional[timedelta] = None) -> str:
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    payload = {
        "sub": user_id,
        "role": role,
        "status": verification_status,
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> dict:
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials or token expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str | None = payload.get("sub")
        if not user_id:
            raise credentials_exc
    except JWTError:
        raise credentials_exc

    res = await db.execute(
        text("""
            SELECT u.id::text, u.full_name, u.email, u.phone,
                   u.role::text, u.verification_status::text,
                   s.id::text AS supplier_id
            FROM users u
            LEFT JOIN suppliers s ON s.user_id = u.id
            WHERE u.id = :uid
        """),
        {"uid": user_id},
    )
    row = res.first()
    if not row:
        raise credentials_exc
    return dict(row._mapping)


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Super-Admin privileges required")
    return current_user


def require_verified_supplier(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user["role"] != "supplier" or current_user["verification_status"] != "verified":
        raise HTTPException(status_code=403, detail="Admin-verified Supplier account required")
    return current_user


def require_verified_engineer(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user["role"] != "engineer" or current_user["verification_status"] != "verified":
        raise HTTPException(status_code=403, detail="Admin-verified Engineer account required")
    return current_user
