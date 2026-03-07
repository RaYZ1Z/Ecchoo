from __future__ import annotations

import logging

from fastapi import FastAPI

logging.basicConfig(level=logging.INFO)
logging.getLogger("app").setLevel(logging.INFO)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import auth, chats, messages, users, ws
from app.core.config import settings
from app.core import events


def create_app() -> FastAPI:
    app = FastAPI(title=settings.project_name)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix=settings.api_v1_prefix)
    app.include_router(users.router, prefix=settings.api_v1_prefix)
    app.include_router(chats.router, prefix=settings.api_v1_prefix)
    app.include_router(messages.router, prefix=settings.api_v1_prefix)
    app.include_router(ws.router)

    app.mount("/media", StaticFiles(directory=settings.media_root), name="media")

    @app.on_event("startup")
    async def startup_event() -> None:
        await events.on_startup(app)

    @app.on_event("shutdown")
    async def shutdown_event() -> None:
        await events.on_shutdown(app)

    @app.get("/health")
    async def health_check() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
