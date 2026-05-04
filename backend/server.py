from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import logging
import uuid
import bcrypt
import jwt
import httpx
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Any, Dict

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

EMERGENT_AUTH_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRES_MIN = 15  # 15 min — short-lived access token
REFRESH_TOKEN_EXPIRES_DAYS = 30  # 30 days — long-lived refresh token

app = FastAPI(title="Options Analyzer API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ---------------- Auth helpers ----------------
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRES_MIN),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRES_DAYS),
        "type": "refresh",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def issue_token_pair(user_id: str, email: str) -> Dict[str, str]:
    return {
        "access_token": create_access_token(user_id, email),
        "refresh_token": create_refresh_token(user_id),
    }


async def get_current_user(request: Request) -> Dict[str, Any]:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = auth_header[7:]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ---------------- Models ----------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str = "user"
    preferences: Dict[str, Any] = Field(default_factory=dict)
    created_at: str


class AuthOut(BaseModel):
    user: UserOut
    access_token: str
    refresh_token: str
    expires_in: int = ACCESS_TOKEN_EXPIRES_MIN * 60  # seconds


class RefreshIn(BaseModel):
    refresh_token: str


class RefreshOut(BaseModel):
    access_token: str
    expires_in: int = ACCESS_TOKEN_EXPIRES_MIN * 60


class WatchlistItemIn(BaseModel):
    symbol: str


class StrategyLeg(BaseModel):
    type: str  # call | put
    action: str  # buy | sell
    strike: float
    premium: float
    expiration: str
    quantity: int = 1


class StrategyIn(BaseModel):
    name: str
    symbol: str
    template: Optional[str] = None
    legs: List[StrategyLeg]
    underlying_price: float
    notes: Optional[str] = ""


class StrategyOut(StrategyIn):
    id: str
    user_id: str
    created_at: str


class TradeIn(BaseModel):
    strategy_id: Optional[str] = None
    name: str
    symbol: str
    legs: List[StrategyLeg]
    underlying_price: float
    entry_price: float
    current_price: float
    status: str = "active"  # active | closed
    pnl: float = 0
    notes: Optional[str] = ""


class TradeOut(TradeIn):
    id: str
    user_id: str
    created_at: str


class AlertIn(BaseModel):
    symbol: str
    target_price: float
    direction: str  # above | below
    enabled: bool = True
    triggered: Optional[bool] = None  # allow PUT to mark as triggered


class AlertOut(BaseModel):
    id: str
    user_id: str
    symbol: str
    target_price: float
    direction: str
    enabled: bool
    created_at: str
    triggered: bool = False


class PreferencesIn(BaseModel):
    default_expiration_days: int = 30
    risk_tolerance: str = "moderate"  # low | moderate | high
    theme: str = "dark"  # dark | light


# ---------------- Utility ----------------
def to_user_out(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": doc["id"],
        "email": doc["email"],
        "name": doc["name"],
        "role": doc.get("role", "user"),
        "preferences": doc.get("preferences", {}),
        "created_at": doc.get("created_at"),
    }


# ---------------- Auth Routes ----------------
@api_router.post("/auth/register", response_model=AuthOut)
async def register(payload: RegisterIn):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": email,
        "name": payload.name.strip(),
        "password_hash": hash_password(payload.password),
        "role": "user",
        "preferences": {"default_expiration_days": 30, "risk_tolerance": "moderate", "theme": "dark"},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    tokens = issue_token_pair(user_id, email)
    return {"user": to_user_out(user_doc), **tokens}


@api_router.post("/auth/login", response_model=AuthOut)
async def login(payload: LoginIn):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    tokens = issue_token_pair(user["id"], email)
    return {"user": to_user_out(user), **tokens}


class GoogleSessionIn(BaseModel):
    session_id: str


@api_router.post("/auth/google-session", response_model=AuthOut)
async def google_session(payload: GoogleSessionIn):
    """Exchange an Emergent Auth session_id for our own JWT.

    Flow: client opens https://auth.emergentagent.com/?redirect=<returnUrl> in a
    WebBrowser; after Google sign-in user lands at <returnUrl>#session_id=...
    Client sends that session_id here, we resolve it server-side, upsert the
    user (linked by email — works alongside JWT email/password auth), and
    return the same { user, access_token } shape.
    """
    if not payload.session_id.strip():
        raise HTTPException(status_code=400, detail="session_id required")
    try:
        async with httpx.AsyncClient(timeout=15) as cx:
            r = await cx.get(EMERGENT_AUTH_SESSION_URL, headers={"X-Session-ID": payload.session_id})
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid Google session")
        data = r.json()
    except httpx.HTTPError as e:
        logger.error(f"Emergent auth fetch failed: {e}")
        raise HTTPException(status_code=502, detail="Auth provider unreachable")

    email = (data.get("email") or "").lower().strip()
    name = (data.get("name") or email.split("@")[0]).strip()
    if not email:
        raise HTTPException(status_code=400, detail="No email in Google session")

    existing = await db.users.find_one({"email": email})
    if existing:
        # Link Google to the existing account (preserve password_hash if any)
        await db.users.update_one(
            {"id": existing["id"]},
            {"$set": {"name": name, "google_linked": True, "picture": data.get("picture")}},
        )
        user = await db.users.find_one({"id": existing["id"]}, {"_id": 0, "password_hash": 0})
    else:
        user_id = str(uuid.uuid4())
        new_doc = {
            "id": user_id,
            "email": email,
            "name": name,
            "password_hash": "",  # Google-only user, cannot login with password
            "role": "user",
            "google_linked": True,
            "picture": data.get("picture"),
            "preferences": {"default_expiration_days": 30, "risk_tolerance": "moderate", "theme": "dark"},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.users.insert_one(new_doc)
        user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})

    token = create_access_token(user["id"], email)
    refresh = create_refresh_token(user["id"])
    return {"user": to_user_out(user), "access_token": token, "refresh_token": refresh}


@api_router.post("/auth/refresh", response_model=RefreshOut)
async def refresh_access_token(payload: RefreshIn):
    """Exchange a valid refresh token for a new short-lived access token."""
    try:
        data = jwt.decode(payload.refresh_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Refresh token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    if data.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Wrong token type")
    user = await db.users.find_one({"id": data["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists")
    return {"access_token": create_access_token(user["id"], user["email"])}


@api_router.get("/auth/me", response_model=UserOut)
async def me(current_user: Dict = Depends(get_current_user)):
    return to_user_out(current_user)


@api_router.put("/auth/preferences", response_model=UserOut)
async def update_preferences(prefs: PreferencesIn, current_user: Dict = Depends(get_current_user)):
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$set": {"preferences": prefs.model_dump()}},
    )
    user = await db.users.find_one({"id": current_user["id"]}, {"_id": 0, "password_hash": 0})
    return to_user_out(user)


# ---------------- Push Tokens (Expo remote push) ----------------
class PushTokenIn(BaseModel):
    token: str
    platform: str = "ios"  # ios | android | web


@api_router.post("/auth/push-token")
async def register_push_token(
    payload: PushTokenIn,
    current_user: Dict = Depends(get_current_user),
):
    token = payload.token.strip()
    if not token:
        raise HTTPException(status_code=400, detail="token is required")
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$addToSet": {"push_tokens": {"token": token, "platform": payload.platform}}},
    )
    return {"ok": True}


@api_router.delete("/auth/push-token")
async def delete_push_token(
    token: str,
    current_user: Dict = Depends(get_current_user),
):
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$pull": {"push_tokens": {"token": token}}},
    )
    return {"ok": True}


async def send_expo_push(tokens: List[str], title: str, body: str, data: Optional[Dict] = None) -> Dict:
    """Send a push notification to one or more Expo push tokens via the public Expo push API.
    Returns the raw Expo response payload. Silent on network errors (logged)."""
    if not tokens:
        return {"sent": 0, "reason": "no tokens"}
    messages = [
        {
            "to": t,
            "title": title,
            "body": body,
            "data": data or {},
            "sound": "default",
        }
        for t in tokens
        if isinstance(t, str) and t.startswith("ExponentPushToken[")
    ]
    if not messages:
        return {"sent": 0, "reason": "no valid Expo tokens"}
    try:
        async with httpx.AsyncClient(timeout=8) as hc:
            r = await hc.post(
                "https://exp.host/--/api/v2/push/send",
                json=messages,
                headers={"accept": "application/json", "accept-encoding": "gzip, deflate", "content-type": "application/json"},
            )
            return {"sent": len(messages), "response": r.json() if r.content else None}
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Expo push dispatch failed: {e}")
        return {"sent": 0, "error": str(e)}


# ---------------- Watchlist ----------------
@api_router.get("/watchlist")
async def get_watchlist(current_user: Dict = Depends(get_current_user)):
    items = await db.watchlist.find({"user_id": current_user["id"]}, {"_id": 0}).to_list(200)
    return items


@api_router.post("/watchlist")
async def add_watchlist(payload: WatchlistItemIn, current_user: Dict = Depends(get_current_user)):
    symbol = payload.symbol.upper().strip()
    existing = await db.watchlist.find_one({"user_id": current_user["id"], "symbol": symbol})
    if existing:
        raise HTTPException(status_code=400, detail="Symbol already in watchlist")
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        "symbol": symbol,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.watchlist.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.delete("/watchlist/{item_id}")
async def remove_watchlist(item_id: str, current_user: Dict = Depends(get_current_user)):
    await db.watchlist.delete_one({"id": item_id, "user_id": current_user["id"]})
    return {"ok": True}


# ---------------- Strategies ----------------
@api_router.get("/strategies", response_model=List[StrategyOut])
async def list_strategies(current_user: Dict = Depends(get_current_user)):
    items = await db.strategies.find({"user_id": current_user["id"]}, {"_id": 0}).to_list(500)
    return items


@api_router.post("/strategies", response_model=StrategyOut)
async def create_strategy(payload: StrategyIn, current_user: Dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        **payload.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.strategies.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/strategies/{strategy_id}", response_model=StrategyOut)
async def get_strategy(strategy_id: str, current_user: Dict = Depends(get_current_user)):
    item = await db.strategies.find_one({"id": strategy_id, "user_id": current_user["id"]}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Strategy not found")
    return item


@api_router.delete("/strategies/{strategy_id}")
async def delete_strategy(strategy_id: str, current_user: Dict = Depends(get_current_user)):
    await db.strategies.delete_one({"id": strategy_id, "user_id": current_user["id"]})
    return {"ok": True}


# ---------------- Trades ----------------
@api_router.get("/trades", response_model=List[TradeOut])
async def list_trades(current_user: Dict = Depends(get_current_user)):
    items = await db.trades.find({"user_id": current_user["id"]}, {"_id": 0}).to_list(500)
    return items


@api_router.post("/trades", response_model=TradeOut)
async def create_trade(payload: TradeIn, current_user: Dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        **payload.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.trades.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.put("/trades/{trade_id}", response_model=TradeOut)
async def update_trade(trade_id: str, payload: TradeIn, current_user: Dict = Depends(get_current_user)):
    res = await db.trades.update_one(
        {"id": trade_id, "user_id": current_user["id"]},
        {"$set": payload.model_dump()},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Trade not found")
    item = await db.trades.find_one({"id": trade_id}, {"_id": 0})
    return item


@api_router.delete("/trades/{trade_id}")
async def delete_trade(trade_id: str, current_user: Dict = Depends(get_current_user)):
    await db.trades.delete_one({"id": trade_id, "user_id": current_user["id"]})
    return {"ok": True}


# ---------------- Alerts ----------------
@api_router.get("/alerts", response_model=List[AlertOut])
async def list_alerts(current_user: Dict = Depends(get_current_user)):
    items = await db.alerts.find({"user_id": current_user["id"]}, {"_id": 0}).to_list(500)
    return items


@api_router.post("/alerts", response_model=AlertOut)
async def create_alert(payload: AlertIn, current_user: Dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": current_user["id"],
        **payload.model_dump(),
        "triggered": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.alerts.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.put("/alerts/{alert_id}", response_model=AlertOut)
async def update_alert(alert_id: str, payload: AlertIn, current_user: Dict = Depends(get_current_user)):
    # exclude_none so that 'triggered' is only updated when explicitly provided
    update_doc = payload.model_dump(exclude_none=True)

    # Detect a transition from triggered=false -> triggered=true so we fan-out a remote push.
    fire_remote_push = False
    if update_doc.get("triggered") is True:
        prev = await db.alerts.find_one({"id": alert_id, "user_id": current_user["id"]}, {"_id": 0, "triggered": 1})
        if prev is not None and not prev.get("triggered"):
            fire_remote_push = True

    res = await db.alerts.update_one(
        {"id": alert_id, "user_id": current_user["id"]},
        {"$set": update_doc},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    item = await db.alerts.find_one({"id": alert_id}, {"_id": 0})

    if fire_remote_push and item is not None:
        user_doc = await db.users.find_one({"id": current_user["id"]}, {"_id": 0, "push_tokens": 1})
        tokens = [t.get("token") for t in (user_doc or {}).get("push_tokens", []) if t.get("token")]
        direction_label = "≥" if item.get("direction") == "above" else "≤"
        await send_expo_push(
            tokens,
            title=f"{item['symbol']} hit ${float(item['target_price']):.2f}",
            body=f"Alert fired (target {direction_label} ${float(item['target_price']):.2f}).",
            data={"alertId": alert_id, "kind": "price_alert"},
        )

    return item


@api_router.delete("/alerts/{alert_id}")
async def delete_alert(alert_id: str, current_user: Dict = Depends(get_current_user)):
    res = await db.alerts.delete_one({"id": alert_id, "user_id": current_user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"ok": True}


# ---------------- Health ----------------
@api_router.get("/")
async def root():
    return {"status": "ok", "service": "Options Analyzer API"}


# ---------------- Startup ----------------
@app.on_event("startup")
async def startup_event():
    await db.users.create_index("email", unique=True)
    await db.watchlist.create_index([("user_id", 1), ("symbol", 1)], unique=True)
    await db.strategies.create_index("user_id")
    await db.trades.create_index("user_id")
    await db.alerts.create_index("user_id")
    # seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@options.app")
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin123!")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Admin",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "preferences": {"default_expiration_days": 30, "risk_tolerance": "moderate", "theme": "dark"},
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin user: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,  # using Bearer tokens, not cookies
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
