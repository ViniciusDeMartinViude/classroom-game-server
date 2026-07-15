export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export interface PageOptions {
  title: string;
  bodyHtml: string;
  scripts?: string[];
  meta?: Record<string, string>;
}

export function renderPage(opts: PageOptions): string {
  const metaTags = Object.entries(opts.meta ?? {})
    .map(([name, content]) => `<meta name="${escapeHtml(name)}" content="${escapeHtml(content)}" />`)
    .join("\n  ");
  const scriptTags = (opts.scripts ?? []).map((src) => `<script src="${src}" defer></script>`).join("\n  ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(opts.title)}</title>
  ${metaTags}
  <link rel="stylesheet" href="/portal/style.css" />
  ${scriptTags}
</head>
<body>
${opts.bodyHtml}
</body>
</html>`;
}
