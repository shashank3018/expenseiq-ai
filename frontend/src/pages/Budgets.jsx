import React, { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { CATEGORIES, formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";

export default function Budgets() {
  const [budget, setBudget] = useState({ global_limit: 0, categories: {} });
  const [spend, setSpend] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ global_limit: 0, categories: {} });

  const load = async () => {
    const [b, c] = await Promise.all([api.get("/budgets"), api.get("/analytics/categories")]);
    setBudget(b.data);
    setForm({ global_limit: b.data.global_limit || 0, categories: { ...(b.data.categories || {}) } });
    setSpend(c.data);
  };
  useEffect(() => { load(); }, []);

  const spendMap = useMemo(() => Object.fromEntries(spend.map(s => [s.category, s.amount])), [spend]);
  const totalSpend = useMemo(() => spend.reduce((a, c) => a + c.amount, 0), [spend]);

  const pctColor = (p) => p >= 100 ? "bg-red-500" : p >= 90 ? "bg-orange-500" : p >= 70 ? "bg-yellow-500" : "bg-foreground";

  const save = async () => {
    try {
      const payload = { global_limit: parseFloat(form.global_limit) || 0, categories: Object.fromEntries(Object.entries(form.categories).map(([k,v]) => [k, parseFloat(v)||0])) };
      const r = await api.put("/budgets", payload);
      setBudget(r.data);
      setEditing(false);
      toast.success("Budget updated");
    } catch { toast.error("Failed"); }
  };

  const globalPct = budget.global_limit > 0 ? Math.min(100, (totalSpend / budget.global_limit) * 100) : 0;

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto space-y-8" data-testid="budgets-page">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="overline text-muted-foreground">Limits</div>
          <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Monthly budgets</h1>
        </div>
        <Button data-testid="edit-budget-btn" variant={editing ? "default" : "outline"} onClick={() => editing ? save() : setEditing(true)}>
          {editing ? "Save changes" : "Edit budgets"}
        </Button>
      </header>

      <div className="p-6 rounded-xl border bg-card space-y-4 ai-glow">
        <div className="flex justify-between items-end">
          <div>
            <div className="overline text-muted-foreground">Global monthly limit</div>
            {editing ? (
              <Input data-testid="global-limit-input" type="number" value={form.global_limit} onChange={e=>setForm({...form, global_limit:e.target.value})} className="mt-2 w-40" />
            ) : (
              <div className="font-display text-3xl tabular-nums mt-1">{formatINR(budget.global_limit)}</div>
            )}
          </div>
          <div className="text-right">
            <div className="overline text-muted-foreground">Used this month</div>
            <div className="font-display text-2xl tabular-nums">{formatINR(totalSpend)}</div>
            <div className="text-xs text-muted-foreground">{globalPct.toFixed(0)}% of limit</div>
          </div>
        </div>
        <div className="h-2 rounded-full bg-secondary overflow-hidden">
          <div className={`h-full ${pctColor(globalPct)} transition-all`} style={{ width: `${globalPct}%` }} />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {CATEGORIES.map(cat => {
          const limit = editing ? (form.categories[cat] ?? "") : (budget.categories?.[cat] || 0);
          const used = spendMap[cat] || 0;
          const pct = limit > 0 ? Math.min(100, (used / Number(limit)) * 100) : 0;
          return (
            <div key={cat} className="p-5 rounded-xl border bg-card">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-sm font-medium">{cat}</div>
                  <div className="text-xs text-muted-foreground mt-1">{formatINR(used)} used</div>
                </div>
                {editing ? (
                  <Input data-testid={`limit-${cat}`} type="number" value={limit} onChange={e=>setForm({...form, categories: { ...form.categories, [cat]: e.target.value }})} className="w-28 text-right" placeholder="0" />
                ) : (
                  <div className="font-display text-lg tabular-nums">{formatINR(budget.categories?.[cat] || 0)}</div>
                )}
              </div>
              {!editing && Number(limit) > 0 && (
                <div className="mt-3 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div className={`h-full ${pctColor(pct)} transition-all`} style={{ width: `${pct}%` }} />
                </div>
              )}
              {!editing && Number(limit) > 0 && (
                <div className={`mt-2 text-[11px] ${pct >= 100 ? 'text-red-500' : pct >= 90 ? 'text-orange-500' : pct >= 70 ? 'text-yellow-500' : 'text-muted-foreground'}`}>
                  {pct >= 100 ? 'Over budget' : `${(100-pct).toFixed(0)}% left`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
