import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally { setLoading(false); }
  };

  const handleGoogle = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-black text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: `url(https://images.unsplash.com/photo-1637946175559-22c4fe13fc54?crop=entropy&cs=srgb&fm=jpg&w=1600&q=70)`, backgroundSize: "cover", backgroundPosition: "center" }} />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-black flex items-center justify-center font-display font-bold text-lg">E</div>
            <span className="font-display text-xl font-semibold tracking-tight">ExpenseIQ AI</span>
          </div>
        </div>
        <div className="relative space-y-6 max-w-md">
          <h1 className="font-display text-5xl font-semibold tracking-tighter leading-[1.05]">
            Your money, <br/>understood by AI.
          </h1>
          <p className="text-white/70 text-sm leading-relaxed">
            Track expenses, set smart budgets, predict overspending and get personalized financial insights — all in one calm, premium dashboard.
          </p>
          <div className="flex items-center gap-2 text-white/60 text-xs">
            <Sparkles size={14} /> Powered by GPT-5.2
          </div>
        </div>
        <div className="relative overline text-white/40">Premium fintech, reimagined</div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <form onSubmit={handle} className="w-full max-w-sm space-y-6" data-testid="login-form">
          <div className="space-y-2">
            <div className="overline text-muted-foreground">Sign in</div>
            <h2 className="font-display text-3xl tracking-tight font-semibold">Welcome back</h2>
            <p className="text-sm text-muted-foreground">Enter your credentials to access your dashboard</p>
          </div>

          <Button type="button" variant="outline" data-testid="google-login-btn" onClick={handleGoogle} className="w-full h-11">
            <svg className="mr-2" width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            Continue with Google
          </Button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs">Email</Label>
              <Input id="email" data-testid="email-input" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" className="h-11" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs">Password</Label>
              <Input id="password" data-testid="password-input" type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" className="h-11" />
            </div>
          </div>

          <Button data-testid="login-submit-btn" type="submit" disabled={loading} className="w-full h-11">
            {loading ? "Signing in..." : "Sign in"}
          </Button>

          <p className="text-sm text-center text-muted-foreground">
            New here? <Link data-testid="signup-link" to="/signup" className="text-foreground underline underline-offset-4 hover:no-underline">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
