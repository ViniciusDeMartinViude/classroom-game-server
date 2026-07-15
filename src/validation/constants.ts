/** Allowed static browser-asset extensions. Anything else is rejected during package validation. */
export const ALLOWED_EXTENSIONS = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".mp3",
  ".ogg",
  ".wav",
  ".woff",
  ".woff2",
  ".txt",
  ".md",
]);

/** Extensions that are always rejected even if somehow allow-listed, to guard against copy/paste mistakes. */
export const FORBIDDEN_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".ps1",
  ".psm1",
  ".sh",
  ".php",
  ".py",
  ".rb",
  ".pl",
  ".jar",
  ".com",
  ".msi",
  ".dll",
  ".so",
  ".asp",
  ".aspx",
  ".jsp",
  ".vbs",
  ".wsf",
  ".scr",
  ".zip",
  ".rar",
  ".7z",
  ".tar",
  ".gz",
  ".tgz",
  ".iso",
]);

export const FORBIDDEN_DIR_SEGMENTS = new Set(["node_modules", "__macosx"]);

export const MANIFEST_FILENAME = "game.json";
