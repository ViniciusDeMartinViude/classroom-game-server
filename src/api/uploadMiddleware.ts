import multer from "multer";
import { config } from "../config/index.js";

export const packageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});
