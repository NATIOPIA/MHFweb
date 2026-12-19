import { useEffect, useRef, useState } from "react";
import { createProject, updateProject } from "./projectService.js";
import "./ProjectManager.css";

export const SERVICE_OPTIONS = [
  "Gypsum & Ceilings",
  "Custom Furniture",
  "Plumbing & Water Lines",
  "Ceramic & Stone",
  "Paint & Electrical",
  "Aluminum & Metal Works",
];

const MAX_IMAGES = 8;
const MAX_SIZE_MB = 5;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;
const FORM_STEPS = [
  { label: "Project details", shortLabel: "Details" },
  { label: "Location & area", shortLabel: "Location" },
  { label: "Project photos", shortLabel: "Photos" },
  { label: "Review & submit", shortLabel: "Review" },
];

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

export default function ProjectForm({
  project,
  onSaved,
  onCancel,
  notify,
  isPublicSubmission = false,
}) {
  const isEdit = Boolean(project);
  const fileInput = useRef(null);

  const [title, setTitle] = useState(project?.title ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [services, setServices] = useState(project?.services ?? []);
  const [location, setLocation] = useState(project?.location ?? "");
  const [area, setArea] = useState(project?.area != null ? String(project.area) : "");
  const [items, setItems] = useState(
    (project?.images ?? []).map((url) => ({ id: uid(), url, preview: url }))
  );
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  // Revoke object URLs when leaving the form.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(
    () => () => itemsRef.current.forEach((i) => i.file && URL.revokeObjectURL(i.preview)),
    []
  );

  const full = items.length >= MAX_IMAGES;
  const validArea = area !== "" && Number.isFinite(Number(area)) && Number(area) > 0;
  const detailsComplete = Boolean(title.trim() && description.trim() && services.length > 0);
  const locationComplete = Boolean(location.trim() && validArea);
  const photosComplete = items.length > 0;
  const requiredFieldsComplete = detailsComplete && locationComplete && photosComplete;
  const currentStepComplete = step === 0
    ? detailsComplete
    : step === 1
      ? locationComplete
      : step === 2
        ? photosComplete
        : true;

  /* ---------- images ---------- */
  const addFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const remaining = MAX_IMAGES - items.length;
    if (remaining <= 0) {
      notify("error", `You can upload a maximum of ${MAX_IMAGES} images.`);
      return;
    }

    const valid = [];
    let badType = 0;
    let tooBig = 0;
    files.forEach((f) => {
      if (!ALLOWED_TYPES.includes(f.type) && !ALLOWED_EXT.test(f.name)) badType++;
      else if (f.size > MAX_SIZE_MB * 1024 * 1024) tooBig++;
      else valid.push(f);
    });

    if (badType) notify("error", `${badType} file(s) skipped. Use JPG, JPEG, PNG or WebP.`);
    if (tooBig) notify("error", `${tooBig} file(s) skipped. Each image must be under ${MAX_SIZE_MB} MB.`);
    if (valid.length > remaining) {
      notify("error", `Only ${remaining} more image(s) allowed. Extra files were skipped.`);
    }

    const accepted = valid.slice(0, remaining).map((file) => ({
      id: uid(),
      file,
      preview: URL.createObjectURL(file),
    }));
    if (accepted.length) {
      setItems((prev) => [...prev, ...accepted]);
      if (errors.images) setErrors((prev) => ({ ...prev, images: undefined }));
    }
  };

  const removeImage = (id) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.file) URL.revokeObjectURL(target.preview);
      return prev.filter((i) => i.id !== id);
    });
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (saving) return;
    addFiles(e.dataTransfer.files);
  };

  /* ---------- validation + submit ---------- */
  const validate = (stepToValidate = null) => {
    const next = {};
    if (stepToValidate === null || stepToValidate === 0) {
      if (!title.trim()) next.title = "Enter a project title.";
      if (!description.trim()) next.description = "Enter a project description.";
      if (services.length === 0) next.services = "Select at least one service provided.";
    }
    if (stepToValidate === null || stepToValidate === 1) {
      if (!location.trim()) next.location = "Enter the project location.";
      if (area === "") next.area = "Enter the project area.";
      else if (!Number.isFinite(Number(area)) || Number(area) <= 0)
        next.area = "Enter a number greater than 0.";
    }
    if (stepToValidate === null || stepToValidate === 2) {
      if (items.length === 0) next.images = "Upload at least one project photo.";
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const lastStep = FORM_STEPS.length - 1;
    const found = validate(step === lastStep ? null : step);
    setErrors(found);
    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      notify("error", "Please fill in the required fields.");
      const invalidStep = ["title", "description", "services"].includes(firstKey)
        ? 0
        : firstKey === "images"
          ? 2
          : 1;
      if (invalidStep !== step) setStep(invalidStep);
      window.setTimeout(() => document.getElementById(`pf-${firstKey}`)?.focus(), 0);
      return;
    }

    if (step < lastStep) {
      setStep((current) => current + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const data = {
      title: title.trim(),
      description: description.trim(),
      services,
      location: location.trim(),
      area: Number(area),
    };

    setSaving(true);
    setProgress(0);
    try {
      if (isEdit) {
        await updateProject(
          project.id,
          data,
          items.map((i) => (i.file ? { file: i.file } : { url: i.url })),
          project.images ?? [],
          setProgress
        );
      } else {
        await createProject(
          data,
          items.map((i) => i.file),
          setProgress
        );
      }
      notify("success", isEdit ? "Project updated." : "Project saved.");
      onSaved();
    } catch (err) {
      console.error(err);
      const denied = err?.code?.includes("permission-denied") || err?.code?.includes("unauthorized");
      notify(
        "error",
        denied
          ? isPublicSubmission
            ? "Public submissions aren't enabled yet. Ask the administrator to apply the database schema."
            : "You don't have permission to save projects. Sign in as an admin and try again."
          : "Couldn't save the project. Check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleService = (name) => {
    setServices((prev) => (prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]));
    if (errors.services) setErrors((prev) => ({ ...prev, services: undefined }));
  };

  const clearError = (key) => errors[key] && setErrors((p) => ({ ...p, [key]: undefined }));
  const stepCopy = [
    {
      title: "Tell us about the project",
      description: "Start with a clear title, a short description, and the services provided.",
    },
    {
      title: "Where was the work completed?",
      description: "Add the project location and approximate finished area.",
    },
    {
      title: "Show the finished work",
      description: "Upload at least one photo to show the quality and details of the project.",
    },
    {
      title: "Review your submission",
      description: "Check the details below. You can go back to any completed step before submitting.",
    },
  ];

  return (
    <form className="pm-form" onSubmit={handleSubmit} noValidate>
      <header className="pm-head pm-form-header">
        <p className="pm-kicker">{isPublicSubmission ? "PROJECT SUBMISSION" : "PROJECT WORKSPACE"}</p>
        <h1>{isPublicSubmission ? "Submit a project" : isEdit ? "Edit project" : "Add a project"}</h1>
        <p>{isPublicSubmission
          ? "Share the details and photos of your completed work. No account is needed."
          : "Complete each step, then review the details before saving."}</p>
      </header>

      <div className="pm-wizard-shell">
        <aside className="pm-wizard-sidebar">
          <p className="pm-wizard-sidebar-title">YOUR PROGRESS</p>
          <ol className="pm-step-list">
            {FORM_STEPS.map((item, index) => (
              <li key={item.label} className={`${index === step ? "is-current" : ""} ${index < step ? "is-complete" : ""}`}>
                <button
                  type="button"
                  onClick={() => index <= step && setStep(index)}
                  disabled={index > step || saving}
                  aria-current={index === step ? "step" : undefined}
                >
                  <span className="pm-step-marker">{index < step ? "✓" : index + 1}</span>
                  <span className="pm-step-label">
                    <small>STEP {String(index + 1).padStart(2, "0")}</small>
                    <strong>{item.label}</strong>
                    <em>{index < step ? "Complete" : index === step ? "In progress" : "Upcoming"}</em>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="pm-sidebar-help">
            <span className="pm-help-mark" aria-hidden="true">?</span>
            <div>
              <strong>Need a moment?</strong>
              <p>Your entries stay in place as you move between steps.</p>
            </div>
          </div>
        </aside>

        <div className="pm-wizard-main">
          <ol className="pm-stepper-top" aria-label="Project submission steps">
            {FORM_STEPS.map((item, index) => (
              <li key={item.label} className={`${index === step ? "is-current" : ""} ${index < step ? "is-complete" : ""}`}>
                <button
                  type="button"
                  onClick={() => index <= step && setStep(index)}
                  disabled={index > step || saving}
                  aria-current={index === step ? "step" : undefined}
                >
                  <span className="pm-stepper-marker">{index < step ? "✓" : index + 1}</span>
                  <span className="pm-stepper-label">
                    <small>STEP {String(index + 1).padStart(2, "0")}</small>
                    <strong>{item.shortLabel}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <section className="pm-wizard-card" aria-live="polite">
            <header className="pm-step-heading">
              <p className="pm-kicker">STEP {String(step + 1).padStart(2, "0")} OF {FORM_STEPS.length}</p>
              <h2>{stepCopy[step].title}</h2>
              <p>{stepCopy[step].description}</p>
            </header>

            {step === 0 && (
              <section className="pm-step-content">
                <div className="pm-field">
                  <label htmlFor="pf-title">Project title <span>Required</span></label>
                  <input
                    id="pf-title"
                    type="text"
                    value={title}
                    maxLength={120}
                    placeholder="e.g. Bole Apartment Interior Finishing"
                    aria-invalid={Boolean(errors.title)}
                    disabled={saving}
                    onChange={(e) => { setTitle(e.target.value); clearError("title"); }}
                  />
                  {errors.title && <span className="pm-error">{errors.title}</span>}
                </div>

                <div className="pm-field">
                  <label htmlFor="pf-description">Project description <span>Required</span></label>
                  <textarea
                    id="pf-description"
                    rows={5}
                    value={description}
                    placeholder="Describe the work completed, materials used, and the final result."
                    aria-invalid={Boolean(errors.description)}
                    disabled={saving}
                    onChange={(e) => { setDescription(e.target.value); clearError("description"); }}
                  />
                  {errors.description && <span className="pm-error">{errors.description}</span>}
                </div>

                <fieldset
                  id="pf-services"
                  tabIndex="-1"
                  className="pm-field pm-services"
                  disabled={saving}
                  aria-invalid={Boolean(errors.services)}
                  aria-describedby={errors.services ? "pf-services-error" : undefined}
                >
                  <legend>Services provided <span>Required · Select at least one</span></legend>
                  <div className="pm-service-grid">
                    {SERVICE_OPTIONS.map((name) => (
                      <label key={name} className={`pm-check ${services.includes(name) ? "is-on" : ""}`}>
                        <input
                          type="checkbox"
                          checked={services.includes(name)}
                          onChange={() => toggleService(name)}
                        />
                        <span>{name}</span>
                      </label>
                    ))}
                  </div>
                  {errors.services && <span id="pf-services-error" className="pm-error">{errors.services}</span>}
                </fieldset>
              </section>
            )}

            {step === 1 && (
              <section className="pm-step-content">
                <div className="pm-field">
                  <label htmlFor="pf-location">Project location <span>Required</span></label>
                  <input
                    id="pf-location"
                    type="text"
                    value={location}
                    placeholder="e.g. Bole, Addis Ababa"
                    aria-invalid={Boolean(errors.location)}
                    disabled={saving}
                    onChange={(e) => { setLocation(e.target.value); clearError("location"); }}
                  />
                  {errors.location && <span className="pm-error">{errors.location}</span>}
                </div>

                <div className="pm-field pm-area-field">
                  <label htmlFor="pf-area">Finished project area <span>Required</span></label>
                  <div className="pm-unit">
                    <input
                      id="pf-area"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={area}
                      placeholder="Enter the area"
                      aria-invalid={Boolean(errors.area)}
                      disabled={saving}
                      onChange={(e) => { setArea(e.target.value); clearError("area"); }}
                    />
                    <span>m²</span>
                  </div>
                  {errors.area && <span className="pm-error">{errors.area}</span>}
                  <small className="pm-field-hint">Use the approximate finished floor area in square metres.</small>
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="pm-step-content">
                <div className="pm-section-head">
                  <div>
                    <h3>Add project photos</h3>
                    <p>Photos help show the craftsmanship and finished details.</p>
                  </div>
                  <span className={`pm-count ${full ? "is-full" : ""}`} aria-live="polite">
                    {items.length} / {MAX_IMAGES}
                  </span>
                </div>

                <div
                  className={`pm-drop ${dragOver ? "is-over" : ""} ${full || saving ? "is-disabled" : ""}`}
                  id="pf-images"
                  role="button"
                  tabIndex={full || saving ? -1 : 0}
                  aria-disabled={full || saving}
                  aria-label="Upload project images"
                  aria-invalid={Boolean(errors.images)}
                  aria-describedby={errors.images ? "pf-images-error" : undefined}
                  onClick={() => !full && !saving && fileInput.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !full && !saving) {
                      e.preventDefault();
                      fileInput.current?.click();
                    }
                  }}
                  onDragOver={(e) => { e.preventDefault(); if (!saving) setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                >
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
                    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                  </svg>
                  <strong>{full ? "You've added the maximum number of photos" : "Drop photos here or browse files"}</strong>
                  <span>At least 1 required · JPG, PNG, or WebP · Up to {MAX_IMAGES} photos · {MAX_SIZE_MB} MB each</span>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    hidden
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
                  />
                </div>
                {errors.images && <span id="pf-images-error" className="pm-error">{errors.images}</span>}

                {items.length > 0 && (
                  <ul className="pm-previews">
                    {items.map((img, idx) => (
                      <li key={img.id}>
                        <img src={img.preview} alt={`Project photo ${idx + 1}`} />
                        {idx === 0 && <span className="pm-cover">Cover photo</span>}
                        <button
                          type="button"
                          className="pm-remove"
                          aria-label={`Remove photo ${idx + 1}`}
                          disabled={saving}
                          onClick={() => removeImage(img.id)}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {step === 3 && (
              <section className="pm-step-content pm-review-content">
                <div className="pm-review-block">
                  <header className="pm-review-heading">
                    <h3>Project details</h3>
                    <button type="button" onClick={() => setStep(0)} disabled={saving}>Edit</button>
                  </header>
                  <dl className="pm-review-details">
                    <div><dt>Project title</dt><dd>{title}</dd></div>
                    <div><dt>Description</dt><dd>{description}</dd></div>
                    <div><dt>Services</dt><dd>{services.length ? services.join(", ") : "No services selected"}</dd></div>
                  </dl>
                </div>

                <div className="pm-review-block">
                  <header className="pm-review-heading">
                    <h3>Location & area</h3>
                    <button type="button" onClick={() => setStep(1)} disabled={saving}>Edit</button>
                  </header>
                  <dl className="pm-review-details">
                    <div><dt>Location</dt><dd>{location}</dd></div>
                    <div><dt>Project area</dt><dd>{Number(area).toLocaleString()} m²</dd></div>
                  </dl>
                </div>

                <div className="pm-review-block">
                  <header className="pm-review-heading">
                    <h3>Project photos</h3>
                    <button type="button" onClick={() => setStep(2)} disabled={saving}>Edit</button>
                  </header>
                  {items.length > 0 ? (
                    <div className="pm-review-photos">
                      {items.map((item, index) => (
                        <img key={item.id} src={item.preview} alt={`Review project photo ${index + 1}`} />
                      ))}
                    </div>
                  ) : (
                    <p className="pm-no-photos">No photos added yet. Go back to upload at least one before submitting.</p>
                  )}
                </div>
              </section>
            )}

            <footer className="pm-wizard-actions">
              {saving && (
                <div className="pm-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${progress}%` }} />
                </div>
              )}
              <div className="pm-wizard-actions-left">
                {step > 0 ? (
                  <button
                    type="button"
                    className="pm-btn pm-btn-ghost"
                    onClick={() => setStep((current) => current - 1)}
                    disabled={saving}
                  >
                    Back
                  </button>
                ) : !isPublicSubmission ? (
                  <button type="button" className="pm-btn pm-btn-ghost" onClick={onCancel} disabled={saving}>
                    Cancel
                  </button>
                ) : null}
                {!currentStepComplete && step < FORM_STEPS.length - 1 && (
                  <span className="pm-required-note" role="status">
                    {step === 2 ? "Upload at least one photo to continue." : "Complete required fields to continue."}
                  </span>
                )}
              </div>
              <button
                type="submit"
                className="pm-btn pm-btn-primary"
                disabled={saving || (step < FORM_STEPS.length - 1 ? !currentStepComplete : !requiredFieldsComplete)}
              >
                {saving && <span className="pm-spinner" aria-hidden="true" />}
                {saving
                  ? (items.some((i) => i.file) ? `Saving… ${progress}%` : "Saving…")
                  : step < FORM_STEPS.length - 1
                    ? <>Continue <span aria-hidden="true">→</span></>
                    : isPublicSubmission ? "Submit project" : isEdit ? "Save changes" : "Save project"}
              </button>
            </footer>
          </section>
        </div>
      </div>
    </form>
  );
}
