from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.address import router as address_router
from app.api.routes.auth import router as auth_router
from app.api.routes.cart import router as cart_router
from app.api.routes.db_health import router as db_health_router
from app.api.routes.firebase_health import router as firebase_health_router
from app.api.routes.health import router as health_router
from app.api.routes.home import router as home_router
from app.api.routes.order import router as order_router
from app.api.routes.products import router as products_router
from app.api.routes.protected import router as protected_router
from app.api.routes.ticket import router as ticket_router
from app.api.routes.users import router as users_router
from app.api.routes.wallet import router as wallet_router
from app.core.config import settings
from app.core.firebase import initialize_firebase
from app.db.mongodb import close_mongo_connection, connect_to_mongo


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect_to_mongo()
    initialize_firebase()
    yield
    await close_mongo_connection()


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(health_router)
app.include_router(db_health_router)
app.include_router(firebase_health_router)
app.include_router(protected_router)
app.include_router(users_router)
app.include_router(products_router)
app.include_router(cart_router)
app.include_router(home_router)
app.include_router(address_router)
app.include_router(wallet_router)
app.include_router(order_router)
app.include_router(ticket_router)
