/** JSON файл татах — нэг эх сурвалж (Backup panel, guest banner). */
export function downloadJson(filename: string, text: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined") return false;
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export function backupFilename(now = new Date()): string {
  return `nihongo-dojo-${now.toISOString().slice(0, 10)}.json`;
}
