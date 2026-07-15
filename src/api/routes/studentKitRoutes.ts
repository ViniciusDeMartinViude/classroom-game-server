import AdmZip from "adm-zip";
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";

export const studentKitRouter = Router();

const STUDENT_KIT_DIR = path.resolve(process.cwd(), "student-kit");

studentKitRouter.get("/CLAUDE.md", (_req, res) => {
  res.type("text/markdown").send(fs.readFileSync(path.join(STUDENT_KIT_DIR, "CLAUDE.md"), "utf-8"));
});

studentKitRouter.get("/classroom-cli.mjs", (_req, res) => {
  res.type("application/javascript").send(fs.readFileSync(path.join(STUDENT_KIT_DIR, "classroom-cli.mjs"), "utf-8"));
});

studentKitRouter.get("/starter-kit.zip", (_req, res) => {
  const zip = new AdmZip();
  zip.addLocalFolder(STUDENT_KIT_DIR, "my-classroom-game");
  const buffer = zip.toBuffer();
  res.type("application/zip").attachment("classroom-starter-kit.zip").send(buffer);
});
