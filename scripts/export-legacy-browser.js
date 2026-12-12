// Run this snippet in the OLD site's browser console (not in Node).
// It exports text data only. Existing audio can be recovered by the new app
// only when the old IndexedDB is accessible from the same browser origin.
(() => {
  const raw = localStorage.getItem("soyle-oqy-v1");
  if (!raw) throw new Error("Old soyle-oqy-v1 data not found on this origin");
  const minuteResults = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith("soyle") && key.includes("minute"))
      try {
        const value = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(value)) minuteResults.push(...value);
      } catch {}
  }
  const payload = {
    db: JSON.parse(raw),
    minuteResults,
    monitorReal: JSON.parse(
      localStorage.getItem("soyle-monitor-real-v1") || "{}",
    ),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "soyle-legacy.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
})();
