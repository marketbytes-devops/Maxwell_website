import logging
import time
import traceback
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("maxsel.api")

from app.config import CORS_ORIGINS, UPLOADS_DIR
from app.database import init_db
from app.routers import admin_auth, admin_catalog, ai_extractor, public, upload


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Lazy init on startup, gracefully catch if MySQL is waiting to start
    try:
        init_db()
        print(" [FastAPI] Database initialized successfully.")
    except Exception as exc:
        print(f" [FastAPI] Database init warning (will retry on first request): {exc}")
    yield


app = FastAPI(
    title="Maxwell Commercial Kitchen & Refrigeration API",
    version="2.0.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local upload directory so uploaded images are directly served
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    req_id = uuid.uuid4().hex[:8]
    start = time.perf_counter()
    path = request.url.path
    try:
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        if path.startswith("/api/admin") or response.status_code >= 400:
            logger.info(
                "[%s] %s %s -> %s (%.0fms)",
                req_id,
                request.method,
                path,
                response.status_code,
                elapsed_ms,
            )
        return response
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - start) * 1000
        logger.error(
            "[%s] %s %s CRASHED after %.0fms: %s\n%s",
            req_id,
            request.method,
            path,
            elapsed_ms,
            exc,
            traceback.format_exc(),
        )
        return JSONResponse(
            status_code=500,
            content={"detail": f"Server error [{req_id}]: {str(exc)}", "error_id": req_id},
        )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    req_id = uuid.uuid4().hex[:8]
    logger.error(
        "[%s] Unhandled exception on %s %s: %s\n%s",
        req_id,
        request.method,
        request.url.path,
        exc,
        traceback.format_exc(),
    )
    return JSONResponse(
        status_code=500,
        content={"detail": f"Server error [{req_id}]: {str(exc)}", "error_id": req_id},
    )

# Include API routers
app.include_router(admin_auth.router)
app.include_router(upload.router)
app.include_router(admin_catalog.router)
app.include_router(ai_extractor.router)
app.include_router(public.router)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "maxsel-fastapi-backend"}


@app.get("/")
def root():
    return {
        "service": "Maxwell Commercial API",
        "docs": "/docs",
        "health": "/health",
    }

