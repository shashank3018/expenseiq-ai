import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Trophy, Trash2 } from "lucide-react";

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", target_amount: "", target_date: "", saved_amount: "" });

  const load = async () => { const r = await api.get("/goals"); setGoals(r.data); };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.name || !form.target_amount || !form.target_date) { toast.error("Fill required fields"); return; }
    try {
      await api.post("/goals", {
        name: form.name,
        target_amount: parseFloat(form.target_amount),
        target_date: form.target_date,
        saved_amount: parseFloat(form.saved_amount) || 0,
      });
      toast.success("Goal created"); setOpen(false);
      setForm({ name: "", target_amount: "", target_date: "", saved_amount: "" });
      load();
    } catch { toast.error("Failed"); }
  };

  const updateSaved = async (g, amount) => {
    try { await api.put(`/goals/${g.id}`, { saved_amount: amount }); load(); } catch { toast.error("Failed"); }
  };

  const remove = async (id) => { try { await api.delete(`/goals/${id}`); load(); } catch {} };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto space-y-6" data-testid="goals-page">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="overline text-muted-foreground">Savings</div>
          <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Goals</h1>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button data-testid="add-goal-btn"><Plus size={14} className="mr-1.5"/>New goal</Button></DialogTrigger>
          <DialogContent data-testid="goal-dialog">
            <DialogHeader><DialogTitle>Create savings goal</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label className="text-xs">Name</Label><Input data-testid="goal-name" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} placeholder="Emergency fund"/></div>
              <div><Label className="text-xs">Target amount (₹)</Label><Input data-testid="goal-target" type="number" value={form.target_amount} onChange={e=>setForm({...form, target_amount:e.target.value})}/></div>
              <div><Label className="text-xs">Already saved (₹)</Label><Input data-testid="goal-saved" type="number" value={form.saved_amount} onChange={e=>setForm({...form, saved_amount:e.target.value})}/></div>
              <div><Label className="text-xs">Target date</Label><Input data-testid="goal-date" type="date" value={form.target_date} onChange={e=>setForm({...form, target_date:e.target.value})}/></div>
              <Button data-testid="save-goal" onClick={create} className="w-full">Create</Button>
            </div>
          </DialogContent>
        </Dialog>
      </header>

      {goals.length === 0 ? (
        <div className="rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
          <Trophy size={24}/> No goals yet. Create your first.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {goals.map(g => {
            const pct = Math.min(100, (g.saved_amount / g.target_amount) * 100);
            const daysLeft = Math.max(0, Math.ceil((new Date(g.target_date) - new Date()) / 86400000));
            return (
              <div key={g.id} className="p-6 rounded-xl border bg-card ai-glow">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-display text-xl">{g.name}</div>
                    <div className="text-xs text-muted-foreground mt-1">Target by {new Date(g.target_date).toLocaleDateString('en-IN')}</div>
                  </div>
                  <button data-testid={`delete-goal-${g.id}`} onClick={()=>remove(g.id)} className="text-muted-foreground hover:text-red-500"><Trash2 size={14}/></button>
                </div>
                <div className="mt-5">
                  <div className="flex justify-between items-baseline">
                    <div className="tabular-nums font-mono text-sm">{formatINR(g.saved_amount)}</div>
                    <div className="text-xs text-muted-foreground">of {formatINR(g.target_amount)}</div>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-secondary overflow-hidden">
                    <div className={`h-full ${pct >= 100 ? 'bg-green-500' : 'bg-foreground'} transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                    <span>{pct.toFixed(0)}% complete</span>
                    <span>{daysLeft} days left</span>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <Input data-testid={`saved-input-${g.id}`} type="number" defaultValue={g.saved_amount} onBlur={(e) => updateSaved(g, parseFloat(e.target.value) || 0)} className="h-9" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
