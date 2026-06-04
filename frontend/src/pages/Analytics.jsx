import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { formatINR } from "@/lib/utils";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, Legend, LineChart, Line, CartesianGrid } from "recharts";

const COLORS = ["#0A0A0A", "#525252", "#A3A3A3", "#34C759", "#FFCC00", "#FF9500", "#FF3B30", "#0A84FF", "#7C3AED", "#06B6D4"];

export default function Analytics() {
  const [cats, setCats] = useState([]);
  const [trend, setTrend] = useState([]);
  const [monthly, setMonthly] = useState([]);

  useEffect(() => {
    (async () => {
      const [c, t, m] = await Promise.all([api.get("/analytics/categories"), api.get("/analytics/trend?days=30"), api.get("/analytics/monthly")]);
      setCats(c.data); setTrend(t.data); setMonthly(m.data);
    })();
  }, []);

  const total = cats.reduce((a, c) => a + c.amount, 0);

  const exportCSV = () => {
    const header = "category,amount\n";
    const rows = cats.map(c => `${c.category},${c.amount}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "expense_report.csv"; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto space-y-8" data-testid="analytics-page">
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="overline text-muted-foreground">Reports</div>
          <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Analytics</h1>
        </div>
        <button data-testid="export-csv-btn" onClick={exportCSV} className="inline-flex items-center h-9 px-3 rounded-md border text-sm hover:bg-secondary">Export CSV</button>
      </header>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="p-6 rounded-xl border bg-card lg:col-span-1">
          <div className="overline text-muted-foreground">Expense distribution</div>
          <div className="font-display text-xl mt-1">By category</div>
          {cats.length === 0 ? <div className="py-10 text-center text-sm text-muted-foreground">No data yet</div> : (
            <div className="h-60 mt-3">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={cats} dataKey="amount" nameKey="category" innerRadius={50} outerRadius={80} paddingAngle={2}>
                    {cats.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background:"hsl(var(--card))", border:"1px solid hsl(var(--border))", borderRadius:8, fontSize:12 }} formatter={(v) => formatINR(v)}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 text-xs text-muted-foreground">Total: {formatINR(total)}</div>
        </div>

        <div className="p-6 rounded-xl border bg-card lg:col-span-2">
          <div className="overline text-muted-foreground">Monthly trends</div>
          <div className="font-display text-xl mt-1">Income vs Expenses</div>
          {monthly.length === 0 ? <div className="py-10 text-center text-sm text-muted-foreground">No data yet</div> : (
            <div className="h-60 mt-3">
              <ResponsiveContainer>
                <BarChart data={monthly}>
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} axisLine={false} tickLine={false}/>
                  <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false}/>
                  <Tooltip contentStyle={{ background:"hsl(var(--card))", border:"1px solid hsl(var(--border))", borderRadius:8, fontSize:12 }} formatter={(v) => formatINR(v)}/>
                  <Legend wrapperStyle={{ fontSize: 11 }}/>
                  <Bar dataKey="income" fill="#34C759" radius={[4,4,0,0]} />
                  <Bar dataKey="expense" fill="currentColor" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border bg-card lg:col-span-3">
          <div className="overline text-muted-foreground">Daily spending · last 30 days</div>
          <div className="h-60 mt-3">
            <ResponsiveContainer>
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false}/>
                <XAxis dataKey="date" tickFormatter={d=>d.slice(5)} tick={{ fontSize: 10 }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} width={50}/>
                <Tooltip contentStyle={{ background:"hsl(var(--card))", border:"1px solid hsl(var(--border))", borderRadius:8, fontSize:12 }} formatter={(v) => formatINR(v)}/>
                <Line dataKey="amount" stroke="currentColor" strokeWidth={1.5} dot={false}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
