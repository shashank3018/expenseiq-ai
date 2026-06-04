import streamlit as st
import pandas as pd
import plotly.express as px
from services.finance import search_stocks, watchlist_get, watchlist_add, watchlist_remove, history
from services.db import format_inr

st.set_page_config(page_title="Investments · ExpenseIQ", page_icon="📈", layout="wide")
if not st.session_state.get("user"):
    st.warning("Please sign in first."); st.stop()
u = st.session_state.user

st.markdown("<div class='overline'>Markets · prices are MOCKED</div>", unsafe_allow_html=True)
st.title("Investments")

left, right = st.columns([2, 1], gap="large")

with left:
    q = st.text_input("Search stocks", placeholder="RELIANCE, AAPL, TSLA…")
    if q:
        for r in search_stocks(q):
            c1, c2, c3, c4 = st.columns([3, 2, 2, 1])
            c1.write(f"**{r['symbol']}** · {r['exchange']}")
            c1.caption(r["name"])
            c2.markdown(f"<span class='tabular'>{r['price']}</span>", unsafe_allow_html=True)
            c3.markdown(f"<span style='color:{\"#34C759\" if r['change_pct']>=0 else \"#FF3B30\"}'>{r['change_pct']:+.2f}%</span>", unsafe_allow_html=True)
            if c4.button("Add", key=f"add-{r['symbol']}"):
                watchlist_add(u["user_id"], r["symbol"]); st.rerun()

    st.divider()
    st.subheader("Your watchlist")
    wl = watchlist_get(u["user_id"])
    if not wl:
        st.info("Search and add stocks above.")
    else:
        selected = None
        for w in wl:
            c1, c2, c3, c4 = st.columns([3, 2, 2, 1])
            if c1.button(f"**{w['symbol']}** · {w['name']}", key=f"sel-{w['symbol']}", use_container_width=True):
                selected = w["symbol"]
            c2.markdown(f"<span class='tabular'>{w['price']}</span>", unsafe_allow_html=True)
            c3.markdown(f"<span style='color:{\"#34C759\" if w['change_pct']>=0 else \"#FF3B30\"}'>{w['change_pct']:+.2f}%</span>", unsafe_allow_html=True)
            if c4.button("✕", key=f"rm-{w['symbol']}"):
                watchlist_remove(u["user_id"], w["symbol"]); st.rerun()

        if selected:
            hist = history(selected, 30)
            df = pd.DataFrame(hist)
            fig = px.line(df, x="date", y="price", labels={"date": "", "price": "Price"})
            fig.update_traces(line_color="#0A84FF")
            fig.update_layout(plot_bgcolor="rgba(0,0,0,0)", paper_bgcolor="rgba(0,0,0,0)", height=300, margin=dict(l=0, r=0, t=10, b=0))
            st.plotly_chart(fig, use_container_width=True)

with right:
    st.subheader("SIP Calculator")
    monthly = st.number_input("Monthly (₹)", min_value=500.0, value=5000.0, step=500.0)
    years = st.slider("Years", 1, 30, 10)
    rate = st.slider("Expected return %", 1.0, 25.0, 12.0, 0.5)
    n = years * 12; r = rate / 12 / 100
    fv = monthly * (((1 + r) ** n - 1) / r) * (1 + r)
    invested = monthly * n
    st.markdown(
        f"<div class='card'><div class='overline'>Projected value</div>"
        f"<div class='metric-big'>{format_inr(fv)}</div>"
        f"<div style='color:#888;margin-top:0.3rem'>Invested: {format_inr(invested)}</div>"
        f"<div style='color:#34C759'>Gain: {format_inr(fv-invested)}</div></div>",
        unsafe_allow_html=True,
    )
