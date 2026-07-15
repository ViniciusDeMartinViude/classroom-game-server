import fs from "node:fs";
import path from "node:path";

export interface TemplateMeta {
  id: string;
  name: string;
  description: string;
  recommendedFor: string;
}

export const TEMPLATES: TemplateMeta[] = [
  {
    id: "vanilla-multiplayer",
    name: "Star Catch (Vanilla JS)",
    description:
      "A minimal two-to-four player game using plain HTML/CSS/JS and the Classroom Multiplayer SDK. Good starting point for simple games.",
    recommendedFor: "Simple 2-4 player games with basic canvas graphics.",
  },
  {
    id: "phaser-multiplayer",
    name: "Orbit Racers (Phaser)",
    description:
      "A four-player top-down collector race built with the Phaser game framework (served locally, no internet required) and the Classroom Multiplayer SDK.",
    recommendedFor: "Games that want sprites, physics or scene management via Phaser.",
  },
];

const TEMPLATES_ROOT = path.resolve(process.cwd(), "storage", "templates");

export function getTemplateMeta(id: string): TemplateMeta | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Recursively reads every file in a template directory into a relative-path -> content map. */
export function readTemplateFiles(id: string): Record<string, string> {
  const dir = path.join(TEMPLATES_ROOT, id);
  const files: Record<string, string> = {};

  function walk(current: string) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else {
        const relative = path.relative(dir, fullPath).replace(/\\/g, "/");
        files[relative] = fs.readFileSync(fullPath, "utf-8");
      }
    }
  }

  if (fs.existsSync(dir)) walk(dir);
  return files;
}

export function templateAsMarkdown(id: string, title: string): string {
  const files = readTemplateFiles(id);
  const sections = Object.entries(files)
    .map(([name, content]) => `### ${name}\n\n\`\`\`\n${content}\n\`\`\``)
    .join("\n\n");
  return `# ${title}\n\n${sections}`;
}
