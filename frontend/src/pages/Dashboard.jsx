import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { formatINR, CATEGORIES } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Mic, ArrowUp, ArrowDown, Sparkles, TrendingUp, TrendingDown, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { toast } from "sonner";
import { motion } from "framer-motion";

function StatCard({ label, value, hint, trend, testId }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-5 rounded-xl border bg-card hover:-translate-y-0.5 hover:border-foreground/20 transition-all" data-testid={testId}>
      <div className="overline text-muted-foreground">{label}</div>
      <div className="mt-2 font-display text-3xl tabular-nums tracking-tight">{value}</div>
      {hint && (
        <div className={`mt-1.5 text-xs flex items-center gap-1 ${trend === 'up' ? 'text-green-500' : trend === 'down' ? 'text-red-500' : 'text-muted-foreground'}`}>
          {trend === 'up' && <TrendingUp size={12} />}
          {trend === 'down' && <TrendingDown size={12} />}
          {hint}
        </div>
      )}
    </motion.div>
  );
}

function InsightCard({ item }) {
  const Icon = { danger: AlertTriangle, warning: AlertTriangle, info: Info, success: CheckCircle2 }[item.type] || Info;
  const color = { danger: "text-red-500", warning: "text-amber-500", info: "text-foreground", success: "text-green-500" }[item.type];
  return (
    <div className="ai-glow rounded-xl p-4 bg-card border">
      <div className="flex gap-3">
        <div className={`mt-0.5 ${color}`}><Icon size={16} /></div>
        <div>
          <div className="font-medium text-sm">{item.title}</div>
          <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.message}</div>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState([]);
  const [recent, setRecent] = useState([]);
  const [insights, setInsights] = useState([]);
  const [open, setOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const load = async () => {
    const [s, t, e, i] = await Promise.all([
      api.get("/analytics/summary"), api.get("/analytics/trend?days=14"),
      api.get("/expenses?limit=6"), api.get("/insights"),
    ]);
    setSummary(s.data); setTrend(t.data); setRecent(e.data); setInsights(i.data);
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8" data-testid="dashboard-page">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="overline text-muted-foreground">Overview · {new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</div>
          <h1 className="font-display text-4xl md:text-5xl tracking-tight font-semibold mt-1">Hello, {user?.name?.split(" ")[0]}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" data-testid="voice-add-btn" onClick={() => setVoiceOpen(true)}><Mic size={14} className="mr-1.5"/>Voice add</Button>
          <AddExpenseDialog open={open} setOpen={setOpen} onAdded={load} />
        </div>
      </header>

      {/* Stat row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard testId="stat-balance" label="Total balance" value={formatINR(summary?.total_balance ?? 0)} hint={summary && (summary.total_balance >= 0 ? "Positive" : "Negative")} trend={summary?.total_balance >= 0 ? "up" : "down"} />
        <StatCard testId="stat-income" label="Total income" value={formatINR(summary?.total_income ?? 0)} hint="All time" />
        <StatCard testId="stat-expenses" label="Total expenses" value={formatINR(summary?.total_expenses ?? 0)} hint="All time" />
        <StatCard testId="stat-savings" label="Total savings" value={formatINR(summary?.total_savings ?? 0)} hint="Across goals" />
        <StatCard testId="stat-health" label="Health score" value={`${summary?.health_score ?? 0}`} hint="of 100" trend={summary?.health_score >= 60 ? "up" : "down"} />
      </div>

      {/* Quick stats + trend */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-6 rounded-xl border bg-card">
          <div className="flex justify-between items-start mb-4">
            <div>
              <div className="overline text-muted-foreground">Spending · last 14 days</div>
              <div className="font-display text-2xl tracking-tight mt-1">{formatINR(summary?.month_spend ?? 0)}</div>
              <div className="text-xs text-muted-foreground mt-1">This month so far</div>
            </div>
            <div className="text-right space-y-1">
              <div className="overline text-muted-foreground">Budget remaining</div>
              <div className="font-display tabular-nums text-xl">{formatINR(summary?.budget_remaining ?? 0)}</div>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer>
              <AreaChart data={trend}>
                <defs>
                  <linearGradient id="spend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tickFormatter={d => d.slice(8)} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} formatter={(v) => formatINR(v)} labelFormatter={(l) => `Day ${l}`} />
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <Area type="monotone" dataKey="amount" stroke="currentColor" strokeWidth={1.5} fill="url(#spend)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-xl border bg-card space-y-3">
          <div className="flex items-center gap-2"><Sparkles size={14} /><div className="overline">AI Insight Center</div></div>
          <div className="space-y-2 max-h-80 overflow-y-auto scrollbar-thin pr-1">
            {insights.slice(0, 5).map((it, i) => <InsightCard key={i} item={it} />)}
          </div>
        </div>
      </div>

      {/* Quick stats trio + recent */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border bg-card">
          <div className="overline text-muted-foreground">Today</div>
          <div className="font-display text-2xl tabular-nums mt-1">{formatINR(summary?.today_spend ?? 0)}</div>
        </div>
        <div className="p-5 rounded-xl border bg-card">
          <div className="overline text-muted-foreground">This week</div>
          <div className="font-display text-2xl tabular-nums mt-1">{formatINR(summary?.week_spend ?? 0)}</div>
        </div>
        <div className="p-5 rounded-xl border bg-card">
          <div className="overline text-muted-foreground">This month</div>
          <div className="font-display text-2xl tabular-nums mt-1">{formatINR(summary?.month_spend ?? 0)}</div>
        </div>
      </div>

      <div className="p-6 rounded-xl border bg-card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="overline text-muted-foreground">Recent transactions</div>
            <div className="font-display text-xl">Activity</div>
          </div>
        </div>
        {recent.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">No transactions yet. Tap "Add expense" to get started.</div>
        ) : (
          <ul className="divide-y divide-border" data-testid="recent-list">
            {recent.map(e => (
              <li key={e.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center ${e.type === 'income' ? 'bg-green-500/10 text-green-500' : 'bg-secondary'}`}>
                    {e.type === 'income' ? <ArrowDown size={14}/> : <ArrowUp size={14}/>}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{e.note || e.category}</div>
                    <div className="text-xs text-muted-foreground">{e.category} · {new Date(e.date).toLocaleDateString('en-IN')}</div>
                  </div>
                </div>
                <div className={`tabular-nums font-mono text-sm ${e.type === 'income' ? 'text-green-500' : ''}`}>
                  {e.type === 'income' ? '+' : '−'} {formatINR(e.amount)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <VoiceDialog open={voiceOpen} setOpen={setVoiceOpen} onAdded={load} />
    </div>
  );
}

function AddExpenseDialog({ open, setOpen, onAdded }) {
  const [form, setForm] = useState({ amount: "", category: "Food", note: "", type: "expense" });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!form.amount) { toast.error("Amount required"); return; }
    setSaving(true);
    try {
      await api.post("/expenses", { ...form, amount: parseFloat(form.amount) });
      toast.success("Added");
      setOpen(false);
      setForm({ amount: "", category: "Food", note: "", type: "expense" });
      onAdded?.();
    } catch (e) { toast.error("Failed"); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="add-expense-btn"><Plus size={14} className="mr-1.5"/>Add expense</Button>
      </DialogTrigger>
      <DialogContent data-testid="add-expense-dialog">
        <DialogHeader><DialogTitle>Quick add</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button data-testid="type-expense" onClick={() => setForm({...form, type:"expense"})} className={`py-2 rounded-md border text-sm ${form.type==='expense' ? 'bg-foreground text-background' : ''}`}>Expense</button>
            <button data-testid="type-income" onClick={() => setForm({...form, type:"income"})} className={`py-2 rounded-md border text-sm ${form.type==='income' ? 'bg-foreground text-background' : ''}`}>Income</button>
          </div>
          <div><Label className="text-xs">Amount (₹)</Label><Input data-testid="amount-input" type="number" value={form.amount} onChange={e=>setForm({...form, amount:e.target.value})} /></div>
          <div>
            <Label className="text-xs">Category</Label>
            <Select value={form.category} onValueChange={v=>setForm({...form, category:v})}>
              <SelectTrigger data-testid="category-select"><SelectValue/></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs">Note (optional)</Label><Input data-testid="note-input" value={form.note} onChange={e=>setForm({...form, note:e.target.value})} placeholder="e.g. Lunch with team" /></div>
          <Button data-testid="submit-expense" onClick={submit} disabled={saving} className="w-full">{saving ? "Saving…" : "Save"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VoiceDialog({ open, setOpen, onAdded }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recogRef = React.useRef(null);

  const startMic = () => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) { toast.error("Voice input not supported in this browser"); return; }
    const r = new Rec();
    r.lang = "en-IN";
    r.interimResults = false;
    r.onresult = (ev) => { setText(ev.results[0][0].transcript); setRecording(false); };
    r.onerror = () => { setRecording(false); toast.error("Mic error"); };
    r.onend = () => setRecording(false);
    r.start();
    recogRef.current = r;
    setRecording(true);
  };

  const submit = async () => {
    if (!text) { toast.error("Speak or type something"); return; }
    setBusy(true);
    try {
      const r = await api.post("/ai/voice-expense", { text });
      if (r.data.ok) {
        toast.success(`Added ${r.data.expense.category}: ₹${r.data.expense.amount}`);
        setOpen(false); setText("");
        onAdded?.();
      } else {
        toast.error(r.data.error || "Could not parse");
      }
    } catch { toast.error("Failed"); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent data-testid="voice-dialog">
        <DialogHeader><DialogTitle>Voice expense</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">Say something like: "Spent 250 rupees on lunch" — AI will parse and log it.</p>
          <Input data-testid="voice-text-input" value={text} onChange={e=>setText(e.target.value)} placeholder="Tap mic, then speak…" />
          <div className="flex gap-2">
            <Button variant="outline" onClick={startMic} disabled={recording} data-testid="voice-mic-btn">{recording ? "Listening…" : "🎙 Start mic"}</Button>
            <Button onClick={submit} disabled={busy} data-testid="voice-submit-btn" className="flex-1">{busy ? "Parsing…" : "Parse & save"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
