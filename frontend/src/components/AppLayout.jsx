import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { LayoutDashboard, Wallet, Target, TrendingUp, BarChart3, Sparkles, Sun, Moon, LogOut, Receipt, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, id: "nav-dashboard" },
  { to: "/expenses", label: "Expenses", icon: Wallet, id: "nav-expenses" },
  { to: "/budgets", label: "Budgets", icon: Receipt, id: "nav-budgets" },
  { to: "/goals", label: "Savings Goals", icon: Target, id: "nav-goals" },
  { to: "/investments", label: "Investments", icon: TrendingUp, id: "nav-investments" },
  { to: "/analytics", label: "Analytics", icon: BarChart3, id: "nav-analytics" },
  { to: "/assistant", label: "AI Assistant", icon: Sparkles, id: "nav-assistant" },
];

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <aside className="hidden md:flex w-64 shrink-0 border-r border-border flex-col bg-card/30">
        <div className="px-6 py-7 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-foreground text-background flex items-center justify-center font-display font-bold">E</div>
          <div>
            <div className="font-display text-base font-semibold tracking-tight">ExpenseIQ</div>
            <div className="overline text-muted-foreground">AI Finance</div>
          </div>
        </div>
        <nav className="px-3 flex-1 space-y-1">
          {NAV.map(({ to, label, icon: Icon, id }) => (
            <NavLink
              key={to} to={to} data-testid={id}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all relative",
                  isActive
                    ? "bg-secondary text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-foreground rounded-r" />}
                  <Icon size={16} strokeWidth={1.5} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border p-3 space-y-1">
          <button data-testid="theme-toggle-btn" onClick={toggle} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/50">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
          <NavLink to="/settings" data-testid="nav-settings" className={({isActive}) => cn("flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm", isActive ? "bg-secondary" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50")}>
            <Settings size={16} />
            <span>Settings</span>
          </NavLink>
          <div className="flex items-center gap-3 px-3 py-2 mt-2">
            <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center overflow-hidden">
              {user?.picture ? <img src={user.picture} alt="" className="w-full h-full object-cover" /> : <span className="text-xs font-medium">{user?.name?.[0]?.toUpperCase()}</span>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium truncate">{user?.name}</div>
              <div className="text-[10px] text-muted-foreground truncate">{user?.email}</div>
            </div>
            <button data-testid="logout-btn" onClick={handleLogout} className="text-muted-foreground hover:text-foreground">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top nav */}
      <div className="md:hidden fixed top-0 inset-x-0 z-40 glass border-b">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-foreground text-background flex items-center justify-center font-display font-bold text-sm">E</div>
            <span className="font-display font-semibold">ExpenseIQ</span>
          </div>
          <button data-testid="theme-toggle-mobile" onClick={toggle} className="p-2 rounded-md hover:bg-secondary">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </div>

      <main className="flex-1 min-w-0 pt-14 md:pt-0 pb-24 md:pb-0">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass border-t flex">
        {NAV.slice(0, 5).map(({ to, label, icon: Icon, id }) => (
          <NavLink
            key={to} to={to} data-testid={`${id}-mobile`}
            className={({ isActive }) =>
              cn("flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-[10px]",
                isActive ? "text-foreground" : "text-muted-foreground")
            }
          >
            <Icon size={16} />
            <span className="truncate">{label.split(" ")[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
