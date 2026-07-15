import { Router } from "express";
import { claudeWorkflowDoc, gettingStarted } from "../../mcp/docsContent.js";
import { templateAsMarkdown } from "../../mcp/templates.js";
import { gamePackageJsonSchema } from "../gamePackageSchema.js";
import { openapiSpec } from "../openapiSpec.js";

export const aiDocsRouter = Router();

aiDocsRouter.get("/instructions.md", (_req, res) => {
  res.type("text/markdown").send(`${gettingStarted}\n\n${claudeWorkflowDoc}`);
});

aiDocsRouter.get("/openapi.json", (_req, res) => {
  res.json(openapiSpec);
});

aiDocsRouter.get("/game-package.schema.json", (_req, res) => {
  res.json(gamePackageJsonSchema);
});

aiDocsRouter.get("/examples/vanilla", (_req, res) => {
  res.type("text/markdown").send(templateAsMarkdown("vanilla-multiplayer", "Star Catch (Vanilla JS Example)"));
});

aiDocsRouter.get("/examples/phaser", (_req, res) => {
  res.type("text/markdown").send(templateAsMarkdown("phaser-multiplayer", "Orbit Racers (Phaser Example)"));
});
