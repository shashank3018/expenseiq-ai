"""ExpenseIQ AI backend regression tests"""
import os, uuid, time, pytest, requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://smart-finance-453.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@expenseiq.app"
DEMO_PASS = "Demo1234!"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


@pytest.fixture(scope="session")
def demo_token(s):
    r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASS})
    if r.status_code != 200:
        # try signup
        s.post(f"{API}/auth/signup", json={"email": DEMO_EMAIL, "password": DEMO_PASS, "name": "Demo"})
        r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASS})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="session")
def user_b(s):
    """Second user for isolation testing"""
    email = f"TEST_userb_{uuid.uuid4().hex[:6]}@example.com"
    r = s.post(f"{API}/auth/signup", json={"email": email, "password": "PassB123!", "name": "UserB"})
    assert r.status_code == 200, r.text
    return {"email": email, "token": r.json()["token"], "user_id": r.json()["user"]["user_id"]}


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------------- Health ----------------
def test_root(s):
    r = s.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------------- Auth ----------------
def test_signup_dup_rejected(s):
    r = s.post(f"{API}/auth/signup", json={"email": DEMO_EMAIL, "password": "x", "name": "X"})
    assert r.status_code == 400


def test_login_invalid(s):
    r = s.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": "WRONG"})
    assert r.status_code == 401


def test_me(s, demo_token):
    r = s.get(f"{API}/auth/me", headers=H(demo_token))
    assert r.status_code == 200
    assert r.json()["email"] == DEMO_EMAIL


def test_me_no_auth(s):
    r = s.get(f"{API}/auth/me")
    assert r.status_code == 401


# ---------------- Expenses CRUD ----------------
def test_expense_crud(s, demo_token):
    payload = {"amount": 250.0, "category": "Food", "note": "TEST_lunch", "type": "expense"}
    r = s.post(f"{API}/expenses", json=payload, headers=H(demo_token))
    assert r.status_code == 200, r.text
    exp = r.json()
    assert exp["amount"] == 250.0 and exp["category"] == "Food"
    eid = exp["id"]

    r = s.get(f"{API}/expenses", headers=H(demo_token))
    assert r.status_code == 200
    assert any(e["id"] == eid for e in r.json())

    r = s.put(f"{API}/expenses/{eid}", json={**payload, "amount": 300.0}, headers=H(demo_token))
    assert r.status_code == 200
    assert r.json()["amount"] == 300.0

    r = s.delete(f"{API}/expenses/{eid}", headers=H(demo_token))
    assert r.status_code == 200
    r = s.delete(f"{API}/expenses/{eid}", headers=H(demo_token))
    assert r.status_code == 404


# ---------------- Data isolation ----------------
def test_data_isolation(s, demo_token, user_b):
    # demo creates expense
    r = s.post(f"{API}/expenses", json={"amount": 99.0, "category": "Food", "note": "TEST_iso", "type": "expense"}, headers=H(demo_token))
    eid = r.json()["id"]

    # user_b should not see it
    r = s.get(f"{API}/expenses", headers=H(user_b["token"]))
    assert r.status_code == 200
    assert all(e["id"] != eid for e in r.json())

    # user_b cannot delete/update it
    r = s.delete(f"{API}/expenses/{eid}", headers=H(user_b["token"]))
    assert r.status_code == 404
    r = s.put(f"{API}/expenses/{eid}", json={"amount": 1, "category": "Food"}, headers=H(user_b["token"]))
    assert r.status_code == 404

    # cleanup
    s.delete(f"{API}/expenses/{eid}", headers=H(demo_token))


# ---------------- Budgets ----------------
def test_budgets(s, demo_token):
    r = s.get(f"{API}/budgets", headers=H(demo_token))
    assert r.status_code == 200
    r = s.put(f"{API}/budgets", json={"global_limit": 25000.0, "categories": {"Food": 6000}}, headers=H(demo_token))
    assert r.status_code == 200
    assert r.json()["global_limit"] == 25000.0
    assert r.json()["categories"]["Food"] == 6000


# ---------------- Goals ----------------
def test_goals_crud(s, demo_token):
    r = s.post(f"{API}/goals", json={"name": "TEST_Trip", "target_amount": 50000, "target_date": "2026-12-31", "saved_amount": 1000}, headers=H(demo_token))
    assert r.status_code == 200
    gid = r.json()["id"]
    r = s.get(f"{API}/goals", headers=H(demo_token))
    assert any(g["id"] == gid for g in r.json())
    r = s.put(f"{API}/goals/{gid}", json={"saved_amount": 5000}, headers=H(demo_token))
    assert r.status_code == 200 and r.json()["saved_amount"] == 5000
    r = s.delete(f"{API}/goals/{gid}", headers=H(demo_token))
    assert r.status_code == 200


# ---------------- Stocks (mocked) ----------------
def test_stock_search(s):
    r = s.get(f"{API}/stocks/search?q=AAPL")
    assert r.status_code == 200
    data = r.json()
    assert any(d["symbol"] == "AAPL" for d in data)


def test_stock_quote(s):
    r = s.get(f"{API}/stocks/quote/AAPL")
    assert r.status_code == 200 and r.json()["symbol"] == "AAPL"
    r = s.get(f"{API}/stocks/quote/NOPE")
    assert r.status_code == 404


def test_stock_history(s):
    r = s.get(f"{API}/stocks/history/AAPL?days=10")
    assert r.status_code == 200
    pts = r.json()
    assert len(pts) == 10 and "price" in pts[0]


# ---------------- Watchlist ----------------
def test_watchlist(s, demo_token):
    r = s.post(f"{API}/watchlist", json={"symbol": "AAPL"}, headers=H(demo_token))
    assert r.status_code == 200
    r = s.get(f"{API}/watchlist", headers=H(demo_token))
    assert any(it["symbol"] == "AAPL" for it in r.json())
    r = s.delete(f"{API}/watchlist/AAPL", headers=H(demo_token))
    assert r.status_code == 200
    r = s.post(f"{API}/watchlist", json={"symbol": "NOPE"}, headers=H(demo_token))
    assert r.status_code == 400


# ---------------- Analytics ----------------
def test_analytics(s, demo_token):
    for path in ["/analytics/summary", "/analytics/categories", "/analytics/trend", "/analytics/monthly"]:
        r = s.get(f"{API}{path}", headers=H(demo_token))
        assert r.status_code == 200, f"{path}: {r.text}"
    r = s.get(f"{API}/analytics/summary", headers=H(demo_token))
    js = r.json()
    for k in ["total_balance", "total_income", "total_expenses", "health_score", "month_spend", "budget_remaining"]:
        assert k in js


def test_insights(s, demo_token):
    r = s.get(f"{API}/insights", headers=H(demo_token))
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list) and len(items) >= 1
    assert "type" in items[0] and "title" in items[0]


# ---------------- AI Endpoints (slow) ----------------
def test_ai_chat(s, demo_token):
    r = s.post(f"{API}/ai/chat", json={"message": "What is my current balance?"}, headers=H(demo_token), timeout=60)
    assert r.status_code == 200
    js = r.json()
    assert "reply" in js and isinstance(js["reply"], str) and len(js["reply"]) > 0


def test_ai_voice_expense(s, demo_token):
    r = s.post(f"{API}/ai/voice-expense", json={"text": "Spent 250 on lunch"}, headers=H(demo_token), timeout=60)
    assert r.status_code == 200
    js = r.json()
    assert js.get("ok") is True, js
    assert js["expense"]["amount"] == 250
    # cleanup
    s.delete(f"{API}/expenses/{js['expense']['id']}", headers=H(demo_token))
