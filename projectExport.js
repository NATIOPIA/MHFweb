const csvValue = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

const safePathSegment = (value) =>
  String(value ?? "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim()
    .slice(0, 100) || "project";

const toCsv = (projects) => {
  const columns = [
    ["id", (project) => project.id],
    ["title", (project) => project.title],
    ["description", (project) => project.description],
    ["services", (project) => JSON.stringify(project.services ?? [])],
    ["location", (project) => project.location],
    ["area", (project) => project.area],
    ["images", (project) => JSON.stringify(project.images ?? [])],
    ["created_at", (project) => project.created_at],
    ["updated_at", (project) => project.updated_at],
  ];

  return [
    columns.map(([name]) => csvValue(name)).join(","),
    ...projects.map((project) =>
      columns.map(([, getValue]) => csvValue(getValue(project))).join(",")
    ),
  ].join("\r\n");
};

export async function buildProjectArchive(projects, onProgress = () => {}) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("projects.csv", `\uFEFF${toCsv(projects)}`);

  const images = projects.flatMap((project, projectIndex) =>
    (project.images ?? []).map((url, imageIndex) => ({
      project,
      projectIndex,
      imageIndex,
      url,
    }))
  );

  for (let index = 0; index < images.length; index += 1) {
    const { project, projectIndex, imageIndex, url } = images[index];
    let response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new Error(
        `Could not download image ${imageIndex + 1} for "${project.title}": ${error.message}`
      );
    }

    if (!response.ok) {
      throw new Error(
        `Could not download image ${imageIndex + 1} for "${project.title}" (${response.status}).`
      );
    }

    const urlPath = new URL(url).pathname;
    const originalName = decodeURIComponent(urlPath.split("/").pop() || `image-${imageIndex + 1}`);
    const folder = `projects/${safePathSegment(project.title)}-${safePathSegment(project.id || projectIndex + 1)}`;
    const fileName = safePathSegment(originalName);
    zip.file(`${folder}/${String(imageIndex + 1).padStart(2, "0")}-${fileName}`, await response.arrayBuffer());
    onProgress(Math.round(((index + 1) / Math.max(images.length, 1)) * 80));
  }

  if (!images.length) onProgress(80);

  return zip.generateAsync(
    { type: "blob", compression: "DEFLATE" },
    (metadata) => onProgress(80 + Math.round(metadata.percent * 0.2))
  );
}
