// The projects management page: list, add, edit, delete (with confirmation).
import { useCallback, useEffect, useRef, useState } from "react";
import ProjectForm from "./ProjectForm";
import { fetchProjects, deleteProject } from "./projectService.js";
import { buildProjectArchive } from "./projectExport.js";
import "./ProjectManager.css";

export default function ProjectsManager() {
  const [view, setView] = useState("list"); // "list" | "form"
  const [editing, setEditing] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingProjectId, setExportingProjectId] = useState(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [gallery, setGallery] = useState(null);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const notify = useCallback((type, message) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, type, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setProjects(await fetchProjects());
    } catch (err) {
      console.error(err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openForm = (project = null) => { setEditing(project); setView("form"); window.scrollTo({ top: 0 }); };
  const backToList = () => { setView("list"); setEditing(null); };
  const handleSaved = () => { backToList(); load(); };

  const exportProjects = async () => {
    if (exporting || exportingProjectId || loading || loadError || projects.length === 0) return;

    setExporting(true);
    setExportProgress(0);
    try {
      const archive = await buildProjectArchive(projects, setExportProgress);
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = `mhf-projects-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("success", "Project export downloaded.");
    } catch (err) {
      console.error(err);
      notify("error", `Project export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  const exportProject = async (project) => {
    if (exporting || exportingProjectId) return;

    setExportingProjectId(project.id);
    setExportProgress(0);
    try {
      const archive = await buildProjectArchive([project], setExportProgress);
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      const safeTitle = project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "project";
      link.href = url;
      link.download = `${safeTitle}-${project.id}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("success", `Downloaded “${project.title}”.`);
    } catch (err) {
      console.error(err);
      notify("error", `Project download failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExportingProjectId(null);
      setExportProgress(0);
    }
  };

  useEffect(() => {
    if (!gallery) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setGallery(null);
      if (event.key === "ArrowRight") {
        setGallery((current) => current && ({
          ...current,
          index: (current.index + 1) % current.project.images.length,
        }));
      }
      if (event.key === "ArrowLeft") {
        setGallery((current) => current && ({
          ...current,
          index: (current.index - 1 + current.project.images.length) % current.project.images.length,
        }));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [gallery]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteProject(toDelete.id);
      setProjects((p) => p.filter((x) => x.id !== toDelete.id));
      notify("success", "Project deleted.");
      setToDelete(null);
    } catch (err) {
      console.error(err);
      notify("error", "Couldn't delete the project. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  const totalImages = projects.reduce((total, project) => total + (project.images?.length ?? 0), 0);
  const locationCount = new Set(projects.map((project) => project.location?.trim()).filter(Boolean)).size;

  return (
    <div className="pm-root pm-admin-root">
      <main className="pm-main">
        {view === "form" ? (
          <div className="pm-form-screen">
            <button className="pm-back-link" onClick={backToList}>
              <span aria-hidden="true">←</span> Back to all projects
            </button>
            <ProjectForm project={editing} onSaved={handleSaved} onCancel={backToList} notify={notify} />
          </div>
        ) : (
          <>
            <header className="pm-dashboard-header">
              <div className="pm-page-heading">
                <p className="pm-kicker">PROJECT MANAGEMENT</p>
                <h1>Project portfolio</h1>
                <p>Review submissions, manage project details, and keep your work organized.</p>
              </div>
              <div className="pm-dashboard-actions">
                <button
                  type="button"
                  className="pm-btn pm-btn-ghost"
                  onClick={exportProjects}
                  disabled={exporting || Boolean(exportingProjectId) || loading || loadError || projects.length === 0}
                >
                  {exporting ? `Preparing ZIP… ${exportProgress}%` : "Download all projects"}
                </button>
                <button className="pm-btn pm-btn-primary" onClick={() => openForm()}>
                  <span className="pm-btn-plus" aria-hidden="true">+</span>
                  Add project
                </button>
              </div>
            </header>

            {loading && (
              <div className="pm-stat-grid" aria-label="Loading project overview">
                {[1, 2, 3].map((item) => <div key={item} className="pm-stat-card pm-stat-skeleton" />)}
              </div>
            )}

            {loadError && !loading && (
              <div className="pm-state pm-state-error">
                <span className="pm-state-icon" aria-hidden="true">!</span>
                <h2>Projects could not be loaded</h2>
                <p>Check your connection and permissions, then try again.</p>
                <button className="pm-btn pm-btn-primary" onClick={load}>Try again</button>
              </div>
            )}

            {!loading && !loadError && projects.length > 0 && (
              <>
                <section className="pm-stat-grid" aria-label="Project overview">
                  <article className="pm-stat-card">
                    <span className="pm-stat-icon" aria-hidden="true">01</span>
                    <div><p>Total projects</p><strong>{projects.length.toLocaleString()}</strong></div>
                  </article>
                  <article className="pm-stat-card">
                    <span className="pm-stat-icon" aria-hidden="true">02</span>
                    <div><p>Project images</p><strong>{totalImages.toLocaleString()}</strong></div>
                  </article>
                  <article className="pm-stat-card">
                    <span className="pm-stat-icon" aria-hidden="true">03</span>
                    <div><p>Locations</p><strong>{locationCount.toLocaleString()}</strong></div>
                  </article>
                </section>

                <div className="pm-list-heading">
                  <div>
                    <h2>All projects</h2>
                    <p>{projects.length} {projects.length === 1 ? "project" : "projects"} in your portfolio</p>
                  </div>
                  <span className="pm-sort-label"><span aria-hidden="true">↓</span> Newest first</span>
                </div>

                <ul className="pm-list">
                  {projects.map((project, index) => {
                    const images = project.images ?? [];
                    const galleryColumns = Math.min(images.length, 4) || 1;

                    return (
                      <li key={project.id} className="pm-card">
                        {images.length > 0 ? (
                          <div className={`pm-card-gallery pm-card-gallery-${galleryColumns}`}>
                            {images.map((image, imageIndex) => (
                              <button
                                key={`${image}-${imageIndex}`}
                                type="button"
                                className="pm-gallery-thumb"
                                aria-label={`View image ${imageIndex + 1} of ${images.length} for ${project.title}`}
                                onClick={() => setGallery({ project, index: imageIndex })}
                              >
                                <img src={image} alt="" loading="lazy" />
                                <span>{String(imageIndex + 1).padStart(2, "0")}</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="pm-card-gallery pm-card-gallery-empty">
                            <span className="pm-no-image">No project photos</span>
                          </div>
                        )}
                        <div className="pm-card-body">
                          <div className="pm-card-topline">
                            <span className="pm-card-index">PROJECT {String(index + 1).padStart(2, "0")}</span>
                            {project.created_at && (
                              <time dateTime={project.created_at}>
                                {new Date(project.created_at).toLocaleDateString(undefined, {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                })}
                              </time>
                            )}
                          </div>
                          <h3>{project.title}</h3>
                          <p className="pm-card-description">{project.description}</p>
                          <p className="pm-meta">
                            <span>{project.location}</span>
                            <span className="pm-meta-divider" />
                            <span>{Number(project.area).toLocaleString()} m²</span>
                          </p>
                          <div className="pm-tags">
                            {(project.services ?? []).slice(0, 3).map((service) => <span key={service}>{service}</span>)}
                            {(project.services?.length ?? 0) > 3 && <span>+{project.services.length - 3}</span>}
                          </div>
                        </div>
                        <div className="pm-card-actions">
                          <button
                            className="pm-btn pm-btn-ghost pm-btn-sm"
                            onClick={() => exportProject(project)}
                            disabled={Boolean(exporting || exportingProjectId)}
                          >
                            {exportingProjectId === project.id ? `Preparing ${exportProgress}%` : "Download"}
                          </button>
                          <button className="pm-btn pm-btn-ghost pm-btn-sm" onClick={() => openForm(project)}>Edit details</button>
                          <button className="pm-btn pm-btn-danger pm-btn-sm" onClick={() => setToDelete(project)}>Delete</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {!loading && !loadError && projects.length === 0 && (
              <section className="pm-state pm-empty-state">
                <img className="pm-empty-mark" src="/mhf-logo-mark.png" alt="" />
                <p className="pm-kicker">YOUR PORTFOLIO STARTS HERE</p>
                <h2>No projects yet</h2>
                <p>Add your first finished project to begin building your portfolio.</p>
                <button className="pm-btn pm-btn-primary" onClick={() => openForm()}>
                  <span className="pm-btn-plus" aria-hidden="true">+</span>
                  Add your first project
                </button>
              </section>
            )}
          </>
        )}
      </main>

      {toDelete && (
        <div className="pm-overlay" onClick={() => !deleting && setToDelete(null)}>
          <div className="pm-dialog" role="dialog" aria-modal="true" aria-labelledby="pm-del-title" onClick={(e) => e.stopPropagation()}>
            <span className="pm-dialog-icon" aria-hidden="true">!</span>
            <p className="pm-kicker">PERMANENT ACTION</p>
            <h2 id="pm-del-title">Delete this project?</h2>
            <p>
              “{toDelete.title}” and all of its images will be permanently removed. This can't be undone.
            </p>
            <div className="pm-dialog-actions">
              <button className="pm-btn pm-btn-ghost" onClick={() => setToDelete(null)} disabled={deleting}>Keep project</button>
              <button className="pm-btn pm-btn-dangerfill" onClick={confirmDelete} disabled={deleting}>
                {deleting && <span className="pm-spinner" aria-hidden="true" />}
                {deleting ? "Deleting…" : "Delete project"}
              </button>
            </div>
          </div>
        </div>
      )}

      {gallery && (
        <div className="pm-gallery-overlay" onClick={() => setGallery(null)}>
          <section
            className="pm-gallery-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`${gallery.project.title} photo gallery`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="pm-gallery-header">
              <div>
                <p className="pm-kicker">PROJECT GALLERY</p>
                <h2>{gallery.project.title}</h2>
                <p className="pm-gallery-count">Image {gallery.index + 1} of {gallery.project.images.length}</p>
              </div>
              <button type="button" className="pm-gallery-close" onClick={() => setGallery(null)} aria-label="Close gallery">×</button>
            </header>
            <div className="pm-gallery-stage">
              {gallery.project.images.length > 1 && (
                <button
                  type="button"
                  className="pm-gallery-nav pm-gallery-prev"
                  onClick={() => setGallery((current) => ({
                    ...current,
                    index: (current.index - 1 + current.project.images.length) % current.project.images.length,
                  }))}
                  aria-label="Previous image"
                >
                  ‹
                </button>
              )}
              <img
                src={gallery.project.images[gallery.index]}
                alt={`${gallery.project.title}, image ${gallery.index + 1}`}
              />
              {gallery.project.images.length > 1 && (
                <button
                  type="button"
                  className="pm-gallery-nav pm-gallery-next"
                  onClick={() => setGallery((current) => ({
                    ...current,
                    index: (current.index + 1) % current.project.images.length,
                  }))}
                  aria-label="Next image"
                >
                  ›
                </button>
              )}
            </div>
            {gallery.project.images.length > 1 && (
              <div className="pm-gallery-filmstrip" aria-label="Choose project image">
                {gallery.project.images.map((image, imageIndex) => (
                  <button
                    type="button"
                    key={`${image}-${imageIndex}`}
                    className={gallery.index === imageIndex ? "is-selected" : ""}
                    onClick={() => setGallery({ ...gallery, index: imageIndex })}
                    aria-label={`Show image ${imageIndex + 1}`}
                    aria-current={gallery.index === imageIndex ? "true" : undefined}
                  >
                    <img src={image} alt="" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <div className="pm-toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`pm-toast pm-toast-${toast.type}`}>{toast.message}</div>
        ))}
      </div>
    </div>
  );
}
