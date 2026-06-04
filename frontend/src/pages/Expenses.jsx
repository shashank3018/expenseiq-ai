import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { CATEGORIES, formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Pencil, Trash2, Plus, Upload, Receipt as ReceiptIcon } from "lucide-react";

export default function Expenses() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ amount: "", category: "Food", note: "", type: "expense", date: "" });
  const [receiptBusy, setReceiptBusy] = useState(false);

  const load = async () => { const r = await api.get("/expenses"); setItems(r.data); };
  useEffect(() => { load(); }, []);

  const filtered = items.filter(i => filter === "all" ? true : i.category === filter);

  const openNew = () => { setEditing(null); setForm({ amount:"", category:"Food", note:"", type:"expense", date: new Date().toISOString().slice(0,10) }); setOpen(true); };
  const openEdit = (it) => { setEditing(it); setForm({ amount: String(it.amount), category: it.category, note: it.note || "", type: it.type, date: it.date.slice(0,10) }); setOpen(true); };

  const save = async () => {
    if (!form.amount) { toast.error("Amount required"); return; }
    const payload = { ...form, amount: parseFloat(form.amount), date: form.date ? new Date(form.date).toISOString() : new Date().toISOString() };
    try {
      if (editing) await api.put(`/expenses/${editing.id}`, payload);
      else await api.post("/expenses", payload);
      toast.success(editing ? "Updated" : "Added");
      setOpen(false); load();
    } catch { toast.error("Failed"); }
  };

  const remove = async (id) => {
    try { await api.delete(`/expenses/${id}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); }
  };

  const uploadReceipt = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    setReceiptBusy(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const r = await api.post("/ai/ocr-receipt", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setEditing(null);
      setForm({
        amount: String(r.data.amount || ""), category: r.data.category || "Miscellaneous",
        note: r.data.merchant || "", type: "expense", date: (r.data.date || new Date().toISOString()).slice(0,10),
      });
      setOpen(true);
      toast.success("Receipt scanned — review and save");
    } catch (err) {
      toast.error("OCR failed");
    } finally {
      setReceiptBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto space-y-6" data-testid="expenses-page">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="overline text-muted-foreground">Wallet</div>
          <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Expenses</h1>
        </div>
        <div className="flex gap-2">
          <label className="cursor-pointer">
            <input type="file" accept="image/*" hidden onChange={uploadReceipt} data-testid="receipt-upload-input" />
            <span className="inline-flex items-center h-9 px-3 rounded-md border text-sm hover:bg-secondary"><Upload size={14} className="mr-1.5"/>{receiptBusy ? "Scanning…" : "Scan receipt"}</span>
          </label>
          <Button data-testid="add-expense-page-btn" onClick={openNew}><Plus size={14} className="mr-1.5"/>Add</Button>
        </div>
      </header>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button data-testid="filter-all" onClick={()=>setFilter("all")} className={`px-3 py-1.5 rounded-full text-xs border ${filter==="all" ? 'bg-foreground text-background' : ''}`}>All</button>
        {CATEGORIES.map(c => (
          <button key={c} data-testid={`filter-${c.toLowerCase()}`} onClick={()=>setFilter(c)} className={`px-3 py-1.5 rounded-full text-xs border whitespace-nowrap ${filter===c ? 'bg-foreground text-background' : ''}`}>{c}</button>
        ))}
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
            <ReceiptIcon size={24} className="text-muted-foreground"/>
            No expenses yet
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map(e => (
              <li key={e.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-secondary/30">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{e.note || e.category}</div>
                  <div className="text-xs text-muted-foreground">{e.category} · {new Date(e.date).toLocaleDateString('en-IN')} · {e.type}</div>
                </div>
                <div className={`tabular-nums font-mono text-sm ${e.type==='income'?'text-green-500':''}`}>{e.type==='income'?'+':'−'} {formatINR(e.amount)}</div>
                <button data-testid={`edit-${e.id}`} className="text-muted-foreground hover:text-foreground p-1" onClick={()=>openEdit(e)}><Pencil size={14}/></button>
                <button data-testid={`delete-${e.id}`} className="text-muted-foreground hover:text-red-500 p-1" onClick={()=>remove(e.id)}><Trash2 size={14}/></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="expense-dialog">
          <DialogHeader><DialogTitle>{editing ? "Edit expense" : "Add expense"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setForm({...form, type:"expense"})} className={`py-2 rounded-md border text-sm ${form.type==='expense' ? 'bg-foreground text-background' : ''}`}>Expense</button>
              <button onClick={() => setForm({...form, type:"income"})} className={`py-2 rounded-md border text-sm ${form.type==='income' ? 'bg-foreground text-background' : ''}`}>Income</button>
            </div>
            <div><Label className="text-xs">Amount (₹)</Label><Input data-testid="amount-input" type="number" value={form.amount} onChange={e=>setForm({...form, amount:e.target.value})}/></div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={form.category} onValueChange={v=>setForm({...form,category:v})}>
                <SelectTrigger data-testid="category-select"><SelectValue/></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Note</Label><Input data-testid="note-input" value={form.note} onChange={e=>setForm({...form, note:e.target.value})}/></div>
            <div><Label className="text-xs">Date</Label><Input data-testid="date-input" type="date" value={form.date} onChange={e=>setForm({...form, date:e.target.value})}/></div>
            <Button data-testid="save-expense" onClick={save} className="w-full">{editing ? "Update" : "Save"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
