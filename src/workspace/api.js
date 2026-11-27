export async function api(path, method = "GET", body) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(
      "El servidor local no está disponible. Inicia la aplicación con npm run dev.",
    );
  }
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(data.error || "No se pudo completar la operación."),
      { status: response.status },
    );
  return data;
}

export function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}
