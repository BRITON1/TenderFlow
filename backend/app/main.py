from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.catalog import router as catalog_router
from app.core.config import settings

app = FastAPI(title=settings.APP_NAME, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(catalog_router)
from app.api.quotations import router as quotations_router
# ... below app.include_router(catalog_router):
app.include_router(quotations_router)


@app.get("/health")
async def health_check():
    return {"status": "online", "service": "TenderFlow Backend"}
