import { describe, expect, it } from "vitest";
import { validateGamePackage } from "../../src/validation/packageValidator.js";
import { buildValidGamePackage, buildZipPackage, sampleManifest } from "../../tests/helpers/factories.js";
import { buildRawZip, SYMLINK_UNIX_MODE } from "../helpers/rawZip.js";

const LIMITS = { maxUploadBytes: 5 * 1024 * 1024, maxExtractedBytes: 10 * 1024 * 1024, maxFilesPerGame: 50 };

describe("validateGamePackage", () => {
  it("accepts a well-formed package", () => {
    const result = validateGamePackage(buildValidGamePackage(), LIMITS);
    expect(result.valid).toBe(true);
    expect(result.manifest?.slug).toBe("team07-sample-game");
    expect(result.archiveHash).toBeTruthy();
  });

  it("rejects a package with no game.json", () => {
    const zip = buildZipPackage({ "index.html": "<html></html>" });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "MANIFEST_MISSING")).toBe(true);
  });

  it("rejects an invalid slug", () => {
    const zip = buildValidGamePackage({ slug: "Team_07 Not Valid!" });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "MANIFEST_SCHEMA_ERROR")).toBe(true);
  });

  it("rejects a package larger than the upload limit", () => {
    const zip = buildValidGamePackage();
    const result = validateGamePackage(zip, { ...LIMITS, maxUploadBytes: 10 });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "PACKAGE_TOO_LARGE")).toBe(true);
  });

  it("rejects path traversal entries", () => {
    // Built with a raw zip writer: adm-zip's own addFile() sanitizes ".." segments away
    // on write, so a real hostile archive has to be constructed at the byte level here.
    const zip = buildRawZip([
      { name: "game.json", data: Buffer.from(JSON.stringify(sampleManifest())) },
      { name: "index.html", data: Buffer.from("<html></html>") },
      { name: "../../etc/passwd", data: Buffer.from("nope") },
    ]);
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "PATH_TRAVERSAL")).toBe(true);
  });

  it("rejects absolute paths", () => {
    const zip = buildRawZip([
      { name: "game.json", data: Buffer.from(JSON.stringify(sampleManifest())) },
      { name: "index.html", data: Buffer.from("<html></html>") },
      { name: "/etc/passwd", data: Buffer.from("nope") },
    ]);
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "ABSOLUTE_PATH")).toBe(true);
  });

  it("rejects symbolic link entries", () => {
    const zip = buildRawZip([
      { name: "game.json", data: Buffer.from(JSON.stringify(sampleManifest())) },
      { name: "index.html", data: Buffer.from("<html></html>") },
      { name: "evil-link", data: Buffer.from("../../etc/passwd"), externalAttr: (SYMLINK_UNIX_MODE << 16) >>> 0 },
    ]);
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "SYMLINK_REJECTED")).toBe(true);
  });

  it("rejects forbidden file extensions", () => {
    const zip = buildZipPackage({
      "game.json": JSON.stringify(sampleManifest()),
      "index.html": "<html></html>",
      "run.exe": "MZ",
    });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "FORBIDDEN_EXTENSION")).toBe(true);
  });

  it("rejects hidden credential files such as .env", () => {
    const zip = buildZipPackage({
      "game.json": JSON.stringify(sampleManifest()),
      "index.html": "<html></html>",
      ".env": "SECRET=1",
    });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "HIDDEN_FILE")).toBe(true);
  });

  it("rejects nested archives", () => {
    const zip = buildZipPackage({
      "game.json": JSON.stringify(sampleManifest()),
      "index.html": "<html></html>",
      "extra.zip": "PK\x03\x04",
    });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "FORBIDDEN_EXTENSION")).toBe(true);
  });

  it("rejects packages with too many files", () => {
    const files: Record<string, string> = {
      "game.json": JSON.stringify(sampleManifest()),
      "index.html": "<html></html>",
    };
    for (let i = 0; i < 60; i++) files[`assets/file-${i}.txt`] = "x";
    const zip = buildZipPackage(files);
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "TOO_MANY_FILES")).toBe(true);
  });

  it("rejects a package that includes a classroom.token secret file (defense in depth)", () => {
    // The classroom CLI already excludes classroom.token from what it zips up; this test
    // guards the second layer in case that ever regresses - a `.token` file has no
    // approved extension, so the whole package must fail closed rather than publish it.
    const zip = buildZipPackage({
      "game.json": JSON.stringify(sampleManifest()),
      "index.html": "<html></html>",
      "classroom.token": "team_should_never_be_served_to_the_world",
    });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "UNAPPROVED_EXTENSION")).toBe(true);
  });

  it("rejects a manifest whose entryPoint does not exist", () => {
    const zip = buildZipPackage({
      "game.json": JSON.stringify(sampleManifest({ entryPoint: "missing.html" })),
      "index.html": "<html></html>",
    });
    const result = validateGamePackage(zip, LIMITS);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "ENTRY_POINT_MISSING")).toBe(true);
  });
});
