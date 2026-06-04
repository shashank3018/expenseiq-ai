import React, { useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sparkles, Send } from "lucide-react";

const SUGGESTIONS = [
  "How much did I spend on food this month?",
  "Can I still reach my savings goal?",
  "What is my highest expense category?",
  "Give me 3 ways to save ₹2000 this month.",
];

export default function Assistant() {
  const [messages, setMessages] = useState([
    { role: "assistant", text: "Hi! I'm ExpenseIQ. Ask me anything about your money." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const send = async (txt) => {
    const message = (txt ?? input).trim();
    if (!message) return;
    setMessages(m => [...m, { role: "user", text: message }]);
    setInput("");
    setLoading(true);
    try {
      const r = await api.post("/ai/chat", { message });
      setMessages(m => [...m, { role: "assistant", text: r.data.reply }]);
    } catch {
      setMessages(m => [...m, { role: "assistant", text: "Sorry, something went wrong." }]);
    } finally { setLoading(false); }
  };

  return (
    <div className="p-6 md:p-10 max-w-3xl mx-auto h-[calc(100vh-3.5rem)] md:h-screen flex flex-col" data-testid="assistant-page">
      <header className="pb-4">
        <div className="overline text-muted-foreground">AI Finance Assistant</div>
        <h1 className="font-display text-4xl tracking-tight font-semibold mt-1 flex items-center gap-2"><Sparkles size={26}/>Ask anything</h1>
      </header>
      <div className="flex-1 overflow-y-auto scrollbar-thin space-y-3 py-2" data-testid="chat-thread">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-foreground text-background' : 'bg-card border'}`}>
              {m.text.split("\n").map((line, j) => <div key={j}>{line || <br/>}</div>)}
            </div>
          </div>
        ))}
        {loading && <div className="text-xs text-muted-foreground">Thinking…</div>}
        <div ref={bottomRef}/>
      </div>
      <div className="flex gap-2 mt-3 flex-wrap" data-testid="suggestions">
        {SUGGESTIONS.map(s => (
          <button key={s} onClick={()=>send(s)} className="text-xs px-3 py-1.5 rounded-full border hover:bg-secondary">{s}</button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input data-testid="chat-input" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e => e.key==='Enter' && send()} placeholder="Ask about spending, budgets, savings…" className="h-11"/>
        <Button data-testid="chat-send-btn" onClick={()=>send()} disabled={loading} className="h-11"><Send size={16}/></Button>
      </div>
    </div>
  );
}
