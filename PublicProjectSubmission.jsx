import { useCallback, useRef, useState } from "react";
import ProjectForm from "./ProjectForm.jsx";
import "./ProjectManager.css";

export default function PublicProjectSubmission() {
  const [submitted, setSubmitted] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const notify = useCallback((type, message) => {
    const id = ++toastId.current;
    setToasts((current) => [...current, { id, type, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4500);
  }, []);

  const submitAnother = () => {
    setSubmitted(false);
    setFormKey((key) => key + 1);
  };

  return (
    <div className="pm-root pm-public-page">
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
            <span className="pm-header-note">SHARE YOUR WORK</span>
            <a className="pm-btn pm-btn-ghost pm-btn-sm" href="/admin">Admin sign in</a>
          </div>
        </div>
      </header>

      <main className="pm-main pm-public-main">
        {submitted ? (
          <section className="pm-success-card" role="status">
            <span className="pm-success-icon" aria-hidden="true">✓</span>
            <p className="pm-kicker">SUBMISSION RECEIVED</p>
            <h1>Thank you for sharing your project.</h1>
            <p>Your project details and images have been added to the portfolio.</p>
            <button className="pm-btn pm-btn-primary" onClick={submitAnother}>
              Submit another project
            </button>
          </section>
        ) : (
          <div className="pm-public-form">
            <ProjectForm
              key={formKey}
              isPublicSubmission
              onSaved={() => setSubmitted(true)}
              notify={notify}
            />
          </div>
        )}
      </main>

      <div className="pm-toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`pm-toast pm-toast-${toast.type}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
