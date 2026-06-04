# ExpenseIQ AI – Streamlit (Python) Edition

A pure-Python version of ExpenseIQ AI built with Streamlit. Same features as the React app, but runs entirely in one Python process — perfect for VS Code.

## Features
- Email / password auth (bcrypt + JWT in session)
- Expense tracking (CRUD, categories, filters)
- Monthly budgets (global + per-category) with 70/90/100 % warning levels
- Savings goals with progress bars
- Mocked stock market + watchlist + SIP calculator
- Analytics: pie, bar, line charts (Plotly)
- AI insights engine (overspend prediction, trend, category analysis)
- AI chatbot (GPT-5.2 via Emergent universal key)
- Voice expense parsing (text → JSON → expense)
- Receipt OCR (image → JSON → expense)
- CSV export
- Premium fintech UI (Outfit + IBM Plex Sans + JetBrains Mono)

## Quick start (VS Code)

```bash
cd python_app
python -m venv venv
source venv/bin/activate         # Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install emergentintegrations --extra-index-url https://d33sy5i8bnduwe.cloudfront.net/simple/

cp .env.example .env             # then edit .env

streamlit run app.py
```

Open http://localhost:8501

## Folder structure
```
python_app/
├── app.py                 # Streamlit entry + auth + dashboard
├── pages/
│   ├── 1_Expenses.py
│   ├── 2_Budgets.py
│   ├── 3_Goals.py
│   ├── 4_Investments.py
│   ├── 5_Analytics.py
│   └── 6_AI_Assistant.py
├── services/
│   ├── db.py              # MongoDB client + config
│   ├── auth.py            # signup / login / JWT
│   ├── finance.py         # business logic
│   └── ai.py              # GPT-5.2 chat / OCR / voice parsing
├── requirements.txt
└── .env.example
```
