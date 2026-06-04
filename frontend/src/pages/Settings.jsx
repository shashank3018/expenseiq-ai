import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export default function Settings() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="p-6 md:p-10 max-w-3xl mx-auto space-y-6" data-testid="settings-page">
      <header>
        <div className="overline text-muted-foreground">Profile</div>
        <h1 className="font-display text-4xl tracking-tight font-semibold mt-1">Settings</h1>
      </header>
      <div className="p-6 rounded-xl border bg-card space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center overflow-hidden">
            {user?.picture ? <img src={user.picture} alt="" className="w-full h-full object-cover"/> : <span className="text-lg">{user?.name?.[0]}</span>}
          </div>
          <div>
            <div className="font-display text-xl">{user?.name}</div>
            <div className="text-xs text-muted-foreground">{user?.email}</div>
          </div>
        </div>
      </div>
      <div className="p-6 rounded-xl border bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium text-sm">Dark mode</div>
            <div className="text-xs text-muted-foreground">Switch theme appearance</div>
          </div>
          <Switch data-testid="settings-dark-switch" checked={theme==='dark'} onCheckedChange={toggle}/>
        </div>
      </div>
      <Button data-testid="settings-logout" variant="outline" onClick={logout}>Sign out</Button>
    </div>
  );
}
