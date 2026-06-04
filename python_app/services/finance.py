"""Finance domain logic: expenses, budgets, goals, watchlist, analytics, insights."""
import uuid
import random
from datetime import datetime, timezone, timedelta
from calendar import monthrange
from services.db import db


def _now():
    return datetime.now(timezone.utc)


def _id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


# ---------- Expenses ----------
def add_expense(user_id, amount, category, note, etype="expense", date=None, receipt_url=None):
    doc = {
        "id": _id("exp"), "user_id": user_id, "amount": float(amount),
        "category": category, "note": note or "",
        "date": (date or _now()).isoformat() if isinstance(date, datetime) else (date or _now().isoformat()),
        "type": etype, "receipt_url": receipt_url,
        "created_at": _now().isoformat(),
    }
    db.expenses.insert_one(doc)
    doc.pop("_id", None)
    return doc


def list_expenses(user_id, limit=500):
    return list(db.expenses.find({"user_id": user_id}, {"_id": 0}).sort("date", -1).limit(limit))


def update_expense(user_id, exp_id, **fields):
    db.expenses.update_one({"id": exp_id, "user_id": user_id}, {"$set": fields})


def delete_expense(user_id, exp_id):
    db.expenses.delete_one({"id": exp_id, "user_id": user_id})


# ---------- Budgets ----------
def get_budget(user_id):
    b = db.budgets.find_one({"user_id": user_id}, {"_id": 0})
    if not b:
        b = {"user_id": user_id, "global_limit": 20000.0, "categories": {}}
        db.budgets.insert_one(b)
    return b


def update_budget(user_id, global_limit, categories):
    db.budgets.update_one(
        {"user_id": user_id},
        {"$set": {"global_limit": float(global_limit), "categories": {k: float(v) for k, v in categories.items()}}},
        upsert=True,
    )


# ---------- Goals ----------
def add_goal(user_id, name, target_amount, target_date, saved_amount=0):
    doc = {
        "id": _id("goal"), "user_id": user_id, "name": name,
        "target_amount": float(target_amount), "target_date": target_date,
        "saved_amount": float(saved_amount or 0),
        "created_at": _now().isoformat(),
    }
    db.goals.insert_one(doc); doc.pop("_id", None)
    return doc


def list_goals(user_id):
    return list(db.goals.find({"user_id": user_id}, {"_id": 0}))


def update_goal(user_id, goal_id, **fields):
    db.goals.update_one({"id": goal_id, "user_id": user_id}, {"$set": fields})


def delete_goal(user_id, goal_id):
    db.goals.delete_one({"id": goal_id, "user_id": user_id})


# ---------- Stocks (MOCKED) ----------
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


def quote(symbol):
    s = symbol.upper()
    if s not in STOCK_UNIVERSE:
        return None
    info = STOCK_UNIVERSE[s]
    seed = int(_now().timestamp() // 60) + sum(ord(c) for c in s)
    rnd = random.Random(seed)
    delta = rnd.uniform(-2.5, 2.5)
    price = round(info["base"] * (1 + delta / 100), 2)
    return {
        "symbol": s, "name": info["name"], "exchange": info["exchange"],
        "price": price, "change_pct": round(delta, 2),
    }


def history(symbol, days=30):
    s = symbol.upper()
    if s not in STOCK_UNIVERSE: return []
    base = STOCK_UNIVERSE[s]["base"]
    rnd = random.Random(sum(ord(c) for c in s))
    price = base * 0.95
    pts = []
    for i in range(days):
        price = max(1.0, price * (1 + rnd.uniform(-0.025, 0.028)))
        d = (_now() - timedelta(days=days - i - 1)).strftime("%Y-%m-%d")
        pts.append({"date": d, "price": round(price, 2)})
    return pts


def search_stocks(q):
    q = (q or "").upper()
    out = []
    for sym, info in STOCK_UNIVERSE.items():
        if q in sym or q in info["name"].upper():
            qu = quote(sym)
            if qu: out.append(qu)
    return out[:10]


def watchlist_get(user_id):
    items = list(db.watchlists.find({"user_id": user_id}, {"_id": 0}))
    return [q for it in items if (q := quote(it["symbol"]))]


def watchlist_add(user_id, symbol):
    s = symbol.upper()
    if s not in STOCK_UNIVERSE: return False
    db.watchlists.update_one(
        {"user_id": user_id, "symbol": s},
        {"$set": {"user_id": user_id, "symbol": s, "added_at": _now().isoformat()}},
        upsert=True,
    )
    return True


def watchlist_remove(user_id, symbol):
    db.watchlists.delete_one({"user_id": user_id, "symbol": symbol.upper()})


# ---------- Analytics ----------
def summary(user_id):
    exps = list_expenses(user_id, limit=2000)
    goals = list_goals(user_id)
    budget = get_budget(user_id)

    income = sum(e["amount"] for e in exps if e.get("type") == "income")
    expenses = sum(e["amount"] for e in exps if e.get("type") != "income")
    savings = sum(g.get("saved_amount", 0) for g in goals)
    balance = income - expenses
    savings_rate = (income - expenses) / income if income > 0 else 0
    health = max(0, min(100, int(40 + savings_rate * 60)))

    today = _now().strftime("%Y-%m-%d")
    week_start = (_now() - timedelta(days=7)).strftime("%Y-%m-%d")
    month_key = _now().strftime("%Y-%m")
    today_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:10] == today)
    week_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:10] >= week_start)
    month_spend = sum(e["amount"] for e in exps if e.get("type") != "income" and e["date"][:7] == month_key)
    return {
        "balance": balance, "income": income, "expenses": expenses, "savings": savings,
        "health": health, "today": today_spend, "week": week_spend, "month": month_spend,
        "budget_limit": budget.get("global_limit", 0),
        "budget_remaining": max(0, (budget.get("global_limit") or 0) - month_spend),
    }


def insights(user_id):
    exps = list_expenses(user_id, limit=2000)
    goals = list_goals(user_id)
    budget = get_budget(user_id)
    items = []
    month_key = _now().strftime("%Y-%m")
    prev_month = (_now().replace(day=1) - timedelta(days=1)).strftime("%Y-%m")

    cur_by_cat, prev_by_cat, cur_total = {}, {}, 0
    for e in exps:
        if e.get("type") == "income": continue
        m = e["date"][:7]
        if m == month_key:
            cur_by_cat[e["category"]] = cur_by_cat.get(e["category"], 0) + e["amount"]
            cur_total += e["amount"]
        elif m == prev_month:
            prev_by_cat[e["category"]] = prev_by_cat.get(e["category"], 0) + e["amount"]

    g_lim = budget.get("global_limit") or 0
    if g_lim > 0:
        used = cur_total / g_lim * 100
        if used >= 90:
            items.append(("danger", "Critical: Budget nearly exhausted", f"You've used {used:.0f}% of your ₹{g_lim:.0f} monthly budget."))
        elif used >= 70:
            items.append(("warning", "Heads up: budget usage high", f"You've used {used:.0f}% of your monthly budget."))

    for cat, lim in (budget.get("categories") or {}).items():
        sp = cur_by_cat.get(cat, 0)
        if lim > 0 and sp / lim >= 0.7:
            level = "danger" if sp / lim >= 0.9 else "warning"
            items.append((level, f"{cat} at {sp/lim*100:.0f}% of budget", f"You're approaching your {cat} limit."))

    for cat, amt in cur_by_cat.items():
        prev = prev_by_cat.get(cat, 0)
        if prev > 0:
            change = (amt - prev) / prev * 100
            if change >= 15:
                items.append(("info", f"{cat} spending up {change:.0f}%", f"{cat} expenses are up vs last month."))

    if cur_by_cat:
        top = max(cur_by_cat.items(), key=lambda x: x[1])
        items.append(("info", f"Top category: {top[0]}", f"You've spent ₹{top[1]:.0f} on {top[0]} this month."))

    dom = _now().day
    if dom >= 5 and g_lim > 0 and cur_total > 0:
        daily = cur_total / dom
        dim = monthrange(_now().year, _now().month)[1]
        projected = daily * dim
        if projected > g_lim:
            days_left = max(0, int((g_lim - cur_total) / daily))
            items.append(("danger", "Overspending predicted", f"At this pace you may exceed your budget in {days_left} days. Projected: ₹{projected:.0f}"))

    for g in goals:
        pct = (g.get("saved_amount", 0) / g["target_amount"] * 100) if g["target_amount"] else 0
        if pct >= 100:
            items.append(("success", f"Goal achieved: {g['name']}", "You reached 100% of this goal."))
        elif pct >= 50:
            items.append(("success", f"On track: {g['name']}", f"You're {pct:.0f}% toward your goal."))

    if not items:
        items.append(("info", "Start tracking", "Add a few expenses to unlock personalised insights."))
    return items
