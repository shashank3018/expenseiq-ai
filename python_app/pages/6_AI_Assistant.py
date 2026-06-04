import streamlit as st
from services.ai import chat_reply
from services.finance import summary

st.set_page_config(page_title="AI Assistant · ExpenseIQ", page_icon="✨", layout="wide")
if not st.session_state.get("user"):
    st.warning("Please sign in first."); st.stop()
u = st.session_state.user

st.markdown("<div class='overline'>AI Finance Assistant</div>", unsafe_allow_html=True)
st.title("✨ Ask anything")

if "chat" not in st.session_state:
    st.session_state.chat = [{"role": "assistant", "text": "Hi! I'm ExpenseIQ. Ask me anything about your money."}]

# Quick suggestions
sugg = [
    "How much did I spend this month?",
    "Can I still reach my savings goal?",
    "What is my highest expense category?",
    "Give me 3 ways to save ₹2000 this month.",
]
cols = st.columns(len(sugg))
prompt = None
for i, s in enumerate(sugg):
    if cols[i].button(s, use_container_width=True):
        prompt = s

# Render history
for msg in st.session_state.chat:
    with st.chat_message(msg["role"]):
        st.write(msg["text"])

# Input
user_input = st.chat_input("Ask about spending, budgets, savings…")
if user_input or prompt:
    q = user_input or prompt
    st.session_state.chat.append({"role": "user", "text": q})
    with st.chat_message("user"):
        st.write(q)

    s = summary(u["user_id"])
    system = (
        "You are ExpenseIQ AI, a friendly personal-finance assistant. Use Indian Rupees (₹). "
        "Keep replies short, warm, and actionable. "
        f"User snapshot: Balance ₹{s['balance']:.0f}, Income ₹{s['income']:.0f}, "
        f"Expenses ₹{s['expenses']:.0f}, Savings ₹{s['savings']:.0f}, "
        f"This month ₹{s['month']:.0f}, Budget remaining ₹{s['budget_remaining']:.0f}."
    )
    with st.chat_message("assistant"):
        with st.spinner("Thinking…"):
            reply = chat_reply(system, q, session_id=f"chat_{u['user_id']}")
        st.write(reply)
    st.session_state.chat.append({"role": "assistant", "text": reply})
