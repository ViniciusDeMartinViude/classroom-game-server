import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";
import { ALLOWED_EXTENSIONS, FORBIDDEN_DIR_SEGMENTS, FORBIDDEN_EXTENSIONS, MANIFEST_FILENAME } from "./constants.js";
import { gameManifestSchema, type GameManifest } from "./manifestSchema.js";
import { sha256Buffer } from "../utilities/crypto.js";

export interface ValidationLimits {
  maxUploadBytes: number;
  maxExtractedBytes: number;
  maxFilesPerGame: number;
}

export interface ValidationIssue {
  code: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  manifest?: GameManifest;
  archiveHash?: string;
  fileCount?: number;
  totalBytes?: number;
}

const UNIX_SYMLINK_MODE = 0xa000;

function isSymlinkEntry(entry: AdmZip.IZipEntry): boolean {
  // The external attributes field stores the unix file mode in its high 16 bits
  // when the archive was produced on a unix-like system (or crafted to spoof one).
  const attr = (entry.header as unknown as { attr?: number }).attr ?? 0;
  const unixMode = (attr >>> 16) & 0xf000;
  return unixMode === UNIX_SYMLINK_MODE;
}

function normalizeEntryName(name: string): string {
  return name.replace(/\\/g, "/");
}

export function validateGamePackage(
  zipBuffer: Buffer,
  limits: ValidationLimits,
  expectedSlug?: string,
): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (zipBuffer.length > limits.maxUploadBytes) {
    errors.push({
      code: "PACKAGE_TOO_LARGE",
      message: `Package exceeds the ${Math.round(limits.maxUploadBytes / (1024 * 1024))} MB upload limit.`,
    });
    return { valid: false, errors, warnings };
  }

  let zip: AdmZip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    errors.push({ code: "INVALID_ARCHIVE", message: "The uploaded file is not a valid zip archive." });
    return { valid: false, errors, warnings };
  }

  const allEntries = zip.getEntries();
  const entries = allEntries.filter((e) => !e.isDirectory);

  if (entries.length === 0) {
    errors.push({ code: "EMPTY_PACKAGE", message: "The package contains no files." });
    return { valid: false, errors, warnings };
  }
  if (entries.length > limits.maxFilesPerGame) {
    errors.push({
      code: "TOO_MANY_FILES",
      message: `Package contains ${entries.length} files, exceeding the limit of ${limits.maxFilesPerGame}.`,
    });
  }

  let totalBytes = 0;
  for (const entry of entries) {
    const name = normalizeEntryName(entry.entryName);

    if (path.isAbsolute(name) || /^[a-zA-Z]:/.test(name) || name.startsWith("/")) {
      errors.push({ code: "ABSOLUTE_PATH", message: `Absolute paths are not allowed: ${name}` });
      continue;
    }
    const segments = name.split("/").filter(Boolean);
    if (segments.includes("..")) {
      errors.push({ code: "PATH_TRAVERSAL", message: `Path traversal is not allowed: ${name}` });
      continue;
    }
    if (segments.some((s) => FORBIDDEN_DIR_SEGMENTS.has(s.toLowerCase()))) {
      errors.push({ code: "FORBIDDEN_DIRECTORY", message: `Forbidden directory in package: ${name}` });
      continue;
    }
    if (segments.some((s) => s.startsWith("."))) {
      errors.push({ code: "HIDDEN_FILE", message: `Hidden or credential files are not allowed: ${name}` });
      continue;
    }
    if (isSymlinkEntry(entry)) {
      errors.push({ code: "SYMLINK_REJECTED", message: `Symbolic links are not allowed: ${name}` });
      continue;
    }

    const ext = path.extname(name).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      errors.push({ code: "FORBIDDEN_EXTENSION", message: `File type not allowed: ${name}` });
      continue;
    }
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      errors.push({ code: "UNAPPROVED_EXTENSION", message: `File extension not in the approved list: ${name}` });
      continue;
    }

    totalBytes += entry.header.size;
  }

  if (totalBytes > limits.maxExtractedBytes) {
    errors.push({
      code: "EXTRACTED_TOO_LARGE",
      message: `Extracted content exceeds the ${Math.round(limits.maxExtractedBytes / (1024 * 1024))} MB limit.`,
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const manifestEntry = entries.find((e) => normalizeEntryName(e.entryName) === MANIFEST_FILENAME);
  if (!manifestEntry) {
    errors.push({ code: "MANIFEST_MISSING", message: `The package must include a root-level ${MANIFEST_FILENAME}.` });
    return { valid: false, errors, warnings };
  }

  let manifestRaw: unknown;
  try {
    manifestRaw = JSON.parse(manifestEntry.getData().toString("utf-8"));
  } catch {
    errors.push({ code: "MANIFEST_INVALID_JSON", message: `${MANIFEST_FILENAME} is not valid JSON.` });
    return { valid: false, errors, warnings };
  }

  const parsed = gameManifestSchema.safeParse(manifestRaw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push({ code: "MANIFEST_SCHEMA_ERROR", message: `${issue.path.join(".")}: ${issue.message}` });
    }
    return { valid: false, errors, warnings };
  }

  const manifest = parsed.data;

  if (expectedSlug && manifest.slug !== expectedSlug) {
    errors.push({
      code: "SLUG_MISMATCH",
      message: `game.json slug "${manifest.slug}" does not match the requested slug "${expectedSlug}".`,
    });
  }

  const entryPointName = normalizeEntryName(manifest.entryPoint);
  const hasEntryPoint = entries.some((e) => normalizeEntryName(e.entryName) === entryPointName);
  if (!hasEntryPoint) {
    errors.push({
      code: "ENTRY_POINT_MISSING",
      message: `Entry point "${manifest.entryPoint}" was not found in the package.`,
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, manifest };
  }

  const archiveHash = sha256Buffer(zipBuffer);

  return {
    valid: true,
    errors,
    warnings,
    manifest,
    archiveHash,
    fileCount: entries.length,
    totalBytes,
  };
}

/**
 * Extracts a previously validated package to `destDir`. Re-checks path containment
 * defensively even though validateGamePackage already rejected traversal/symlinks.
 */
export function extractPackage(zipBuffer: Buffer, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const zip = new AdmZip(zipBuffer);
  const resolvedDest = path.resolve(destDir);
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const name = normalizeEntryName(entry.entryName);
    const targetPath = path.resolve(resolvedDest, name);
    if (targetPath !== resolvedDest && !targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error(`Refusing to extract outside destination directory: ${name}`);
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, entry.getData());
  }
}
