import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";
import { Plus, X, Search, TrendingUp, TrendingDown } from "lucide-react";

export default function Investments() {
  const [watchlist, setWatchlist] = useState([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [sip, setSip] = useState({ monthly: 5000, years: 10, rate: 12 });

  const loadList = async () => { const r = await api.get("/watchlist"); setWatchlist(r.data); };
  useEffect(() => { loadList(); }, []);

  const search = async () => {
    if (!q) return;
    const r = await api.get(`/stocks/search?q=${encodeURIComponent(q)}`);
    setResults(r.data);
  };

  const add = async (sym) => {
    try { await api.post("/watchlist", { symbol: sym }); toast.success(`${sym} added`); loadList(); } catch { toast.error("Failed"); }
  };
  const remove = async (sym) => { await api.delete(`/watchlist/${sym}`); loadList(); };

  const view = async (sym) => {
    setSelected(sym);
    const r = await api.get(`/stocks/history/${sym}?days=30`);
    setHistory(r.data);
  };

  const sipFv = (() => {
    const n = sip.years * 12, r = sip.rate / 12 / 100;
    return sip.monthly * (((Math.pow(1 + r, n) - 1) / r) * (1 + r));
  })();

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto space-y-8" data-testid="investments-page">
      <header>
        <div className="overline text-muted-foreground">Markets</div>
        <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Investments</h1>
      </header>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-6 rounded-xl border bg-card space-y-4">
          <div className="flex gap-2">
            <Input data-testid="stock-search-input" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e => e.key==='Enter' && search()} placeholder="Search RELIANCE, AAPL, TSLA…" />
            <Button data-testid="stock-search-btn" onClick={search} variant="outline"><Search size={14}/></Button>
          </div>
          {results.length > 0 && (
            <div className="border rounded-lg divide-y" data-testid="search-results">
              {results.map(r => (
                <div key={r.symbol} className="px-4 py-2.5 flex items-center justify-between hover:bg-secondary/40">
                  <div>
                    <div className="text-sm font-medium">{r.symbol} <span className="text-xs text-muted-foreground">· {r.exchange}</span></div>
                    <div className="text-xs text-muted-foreground">{r.name}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="tabular-nums font-mono text-sm">{r.price}</div>
                      <div className={`text-xs flex items-center gap-1 ${r.change>=0?'text-green-500':'text-red-500'}`}>
                        {r.change>=0?<TrendingUp size={11}/>:<TrendingDown size={11}/>} {r.change_pct}%
                      </div>
                    </div>
                    <Button data-testid={`add-${r.symbol}`} size="sm" variant="outline" onClick={()=>add(r.symbol)}><Plus size={14}/></Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="overline text-muted-foreground mb-3">Your watchlist</div>
            {watchlist.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">Search and add stocks to your watchlist.</div>
            ) : (
              <ul className="divide-y border rounded-lg" data-testid="watchlist">
                {watchlist.map(w => (
                  <li key={w.symbol} className="px-4 py-3 flex items-center justify-between hover:bg-secondary/40 cursor-pointer" onClick={()=>view(w.symbol)}>
                    <div>
                      <div className="text-sm font-medium">{w.symbol}</div>
                      <div className="text-xs text-muted-foreground">{w.name}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="tabular-nums font-mono text-sm">{w.price}</div>
                        <div className={`text-xs ${w.change>=0?'text-green-500':'text-red-500'}`}>{w.change_pct >= 0 ? '+' : ''}{w.change_pct}%</div>
                      </div>
                      <button data-testid={`remove-${w.symbol}`} onClick={(e)=>{e.stopPropagation(); remove(w.symbol);}} className="text-muted-foreground hover:text-red-500"><X size={14}/></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected && (
            <div className="p-4 rounded-lg border bg-secondary/20">
              <div className="overline text-muted-foreground">{selected} · 30 day trend</div>
              <div className="h-48 mt-2">
                <ResponsiveContainer>
                  <LineChart data={history}>
                    <XAxis dataKey="date" tickFormatter={d=>d.slice(5)} tick={{ fontSize: 10 }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} width={50} domain={['auto','auto']}/>
                    <Tooltip contentStyle={{ background:"hsl(var(--card))", border:"1px solid hsl(var(--border))", borderRadius:8, fontSize: 12 }}/>
                    <Line dataKey="price" stroke="currentColor" strokeWidth={1.5} dot={false}/>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border bg-card space-y-4 ai-glow">
          <div>
            <div className="overline text-muted-foreground">SIP Calculator</div>
            <p className="text-xs text-muted-foreground mt-1">Project your monthly investment future value.</p>
          </div>
          <div className="space-y-3">
            <div><label className="text-xs">Monthly (₹)</label><Input data-testid="sip-monthly" type="number" value={sip.monthly} onChange={e=>setSip({...sip, monthly: parseFloat(e.target.value)||0})}/></div>
            <div><label className="text-xs">Years</label><Input data-testid="sip-years" type="number" value={sip.years} onChange={e=>setSip({...sip, years: parseFloat(e.target.value)||0})}/></div>
            <div><label className="text-xs">Expected return %</label><Input data-testid="sip-rate" type="number" value={sip.rate} onChange={e=>setSip({...sip, rate: parseFloat(e.target.value)||0})}/></div>
          </div>
          <div className="pt-2 border-t">
            <div className="overline text-muted-foreground">Projected value</div>
            <div className="font-display text-3xl tabular-nums mt-1" data-testid="sip-result">{formatINR(Math.round(sipFv))}</div>
            <div className="text-xs text-muted-foreground mt-1">Invested: {formatINR(sip.monthly * sip.years * 12)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
