"""
ExpenseIQ AI - Backend Server
FastAPI + MongoDB
- Auth: Email/Password (JWT) + Emergent Google OAuth
- Expenses, Budgets, Savings Goals, Investments
- AI insights, AI chatbot, Receipt OCR, Voice expense parsing
"""
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, UploadFile, File, Form
from fastapi.security import HTTPBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Literal, Dict, Any
from datetime import datetime, timezone, timedelta
from pathlib import Path
import os
import uuid
import bcrypt
import jwt as pyjwt
import logging
import random
import httpx
import base64
import json
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ.get('JWT_SECRET', 'dev_secret_change_me')
JWT_ALGO = 'HS256'
JWT_EXP_DAYS = 7
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="ExpenseIQ AI API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("expenseiq")

# ---------------------------- Helpers ----------------------------
def now_utc():
    return datetime.now(timezone.utc)

def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()

def gen_id(prefix: str = "id") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"

def hash_password(pwd: str) -> str:
    return bcrypt.hashpw(pwd.encode(), bcrypt.gensalt()).decode()

def verify_password(pwd: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pwd.encode(), hashed.encode())
    except Exception:
        return False

def create_jwt(user_id: str) -> str:
    payload = {"sub": user_id, "exp": now_utc() + timedelta(days=JWT_EXP_DAYS), "iat": now_utc()}
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_user(request: Request) -> Dict[str, Any]:
    """Accepts either:
       - Bearer JWT (email/password auth)
       - session_token via cookie or Authorization header (Emergent Google auth)
    """
    token = None
    auth = request.headers.get("Authorization")
    if auth and auth.lower().startswith("bearer "):
        token = auth.split(" ", 1)[1]
    cookie_token = request.cookies.get("session_token")

    # Try JWT first
    if token:
        try:
            payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
            user_id = payload.get("sub")
            user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
            if user:
                return user
        except pyjwt.PyJWTError:
            pass
        # Maybe it's a session_token
        session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
        if session:
            expires_at = session.get("expires_at")
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at and expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at and expires_at >= now_utc():
                user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0, "password_hash": 0})
                if user:
                    return user

    if cookie_token:
        session = await db.user_sessions.find_one({"session_token": cookie_token}, {"_id": 0})
        if session:
            expires_at = session.get("expires_at")
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at and expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at and expires_at >= now_utc():
                user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0, "password_hash": 0})
                if user:
                    return user

    raise HTTPException(status_code=401, detail="Not authenticated")

# ---------------------------- Models ----------------------------
class SignupReq(BaseModel):
    email: EmailStr
    password: str
    name: str

class LoginReq(BaseModel):
    email: EmailStr
    password: str

class ExpenseIn(BaseModel):
    amount: float
    category: str
    note: Optional[str] = ""
    date: Optional[str] = None  # ISO date
    type: Literal["expense", "income"] = "expense"
    recurring: bool = False
    receipt_url: Optional[str] = None

class BudgetIn(BaseModel):
    global_limit: float
    categories: Dict[str, float] = {}

class GoalIn(BaseModel):
    name: str
    target_amount: float
    target_date: str
    saved_amount: Optional[float] = 0.0

class GoalUpdateIn(BaseModel):
    name: Optional[str] = None
    target_amount: Optional[float] = None
    target_date: Optional[str] = None
    saved_amount: Optional[float] = None

class WatchlistIn(BaseModel):
    symbol: str

class ChatIn(BaseModel):
    message: str
    session_id: Optional[str] = None

class VoiceIn(BaseModel):
    text: str  # transcribed text or raw user voice text

# ---------------------------- Auth ----------------------------
@api.post("/auth/signup")
async def signup(body: SignupReq):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = gen_id("user")
    user_doc = {
        "user_id": user_id,
        "email": body.email.lower(),
        "name": body.name,
        "password_hash": hash_password(body.password),
        "picture": None,
        "provider": "email",
        "created_at": iso(now_utc()),
    }
    await db.users.insert_one(user_doc)
    # default budget
    await db.budgets.insert_one({
        "user_id": user_id, "global_limit": 20000.0,
        "categories": {"Food": 5000, "Shopping": 3000, "Transport": 2000, "Utilities": 1500},
        "updated_at": iso(now_utc()),
    })
    token = create_jwt(user_id)
    return {"token": token, "user": {"user_id": user_id, "email": body.email.lower(), "name": body.name, "picture": None}}

@api.post("/auth/login")
async def login(body: LoginReq):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not user.get("password_hash"):
        raise HTTPException(401, "Invalid credentials")
    if not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_jwt(user["user_id"])
    return {"token": token, "user": {"user_id": user["user_id"], "email": user["email"], "name": user["name"], "picture": user.get("picture")}}

@api.post("/auth/google/session")
async def google_session(request: Request, response: Response):
    """Exchange Emergent session_id (from URL fragment) for a session_token cookie."""
    session_id = request.headers.get("X-Session-ID") or (await request.json()).get("session_id") if request.headers.get("content-type", "").startswith("application/json") else request.headers.get("X-Session-ID")
    if not session_id:
        try:
            body = await request.json()
            session_id = body.get("session_id")
        except Exception:
            session_id = None
    if not session_id:
        raise HTTPException(400, "session_id required")
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
        if r.status_code != 200:
            raise HTTPException(401, "Invalid session_id")
        data = r.json()

    email = data["email"].lower()
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": data["name"], "picture": data.get("picture")}})
    else:
        user_id = gen_id("user")
        await db.users.insert_one({
            "user_id": user_id, "email": email, "name": data["name"],
            "picture": data.get("picture"), "provider": "google",
            "password_hash": None, "created_at": iso(now_utc()),
        })
        await db.budgets.insert_one({
            "user_id": user_id, "global_limit": 20000.0,
            "categories": {"Food": 5000, "Shopping": 3000, "Transport": 2000, "Utilities": 1500},
            "updated_at": iso(now_utc()),
        })

    session_token = data["session_token"]
    expires_at = now_utc() + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id, "session_token": session_token,
        "expires_at": iso(expires_at), "created_at": iso(now_utc()),
    })
    response.set_cookie(
        "session_token", session_token, httponly=True, secure=True,
        samesite="none", path="/", max_age=7 * 24 * 3600,
    )
    return {"user": {"user_id": user_id, "email": email, "name": data["name"], "picture": data.get("picture")}}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user

@api.post("/auth/logout")
async def logout(request: Request, response: Response):
    cookie_token = request.cookies.get("session_token")
    if cookie_token:
        await db.user_sessions.delete_many({"session_token": cookie_token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}

# ---------------------------- Expenses ----------------------------
@api.post("/expenses")
async def create_expense(body: ExpenseIn, user=Depends(get_current_user)):
    doc = {
        "id": gen_id("exp"),
        "user_id": user["user_id"],
        "amount": float(body.amount),
        "category": body.category,
        "note": body.note or "",
        "date": body.date or iso(now_utc()),
        "type": body.type,
        "recurring": body.recurring,
        "receipt_url": body.receipt_url,
        "created_at": iso(now_utc()),
    }
    await db.expenses.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/expenses")
async def list_expenses(user=Depends(get_current_user), limit: int = 200):
    cur = db.expenses.find({"user_id": user["user_id"]}, {"_id": 0}).sort("date", -1).limit(limit)
    return await cur.to_list(limit)

@api.put("/expenses/{exp_id}")
async def update_expense(exp_id: str, body: ExpenseIn, user=Depends(get_current_user)):
    res = await db.expenses.update_one(
        {"id": exp_id, "user_id": user["user_id"]},
        {"$set": {**body.model_dump(exclude_none=True)}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    doc = await db.expenses.find_one({"id": exp_id}, {"_id": 0})
    return doc

@api.delete("/expenses/{exp_id}")
async def delete_expense(exp_id: str, user=Depends(get_current_user)):
    res = await db.expenses.delete_one({"id": exp_id, "user_id": user["user_id"]})
    if res.deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}

# ---------------------------- Budgets ----------------------------
@api.get("/budgets")
async def get_budget(user=Depends(get_current_user)):
    b = await db.budgets.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not b:
        b = {"user_id": user["user_id"], "global_limit": 20000.0, "categories": {}}
        await db.budgets.insert_one({**b, "updated_at": iso(now_utc())})
    return b

@api.put("/budgets")
async def update_budget(body: BudgetIn, user=Depends(get_current_user)):
    await db.budgets.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"global_limit": body.global_limit, "categories": body.categories, "updated_at": iso(now_utc())}},
        upsert=True,
    )
    return await db.budgets.find_one({"user_id": user["user_id"]}, {"_id": 0})

# ---------------------------- Savings Goals ----------------------------
@api.post("/goals")
async def create_goal(body: GoalIn, user=Depends(get_current_user)):
    doc = {
        "id": gen_id("goal"),
        "user_id": user["user_id"],
        "name": body.name,
        "target_amount": body.target_amount,
        "target_date": body.target_date,
        "saved_amount": body.saved_amount or 0.0,
        "created_at": iso(now_utc()),
    }
    await db.goals.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/goals")
async def list_goals(user=Depends(get_current_user)):
    return await db.goals.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(200)

@api.put("/goals/{goal_id}")
async def update_goal(goal_id: str, body: GoalUpdateIn, user=Depends(get_current_user)):
    update = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(400, "No fields")
    res = await db.goals.update_one({"id": goal_id, "user_id": user["user_id"]}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return await db.goals.find_one({"id": goal_id}, {"_id": 0})

@api.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, user=Depends(get_current_user)):
    await db.goals.delete_one({"id": goal_id, "user_id": user["user_id"]})
    return {"ok": True}

# ---------------------------- Investments / Stocks ----------------------------
# Stock data is mocked since user has no Alpha Vantage key.
STOCK_UNIVERSE = {
    "RELIANCE": {"name": "Reliance Industries", "base": 2890.50, "exchange": "NSE"},
    "TCS": {"name": "Tata Consultancy Services", "base": 4120.30, "exchange": "NSE"},
    "INFY": {"name": "Infosys", "base": 1875.20, "exchange": "NSE"},
    "HDFCBANK": {"name": "HDFC Bank", "base": 1689.10, "exchange": "NSE"},
    "AAPL": {"name": "Apple Inc.", "base": 230.45, "exchange": "NASDAQ"},
    "MSFT": {"name": "Microsoft", "base": 425.10, "exchange": "NASDAQ"},
    "GOOGL": {"name": "Alphabet", "base": 178.20, "exchange": "NASDAQ"},
    "TSLA": {"name": "Tesla", "base": 245.80, "exchange": "NASDAQ"},
    "NVDA": {"name": "NVIDIA", "base": 135.60, "exchange": "NASDAQ"},
    "AMZN": {"name": "Amazon", "base": 198.40, "exchange": "NASDAQ"},
}

def _live_quote(symbol: str) -> Optional[dict]:
    s = symbol.upper()
    if s not in STOCK_UNIVERSE:
        return None
    info = STOCK_UNIVERSE[s]
    # deterministic-ish per-minute price drift
    seed = int(now_utc().timestamp() // 60) + sum(ord(c) for c in s)
    rnd = random.Random(seed)
    delta_pct = rnd.uniform(-2.5, 2.5)
    price = round(info["base"] * (1 + delta_pct / 100), 2)
    change = round(price - info["base"], 2)
    return {
        "symbol": s, "name": info["name"], "exchange": info["exchange"],
        "price": price, "change": change, "change_pct": round(delta_pct, 2),
    }

@api.get("/stocks/search")
async def stocks_search(q: str = ""):
    q = (q or "").upper()
    results = []
    for sym, info in STOCK_UNIVERSE.items():
        if q in sym or q in info["name"].upper():
            quote = _live_quote(sym)
            if quote:
                results.append(quote)
    return results[:10]

@api.get("/stocks/quote/{symbol}")
async def stocks_quote(symbol: str):
    q = _live_quote(symbol)
    if not q:
        raise HTTPException(404, "Symbol not found")
    return q

@api.get("/stocks/history/{symbol}")
async def stocks_history(symbol: str, days: int = 30):
    s = symbol.upper()
    if s not in STOCK_UNIVERSE:
        raise HTTPException(404, "Symbol not found")
    base = STOCK_UNIVERSE[s]["base"]
    seed = sum(ord(c) for c in s)
    rnd = random.Random(seed)
    points = []
    price = base * 0.95
    for i in range(days):
        price = max(1.0, price * (1 + rnd.uniform(-0.025, 0.028)))
        d = (now_utc() - timedelta(days=days - i - 1)).strftime("%Y-%m-%d")
        points.append({"date": d, "price": round(price, 2)})
    return points

@api.get("/watchlist")
async def get_watchlist(user=Depends(get_current_user)):
    items = await db.watchlists.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(100)
    out = []
    for it in items:
        q = _live_quote(it["symbol"])
        if q:
            out.append(q)
    return out

@api.post("/watchlist")
async def add_watchlist(body: WatchlistIn, user=Depends(get_current_user)):
    s = body.symbol.upper()
    if s not in STOCK_UNIVERSE:
        raise HTTPException(400, "Unknown symbol")
    await db.watchlists.update_one(
        {"user_id": user["user_id"], "symbol": s},
        {"$set": {"user_id": user["user_id"], "symbol": s, "added_at": iso(now_utc())}},
        upsert=True,
    )
    return _live_quote(s)

@api.delete("/watchlist/{symbol}")
async def remove_watchlist(symbol: str, user=Depends(get_current_user)):
    await db.watchlists.delete_one({"user_id": user["user_id"], "symbol": symbol.upper()})
    return {"ok": True}

# ---------------------------- Analytics / Insights ----------------------------
async def _aggregate_user(user_id: str):
    exps = await db.expenses.find({"user_id": user_id}, {"_id": 0}).to_list(2000)
    goals = await db.goals.find({"user_id": user_id}, {"_id": 0}).to_list(200)
    budget = await db.budgets.find_one({"user_id": user_id}, {"_id": 0}) or {"global_limit": 0, "categories": {}}
    return exps, goals, budget

def _month_key(date_str: str) -> str:
    try:
        d = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
    except Exception:
        d = now_utc()
    return d.strftime("%Y-%m")

def _today_iso():
    return now_utc().strftime("%Y-%m-%d")

@api.get("/analytics/summary")
async def analytics_summary(user=Depends(get_current_user)):
    exps, goals, budget = await _aggregate_user(user["user_id"])
    income = sum(e["amount"] for e in exps if e.get("type") == "income")
    expenses = sum(e["amount"] for e in exps if e.get("type") != "income")
    savings = sum(g.get("saved_amount", 0) for g in goals)
    balance = income - expenses
    # health: 0-100 based on savings rate, budget adherence, goal progress
    savings_rate = (income - expenses) / income if income > 0 else 0
    health = max(0, min(100, int(40 + savings_rate * 60)))

    today = _today_iso()
    week_start = (now_utc() - timedelta(days=7)).strftime("%Y-%m-%d")
    month_key = now_utc().strftime("%Y-%m")
    today_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:10] == today)
    week_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:10] >= week_start)
    month_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:7] == month_key)
    budget_remaining = max(0, (budget.get("global_limit") or 0) - month_spend)

    return {
        "total_balance": round(balance, 2),
        "total_income": round(income, 2),
        "total_expenses": round(expenses, 2),
        "total_savings": round(savings, 2),
        "health_score": health,
        "today_spend": round(today_spend, 2),
        "week_spend": round(week_spend, 2),
        "month_spend": round(month_spend, 2),
        "budget_remaining": round(budget_remaining, 2),
        "global_limit": budget.get("global_limit", 0),
    }

@api.get("/analytics/categories")
async def analytics_categories(user=Depends(get_current_user)):
    exps, _, _ = await _aggregate_user(user["user_id"])
    month_key = now_utc().strftime("%Y-%m")
    by_cat: Dict[str, float] = {}
    for e in exps:
        if e.get("type") == "income": continue
        if e["date"][:7] != month_key: continue
        by_cat[e["category"]] = by_cat.get(e["category"], 0) + e["amount"]
    return [{"category": k, "amount": round(v, 2)} for k, v in sorted(by_cat.items(), key=lambda x: -x[1])]

@api.get("/analytics/trend")
async def analytics_trend(user=Depends(get_current_user), days: int = 30):
    exps, _, _ = await _aggregate_user(user["user_id"])
    by_day: Dict[str, float] = {}
    for i in range(days):
        d = (now_utc() - timedelta(days=days - i - 1)).strftime("%Y-%m-%d")
        by_day[d] = 0.0
    for e in exps:
        if e.get("type") == "income": continue
        day = e["date"][:10]
        if day in by_day:
            by_day[day] += e["amount"]
    return [{"date": k, "amount": round(v, 2)} for k, v in by_day.items()]

@api.get("/analytics/monthly")
async def analytics_monthly(user=Depends(get_current_user)):
    exps, _, _ = await _aggregate_user(user["user_id"])
    by_m: Dict[str, Dict[str, float]] = {}
    for e in exps:
        m = _month_key(e["date"])
        rec = by_m.setdefault(m, {"income": 0, "expense": 0})
        if e.get("type") == "income":
            rec["income"] += e["amount"]
        else:
            rec["expense"] += e["amount"]
    out = [{"month": m, **v} for m, v in sorted(by_m.items())]
    return out[-6:]

@api.get("/insights")
async def insights(user=Depends(get_current_user)):
    exps, goals, budget = await _aggregate_user(user["user_id"])
    items = []
    month_key = now_utc().strftime("%Y-%m")
    prev_month = (now_utc().replace(day=1) - timedelta(days=1)).strftime("%Y-%m")

    cur_by_cat: Dict[str, float] = {}
    prev_by_cat: Dict[str, float] = {}
    cur_total = 0.0
    for e in exps:
        if e.get("type") == "income": continue
        m = e["date"][:7]
        if m == month_key:
            cur_by_cat[e["category"]] = cur_by_cat.get(e["category"], 0) + e["amount"]
            cur_total += e["amount"]
        elif m == prev_month:
            prev_by_cat[e["category"]] = prev_by_cat.get(e["category"], 0) + e["amount"]

    global_limit = budget.get("global_limit") or 0
    if global_limit > 0:
        used_pct = cur_total / global_limit * 100
        if used_pct >= 90:
            items.append({"type": "danger", "title": "Critical: Budget nearly exhausted", "message": f"You have used {used_pct:.0f}% of your ₹{global_limit:.0f} monthly budget."})
        elif used_pct >= 70:
            items.append({"type": "warning", "title": "Heads up: Budget usage high", "message": f"You have used {used_pct:.0f}% of your monthly budget."})

    # Category warnings
    cat_limits = budget.get("categories") or {}
    for cat, lim in cat_limits.items():
        spent = cur_by_cat.get(cat, 0)
        if lim > 0 and spent / lim >= 0.7:
            level = "danger" if spent / lim >= 0.9 else "warning"
            items.append({"type": level, "title": f"{cat} budget at {spent/lim*100:.0f}%", "message": f"You are close to exceeding your {cat} budget."})

    # Trend
    for cat, amt in cur_by_cat.items():
        prev = prev_by_cat.get(cat, 0)
        if prev > 0:
            change = (amt - prev) / prev * 100
            if change >= 15:
                items.append({"type": "info", "title": f"{cat} spending up {change:.0f}%", "message": f"{cat} expenses increased by {change:.0f}% compared to last month."})

    # Highest category
    if cur_by_cat:
        top = max(cur_by_cat.items(), key=lambda x: x[1])
        items.append({"type": "info", "title": f"Top category: {top[0]}", "message": f"{top[0]} is your highest spending category this month at ₹{top[1]:.0f}."})

    # Overspending prediction
    day_of_month = now_utc().day
    if day_of_month >= 5 and global_limit > 0 and cur_total > 0:
        daily = cur_total / day_of_month
        from calendar import monthrange
        days_in_month = monthrange(now_utc().year, now_utc().month)[1]
        projected = daily * days_in_month
        if projected > global_limit:
            days_to_overspend = max(0, int((global_limit - cur_total) / daily))
            items.append({"type": "danger", "title": "Overspending predicted", "message": f"At this pace you may exceed your monthly budget in {days_to_overspend} days. Projected: ₹{projected:.0f}."})

    # Goals
    for g in goals:
        progress = (g.get("saved_amount", 0) / g["target_amount"] * 100) if g["target_amount"] > 0 else 0
        if progress >= 100:
            items.append({"type": "success", "title": f"Goal achieved: {g['name']}", "message": f"You have reached 100% of your {g['name']} goal."})
        elif progress >= 50:
            items.append({"type": "success", "title": f"On track: {g['name']}", "message": f"You're {progress:.0f}% toward your {g['name']} goal."})

    if not items:
        items.append({"type": "info", "title": "Start tracking", "message": "Add a few expenses to unlock personalized insights."})

    return items

# ---------------------------- AI Chat / Voice / OCR ----------------------------
async def _llm_chat(system_prompt: str, user_msg: str, session_id: str = "default") -> str:
    if not EMERGENT_LLM_KEY:
        return "AI is not configured. Please set EMERGENT_LLM_KEY."
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=session_id, system_message=system_prompt).with_model("openai", "gpt-5.2")
        resp = await chat.send_message(UserMessage(text=user_msg))
        return str(resp)
    except Exception as e:
        logger.exception("LLM call failed")
        return f"Sorry, I couldn't process that right now. ({type(e).__name__})"

@api.post("/ai/chat")
async def ai_chat(body: ChatIn, user=Depends(get_current_user)):
    # Build context with user financial data
    summary = await analytics_summary(user)
    cats = await analytics_categories(user)
    cat_str = ", ".join([f"{c['category']}: ₹{c['amount']:.0f}" for c in cats[:6]]) or "no data"
    system = (
        "You are ExpenseIQ AI, a friendly personal-finance assistant. "
        "Use Indian Rupees (₹). Keep replies short, actionable, and warm. "
        f"User financial snapshot: Balance ₹{summary['total_balance']:.0f}, "
        f"Income ₹{summary['total_income']:.0f}, Expenses ₹{summary['total_expenses']:.0f}, "
        f"Savings ₹{summary['total_savings']:.0f}, This month spending ₹{summary['month_spend']:.0f}, "
        f"Budget remaining ₹{summary['budget_remaining']:.0f}. Top categories this month: {cat_str}. "
        "When user asks about their money, answer with the data above."
    )
    sid = body.session_id or f"chat_{user['user_id']}"
    reply = await _llm_chat(system, body.message, sid)
    return {"reply": reply, "session_id": sid}

@api.post("/ai/voice-expense")
async def voice_expense(body: VoiceIn, user=Depends(get_current_user)):
    """Parse text like 'Spent 250 on lunch' into an expense."""
    system = (
        "Extract a single expense from the user's sentence. Output STRICT JSON only with keys: "
        "amount (number), category (one of: Food, Shopping, Rent, Transport, Utilities, Entertainment, Healthcare, Education, Investments, Miscellaneous), "
        "note (short string), type ('expense' or 'income'). Default category 'Miscellaneous'. Currency is INR. No markdown."
    )
    raw = await _llm_chat(system, body.text, f"voice_{user['user_id']}")
    # Try to find JSON
    try:
        # strip fences if any
        s = raw.strip()
        if s.startswith("```"):
            s = s.strip("`")
            s = s.split("\n", 1)[1] if "\n" in s else s
            if s.endswith("```"):
                s = s[:-3]
        data = json.loads(s)
        amt = float(data.get("amount", 0))
        cat = data.get("category", "Miscellaneous")
        note = data.get("note", body.text)
        etype = data.get("type", "expense")
    except Exception:
        return {"ok": False, "error": "Could not parse", "raw": raw}

    if amt <= 0:
        return {"ok": False, "error": "Amount missing", "raw": raw}

    doc = {
        "id": gen_id("exp"), "user_id": user["user_id"], "amount": amt,
        "category": cat, "note": note, "date": iso(now_utc()),
        "type": etype, "recurring": False, "receipt_url": None,
        "created_at": iso(now_utc()),
    }
    await db.expenses.insert_one(doc)
    doc.pop("_id", None)
    return {"ok": True, "expense": doc}

@api.post("/ai/ocr-receipt")
async def ocr_receipt(file: UploadFile = File(...), user=Depends(get_current_user)):
    content = await file.read()
    if len(content) > 6 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 6MB)")
    b64 = base64.b64encode(content).decode()
    mime = file.content_type or "image/jpeg"
    if not EMERGENT_LLM_KEY:
        raise HTTPException(500, "AI not configured")
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
        system = (
            "You analyze receipt images. Extract: merchant (short name), amount (final total, number only), "
            "date (YYYY-MM-DD), category (Food, Shopping, Rent, Transport, Utilities, Entertainment, Healthcare, Education, Investments, Miscellaneous). "
            "Reply with STRICT JSON only. No markdown."
        )
        chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"ocr_{user['user_id']}", system_message=system).with_model("openai", "gpt-4o-mini")
        msg = UserMessage(text="Extract receipt fields as JSON.", file_contents=[ImageContent(image_base64=b64)])
        raw = await chat.send_message(msg)
        raw = str(raw).strip()
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:]
        data = json.loads(raw)
    except Exception as e:
        logger.exception("OCR failed")
        raise HTTPException(500, f"OCR failed: {type(e).__name__}")

    return {
        "merchant": data.get("merchant", ""),
        "amount": float(data.get("amount", 0) or 0),
        "date": data.get("date") or _today_iso(),
        "category": data.get("category", "Miscellaneous"),
    }

# ---------------------------- Mount ----------------------------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

@api.get("/")
async def root():
    return {"app": "ExpenseIQ AI", "status": "ok"}
