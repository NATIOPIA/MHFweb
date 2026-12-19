// Supabase version: Postgres table `projects` + Storage bucket `project-images`.
// ADJUST THIS IMPORT if your project already has a Supabase client file.
import { supabase } from "./supabase.js";

const TABLE = "projects";
const BUCKET = "project-images";
const PROJECTS_PAGE_SIZE = 500;

const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

const MIME_BY_EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const typeOf = (file) =>
  file.type || MIME_BY_EXT[file.name.split(".").pop().toLowerCase()] || "application/octet-stream";

/** Mark permission errors so the form can show a clear message. */
function fail(err) {
  const text = `${err?.message ?? ""} ${err?.statusCode ?? ""} ${err?.code ?? ""}`;
  if (/row-level security|not authorized|unauthorized|permission|403|42501/i.test(text)) {
    err.code = "permission-denied";
  }
  throw err;
}

const pathFromUrl = (url) => {
  const marker = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
};

const removePaths = async (paths) => {
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
};

/** Upload files into {projectId}/ and return { urls, paths }. Rolls back on failure. */
async function uploadImages(projectId, files, onProgress) {
  const total = files.length || 1;
  let done = 0;
  const paths = [];

  const results = await Promise.allSettled(
    files.map(async (file, i) => {
      const path = `${projectId}/${Date.now()}-${i}-${safeName(file.name)}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType: typeOf(file),
        cacheControl: "31536000",
        upsert: false,
      });
      if (error) throw error;
      paths.push(path);
      done += 1;
      if (onProgress) onProgress(Math.round((done / total) * 100));
      return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    })
  );

  const failed = results.find((r) => r.status === "rejected");
  if (failed) {
    await removePaths(paths);
    fail(failed.reason);
  }
  return { urls: results.map((r) => r.value), paths };
}

export async function fetchProjects() {
  const projects = [];

  for (let from = 0; ; from += PROJECTS_PAGE_SIZE) {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PROJECTS_PAGE_SIZE - 1);
    if (error) fail(error);

    projects.push(...data);
    if (data.length < PROJECTS_PAGE_SIZE) return projects;
  }
}

/** Create a project. Images are stored in their own folder: project-images/{projectId}/ */
export async function createProject(data, files, onProgress) {
  const id = crypto.randomUUID();
  const { urls, paths } = await uploadImages(id, files, onProgress);

  const { error } = await supabase.from(TABLE).insert({
    id,
    title: data.title,
    description: data.description,
    services: data.services,
    location: data.location,
    area: data.area,
    images: urls,
  });
  if (error) {
    await removePaths(paths);
    fail(error);
  }
  return id;
}

/**
 * Update a project.
 * items: ordered list of { url } (kept) or { file } (new upload).
 * originalUrls: the project's images before editing (to find removed ones).
 */
export async function updateProject(id, data, items, originalUrls, onProgress) {
  const newFiles = items.filter((i) => i.file).map((i) => i.file);
  const { urls: newUrls, paths } = await uploadImages(id, newFiles, onProgress);

  let n = 0;
  const finalUrls = items.map((i) => (i.file ? newUrls[n++] : i.url));

  const { data: rows, error } = await supabase
    .from(TABLE)
    .update({
      title: data.title,
      description: data.description,
      services: data.services,
      location: data.location,
      area: data.area,
      images: finalUrls,
    })
    .eq("id", id)
    .select("id");

  if (error || !rows?.length) {
    await removePaths(paths);
    fail(error ?? new Error("Update was blocked. Sign in as an admin."));
  }

  // Only after the row is saved, remove the images the admin deleted.
  const removed = originalUrls
    .filter((u) => !finalUrls.includes(u))
    .map(pathFromUrl)
    .filter(Boolean);
  await removePaths(removed);
}

/** Delete the project row first, then its image folder. */
export async function deleteProject(id) {
  const { data: rows, error } = await supabase.from(TABLE).delete().eq("id", id).select("id");
  if (error || !rows?.length) fail(error ?? new Error("Delete was blocked. Sign in as an admin."));

  const { data: files } = await supabase.storage.from(BUCKET).list(id, { limit: 100 });
  if (files?.length) await removePaths(files.map((f) => `${id}/${f.name}`));
}
