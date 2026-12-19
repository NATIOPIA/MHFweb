// Shows a sign-in form until the admin is logged in with Supabase Auth.
// If your site already has an admin login that uses Supabase Auth, skip this file.
import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";
import "./ProjectManager.css";

export default function AdminGate({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [isAdmin, setIsAdmin] = useState(undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [accessError, setAccessError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError("Couldn't check your sign-in status. Reload the page and try again.");
      setSession(data.session ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user?.id) {
      setIsAdmin(false);
      return;
    }

    let active = true;
    setIsAdmin(undefined);
    setAccessError("");
    supabase.rpc("is_project_admin").then(({ data, error: rpcError }) => {
      if (!active) return;
      setIsAdmin(!rpcError && data === true);
      if (rpcError) setAccessError("Admin access could not be verified. Run the latest schema.sql in Supabase.");
      else if (data !== true) setAccessError("This account isn't authorized to access the admin dashboard.");
    });

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  const signIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) setError("Wrong email or password.");
    } catch (err) {
      console.error(err);
      setError("Couldn't sign in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setAccessError("Couldn't sign out. Try again.");
  };

  if (session === undefined || (session && isAdmin === undefined)) {
    return (
      <div className="pm-root pm-auth-page">
        <header className="pm-site-header">
          <div className="pm-header-inner">
            <a className="pm-brand" href="/" aria-label="Modern Home Finishing home">
              <img className="pm-brand-mark" src="/mhf-logo-mark.png" alt="" />
              <span className="pm-brand-copy">
                <strong>Modern Home Finishing</strong>
                <small>PROJECT PORTAL</small>
              </span>
            </a>
          </div>
        </header>
        <main className="pm-main pm-auth-main">
          <section className="pm-loading-card" role="status">
            <span className="pm-spinner pm-spinner-dark" aria-hidden="true" />
            <div>
              <h1>Verifying your access</h1>
              <p>Securely checking your administrator account.</p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="pm-root pm-auth-page">
        <header className="pm-site-header">
          <div className="pm-header-inner">
            <a className="pm-brand" href="/" aria-label="Modern Home Finishing home">
              <img className="pm-brand-mark" src="/mhf-logo-mark.png" alt="" />
              <span className="pm-brand-copy">
                <strong>Modern Home Finishing</strong>
                <small>PROJECT PORTAL</small>
              </span>
            </a>
            <a className="pm-btn pm-btn-ghost pm-btn-sm" href="/">Visit submission page</a>
          </div>
        </header>

        <main className="pm-main pm-auth-main">
          <section className="pm-login-layout">
            <div className="pm-login-story">
              <span className="pm-kicker">ADMINISTRATOR WORKSPACE</span>
              <h1>Good work deserves a well-managed home.</h1>
              <p>Sign in to review submissions, keep project details current, and manage your portfolio.</p>
              <div className="pm-login-points">
                <div><span>01</span><p>Review every project in one place</p></div>
                <div><span>02</span><p>Keep images and project details organized</p></div>
                <div><span>03</span><p>Export your complete project archive</p></div>
              </div>
            </div>

            <form className="pm-form pm-login" onSubmit={signIn}>
              <section className="pm-section pm-login-card">
                <img className="pm-login-mark" src="/mhf-logo-mark.png" alt="" />
                <p className="pm-kicker">WELCOME BACK</p>
                <h2>Admin sign in</h2>
                <p className="pm-login-intro">Use your administrator account to continue.</p>
                <div className="pm-field">
                  <label htmlFor="al-email">Email address</label>
                  <input id="al-email" type="email" autoComplete="username" required
                         placeholder="you@company.com"
                         value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="pm-field">
                  <label htmlFor="al-password">Password</label>
                  <input id="al-password" type="password" autoComplete="current-password" required
                         placeholder="Enter your password"
                         value={password} onChange={(e) => setPassword(e.target.value)} />
                  {error && <span className="pm-error" role="alert">{error}</span>}
                </div>
                <button className="pm-btn pm-btn-primary pm-login-submit" type="submit" disabled={busy}>
                  {busy && <span className="pm-spinner" aria-hidden="true" />}
                  {busy ? "Signing in…" : "Sign in to dashboard"}
                </button>
                <p className="pm-login-secure">Your account is protected by Supabase authentication.</p>
              </section>
            </form>
          </section>
        </main>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="pm-root pm-auth-page">
        <header className="pm-site-header">
          <div className="pm-header-inner">
            <a className="pm-brand" href="/" aria-label="Modern Home Finishing home">
              <img className="pm-brand-mark" src="/mhf-logo-mark.png" alt="" />
              <span className="pm-brand-copy">
                <strong>Modern Home Finishing</strong>
                <small>PROJECT PORTAL</small>
              </span>
            </a>
          </div>
        </header>
        <main className="pm-main pm-auth-main">
          <section className="pm-access-card">
            <span className="pm-access-icon" aria-hidden="true">!</span>
            <p className="pm-kicker">ACCESS RESTRICTED</p>
            <h1>Administrator access required</h1>
            <p>{accessError || "This account isn't authorized to access the admin dashboard."}</p>
            <div className="pm-access-actions">
              <button className="pm-btn pm-btn-primary" onClick={signOut}>Sign out</button>
              <a className="pm-btn pm-btn-ghost" href="/">Back to submission page</a>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <>
      <header className="pm-site-header">
        <div className="pm-header-inner">
          <a className="pm-brand" href="/" aria-label="Modern Home Finishing home">
            <img className="pm-brand-mark" src="/mhf-logo-mark.png" alt="" />
            <span className="pm-brand-copy">
              <strong>Modern Home Finishing</strong>
              <small>PROJECT PORTAL</small>
            </span>
          </a>
          <div className="pm-header-actions">
            <div className="pm-account">
              <span className="pm-avatar">{session.user.email?.slice(0, 1).toUpperCase() ?? "A"}</span>
              <span className="pm-account-copy">
                <strong>{session.user.email ?? "Administrator"}</strong>
                <small>Administrator</small>
              </span>
            </div>
            <a className="pm-btn pm-btn-ghost pm-btn-sm" href="/">
              <span className="pm-desktop-label">Public page</span>
              <span className="pm-mobile-label">Site</span>
            </a>
            <button className="pm-btn pm-btn-quiet pm-btn-sm" onClick={signOut}>
              <span className="pm-desktop-label">Sign out</span>
              <span className="pm-mobile-label">Exit</span>
            </button>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
