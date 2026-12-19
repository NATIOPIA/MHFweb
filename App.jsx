import AdminGate from "./AdminGate.jsx";
import ProjectsManager from "./ProjectsManager.jsx";
import PublicProjectSubmission from "./PublicProjectSubmission.jsx";
import { hasSupabaseConfig } from "./supabase.js";

export default function App() {
  if (!hasSupabaseConfig) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <p className="setup-eyebrow">MHF project manager</p>
          <h1>Connect your Supabase project</h1>
          <p>
            Add your Supabase project URL and publishable key to <code>.env.local</code>,
            then restart the development server.
          </p>
          <ol>
            <li>Copy <code>.env.example</code> to <code>.env.local</code>.</li>
            <li>Fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (use your publishable key for this value).</li>
            <li>Run <code>schema.sql</code> in the Supabase SQL Editor.</li>
            <li>Create an Auth user, then add its ID to <code>project_admins</code>.</li>
          </ol>
          <p className="setup-note">
            These values are required for sign-in and project storage. The publishable key is intended
            for browser use; keep database access protected by the included row-level security policies.
          </p>
        </section>
      </main>
    );
  }

  const isAdminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";

  return isAdminRoute
    ? <AdminGate><ProjectsManager /></AdminGate>
    : <PublicProjectSubmission />;
}
