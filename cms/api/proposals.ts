import { recognize, analyzeLinks, maxLinks } from "../shared/links.js";
import { notifyProposal } from "./notification";
import type { Context } from "hono";
import { z } from "zod";
import { digest, ensure, type Env } from "./auth";
import { emptyProject, project, slugify, type Project } from "../shared/model";
import { platform, type ProposalData } from "../shared/proposals";

const link = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .transform((raw, ctx) => {
    const info = recognize(raw);
    if (info) return info.href;
    ctx.addIssue({ code: "custom", message: "Link HTTPS invalid." });
    return z.NEVER;
  });
const submission = z.object({
  kind: z.enum(["recommend", "submit"]),
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().min(1).max(1500),
  links: z.array(link).min(1).max(maxLinks),
  email: z.email().max(254).optional(),
  website_check: z.literal("").optional(),
});

export async function submitProposal(c: Context<{ Bindings: Env }>) {
  c.header("Cache-Control", "no-store");
  ensure(
    c.req.header("origin") === new URL(c.req.url).origin &&
      c.req.header("content-type") === "application/json",
  );
  const limit = c.env.PROPOSAL_LIMIT;
  if (
    limit &&
    !(await limit.limit({ key: c.req.header("cf-connecting-ip") || "local" }))
      .success
  )
    return c.json({ error: "limit" }, 429);
  const parsed = submission.safeParse(await c.req.json());
  if (!parsed.success)
    return c.json({ error: parsed.error.issues[0].path[0] || "form" }, 400);
  const { website_check, ...data } = parsed.data;
  const analysis = analyzeLinks(data.links);
  const index = analysis.findIndex((l) => l.error);
  if (index >= 0) return c.json({ error: analysis[index].error, index }, 400);
  // Public submissions must not invalidate an editor's open revision.
  const fingerprint = await digest(
    JSON.stringify({ ...data, links: [...data.links].sort() }),
  );
  const inserted = await c.env.DB.prepare(
    "INSERT INTO proposals(data,fingerprint) VALUES(?,?) ON CONFLICT DO NOTHING RETURNING id",
  )
    .bind(JSON.stringify(data), fingerprint)
    .first<{ id: number }>();
  const { PROPOSAL_MAIL, PROPOSAL_RECIPIENT, LOCAL_DEMO } = c.env;
  if (inserted && PROPOSAL_MAIL && PROPOSAL_RECIPIENT && LOCAL_DEMO !== "1") {
    c.executionCtx.waitUntil(
      notifyProposal(
        PROPOSAL_MAIL,
        PROPOSAL_RECIPIENT,
        inserted.id,
        data,
        c.env.tenant?.origin,
      ),
    );
  }
  return c.json({ ok: true }, 202);
}

export async function proposalsPage(req: Request, db: D1Database) {
  const params = new URL(req.url).searchParams;
  if (params.has("id")) {
    const id = z.coerce.number().int().positive().parse(params.get("id"));
    const row = await db
      .prepare(
        "SELECT id,data,status,created,reviewer,reviewed,project FROM proposals WHERE id=?",
      )
      .bind(id)
      .first<{ data: string }>();
    ensure(row, "Propunerea nu mai este disponibilă.", 404);
    return { item: { ...row, data: JSON.parse(row.data) } };
  }
  const status = z
    .enum(["pending", "accepted", "rejected"])
    .parse(params.get("status") || "pending");
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(10000000)
    .parse(params.get("offset") || 0);
  const { results } = await db
    .prepare(
      "SELECT id,data,status,created,reviewer,reviewed,project FROM proposals WHERE status=? ORDER BY id DESC LIMIT 21 OFFSET ?",
    )
    .bind(status, offset)
    .all<{ data: string }>();
  const pending = (await db
    .prepare("SELECT count(*) AS n FROM proposals WHERE status='pending'")
    .first<{ n: number }>())!.n;
  return {
    pending,
    items: results
      .slice(0, 20)
      .map((row) => ({ ...row, data: JSON.parse(row.data) })),
    more: results.length > 20,
  };
}

export function asDraft(
  data: ProposalData,
  category: string,
  ids: Set<string>,
) {
  const base = slugify(data.title).slice(0, 82).replace(/-+$/, "") || "proiect";
  let id = base;
  for (let n = 2; ids.has(id); n++) id = base + "-" + n;
  const draft: Project = {
    ...emptyProject(category),
    id,
    title: data.title,
    detail: data.description,
    summary:
      data.description.length > 220
        ? data.description.slice(0, 216).trimEnd() + "…"
        : data.description,
    platforms: [],
  };
  const links = data.links.map((url) => recognize(url)!);
  const primary =
    links.find((l) => l.type === "Web") ??
    (data.links.every((url) => platform(url) === "Web") ? links[0] : undefined);
  for (const item of links) {
    const { type, href, site } = item;
    if (item === primary) {
      draft.url = href;
      draft.domain = site;
      draft.platforms.push("Web");
    } else if (type === "Android" || type === "iOS") {
      draft.stores = { ...draft.stores, [type]: href };
      draft.platforms.push(type);
    } else if (
      (type === "facebook" || type === "youtube" || type === "instagram") &&
      !draft.social?.[type]
    ) {
      draft.social = { ...draft.social, [type]: href };
    } else {
      (draft.links ??= []).push({ url: href, label: site.slice(0, 140) });
    }
  }
  return project.parse(draft);
}
