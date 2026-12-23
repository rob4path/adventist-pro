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
    try {
      const url = new URL(
        /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw,
      );
      if (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        url.hostname.includes(".") &&
        !/(\.local|\.localhost|\.\d+)$/i.test(url.hostname) &&
        url.href.length <= 2048
      )
        return url.href;
    } catch {
      /* Invalid URL */
    }
    ctx.addIssue({ code: "custom", message: "Link HTTPS invalid." });
    return z.NEVER;
  });
const submission = z.object({
  kind: z.enum(["recommend", "submit"]),
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().min(1).max(1500),
  links: z.array(link).min(1).max(3),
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
  if (new Set(data.links.map(platform)).size !== data.links.length)
    return c.json({ error: "platform" }, 400);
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
      notifyProposal(PROPOSAL_MAIL, PROPOSAL_RECIPIENT, inserted.id, data),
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
    platforms: data.links.map(platform),
  };
  for (const url of data.links) {
    const type = platform(url);
    if (type === "Web") {
      draft.url = url;
      draft.domain = new URL(url).hostname.replace(/^www\./, "");
    } else draft.stores = { ...draft.stores, [type]: url };
  }
  return project.parse(draft);
}
