// Plain script, no AI calls. Reads repeated production errors from Sentry,
// opens one GitHub issue per Sentry issue, and starts the auto-fix workflow.
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MARKER = (id) => `<!-- sentry-issue-id:${id} -->`;
const MARKER_RE = /<!-- sentry-issue-id:(\d+) -->/;

export function qualifies(issue) {
  return Number(issue.count) >= 3 || Number(issue.userCount) >= 2;
}

export function markerId(body) {
  return MARKER_RE.exec(body ?? "")?.[1] ?? null;
}

const clip = (text, max) =>
  text.length > max ? `${text.slice(0, max)}…` : text;

export function buildTitle(issue) {
  return clip(`[${issue.shortId}] ${issue.title}`, 200);
}

export function buildBody(issue, event) {
  const lines = [
    "Sentry reported a repeated production error in ShiftDesk.",
    "",
    `- Sentry issue: [${issue.shortId}](${issue.permalink})`,
    `- Events: ${issue.count}, users affected: ${issue.userCount}`,
    `- First seen: ${issue.firstSeen}, last seen: ${issue.lastSeen}`,
    `- Level: ${issue.level}`,
  ];
  const release = event?.release?.version ?? event?.tags?.find((t) => t.key === "release")?.value;
  if (release) lines.push(`- Release: ${release}`);

  const exception = event?.entries?.find((e) => e.type === "exception")?.data?.values ?? [];
  const last = exception[exception.length - 1];
  lines.push("", "### Error", "", "```", clip(`${last?.type ?? issue.metadata?.type ?? "Error"}: ${last?.value ?? issue.metadata?.value ?? issue.title}`, 500), "```");
  if (issue.culprit) lines.push("", `Culprit: \`${issue.culprit}\``);

  const frames = last?.stacktrace?.frames ?? [];
  const app = frames.filter((f) => f.inApp);
  const shown = (app.length ? app : frames).slice(-12).reverse();
  if (shown.length) {
    lines.push("", "### Stack trace (innermost first)", "", "```");
    for (const f of shown) {
      lines.push(`at ${f.function ?? "<anonymous>"} (${f.filename ?? f.absPath ?? "?"}:${f.lineNo ?? "?"})`);
    }
    lines.push("```");
  }
  lines.push("", MARKER(issue.id));
  return lines.join("\n");
}

async function request(base, token, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} failed: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
}

export async function run(env, log = console.log) {
  const need = (k) => {
    if (!env[k]) throw new Error(`Missing ${k}`);
    return env[k];
  };
  const sentryToken = need("SENTRY_READ_TOKEN");
  const ghToken = need("GH_TOKEN");
  const repo = need("GITHUB_REPOSITORY");
  const org = env.SENTRY_ORG ?? "light-blue-it-solutions";
  const project = env.SENTRY_PROJECT ?? "homedesk1";
  const sentryBase = env.SENTRY_BASE_URL ?? "https://de.sentry.io";
  const ghBase = env.GITHUB_API_URL ?? "https://api.github.com";
  const ref = env.GITHUB_REF_NAME ?? "main";
  const dryRun = env.DRY_RUN === "true";
  const maxActions = Number(env.MAX_PER_RUN ?? 3);

  const sentry = (path) => request(`${sentryBase}/api/0`, sentryToken, "GET", path);
  const gh = (method, path, body) => request(ghBase, ghToken, method, path, body);

  const { id: projectId } = await sentry(`/projects/${org}/${project}/`);
  const query = encodeURIComponent("is:unresolved issue.category:error");
  const issues = await sentry(
    `/organizations/${org}/issues/?project=${projectId}&environment=production&query=${query}&sort=freq&limit=100&statsPeriod=14d`,
  );
  const due = issues.filter(qualifies);

  const known = new Map();
  for (let page = 1; ; page++) {
    const batch = await gh("GET", `/repos/${repo}/issues?labels=sentry&state=all&per_page=100&page=${page}`);
    for (const item of batch) {
      const id = item.pull_request ? null : markerId(item.body);
      if (id) known.set(id, item);
    }
    if (batch.length < 100) break;
  }

  const dispatch = async (number) => {
    await gh("POST", `/repos/${repo}/actions/workflows/sentry-autofix.yml/dispatches`, {
      ref,
      inputs: { issue_number: String(number) },
    });
  };

  const summary = [];
  let actions = 0;
  for (const issue of due) {
    const existing = known.get(issue.id);
    if (existing) {
      // Self-heal: a dispatch that failed leaves an open issue with no autofix label.
      const untouched = existing.state === "open" && !existing.labels.some((l) => l.name.startsWith("autofix:"));
      if (!untouched || actions >= maxActions) continue;
      actions++;
      summary.push(`re-dispatch #${existing.number} (${issue.shortId})`);
      if (!dryRun) await dispatch(existing.number);
      continue;
    }
    if (actions >= maxActions) {
      summary.push(`deferred ${issue.shortId} (per-run limit of ${maxActions})`);
      continue;
    }
    actions++;
    let event = null;
    try {
      event = await sentry(`/organizations/${org}/issues/${issue.id}/events/latest/`);
    } catch (err) {
      log(`No event detail for ${issue.shortId}: ${err.message}`);
    }
    const title = buildTitle(issue);
    summary.push(`${dryRun ? "would open" : "opened"} issue for ${issue.shortId}: ${title}`);
    if (dryRun) continue;
    const created = await gh("POST", `/repos/${repo}/issues`, {
      title,
      body: buildBody(issue, event),
      labels: ["sentry"],
    });
    await dispatch(created.number);
    summary.push(`dispatched auto-fix for #${created.number}`);
  }

  const lines = [
    `Sentry ${project}: ${issues.length} unresolved production errors, ${due.length} at or above the threshold.`,
    ...(summary.length ? summary : ["Nothing new to open."]),
  ];
  lines.forEach((l) => log(l));
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${lines.map((l) => `- ${l}`).join("\n")}\n`);
  return { due: due.length, summary };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.env).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
