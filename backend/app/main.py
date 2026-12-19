from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.admin import router as admin_router
from app.api.analytics import router as analytics_router
from app.api.auth import router as auth_router
from app.api.catalog import router as catalog_router
from app.api.quotations import router as quotations_router
from app.api.suppliers import router as suppliers_router
from app.core.config import settings

app = FastAPI(title=settings.APP_NAME, version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(catalog_router)
app.include_router(quotations_router)
app.include_router(admin_router)
app.include_router(suppliers_router)
app.include_router(analytics_router)


@app.get("/health")
async def health_check():
    return {"status": "online", "service": "TenderFlow Backend"}
