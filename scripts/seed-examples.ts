import AdmZip from "adm-zip";
import path from "node:path";
import { runMigrations } from "../src/database/connection.js";
import { teamRepository } from "../src/database/repositories/teamRepository.js";
import { createPublishSession } from "../src/publishing/publishSessionService.js";
import { publishFromSession } from "../src/publishing/publisher.js";
import { TEMPLATES } from "../src/mcp/templates.js";

const TEMPLATES_ROOT = path.resolve(process.cwd(), "storage", "templates");

async function main() {
  runMigrations();

  let team = teamRepository.findBySlug("examples");
  if (!team) {
    team = teamRepository.create("Example Games", "examples");
    console.log('Created the "Example Games" team.');
  }

  for (const template of TEMPLATES) {
    const dir = path.join(TEMPLATES_ROOT, template.id);
    const zip = new AdmZip();
    zip.addLocalFolder(dir);
    const buffer = zip.toBuffer();

    const manifestGuess = JSON.parse(zip.readAsText("game.json"));
    const { session } = createPublishSession(team.id, manifestGuess.slug);
    const outcome = await publishFromSession(session.id, team.id, buffer);

    if (outcome.success) {
      console.log(`Published "${template.name}" -> /play/${outcome.gameSlug}`);
    } else {
      console.error(`Failed to publish "${template.name}":`, outcome.errors);
    }
  }
}

main().catch((err) => {
  console.error("seed-examples failed:", err);
  process.exit(1);
});
