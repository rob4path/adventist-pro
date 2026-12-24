import { countryHtml, countryCatalog } from "./country-page";
import { mediaObject } from "./tenant";
import { withAdminLink } from "../shared/footer.js";
import { catalog, page } from "./render.js";
import type { Env } from "./auth";
export async function serve(req: Request, env: Env, ctx: ExecutionContext) {
  const t = env.tenant!;
  const path = new URL(req.url).pathname;
  const match =
    /^\/(en\/)?(?:catalog\.js|proiecte\/([a-z0-9-]+)(\/)?|assets\/projects\/(upload-[a-f0-9-]+\.(?:webp|png)))$/.exec(
      path,
    );
  if (!match || !["GET", "HEAD"].includes(req.method))
    return new Response("Pagina nu există.", { status: 404 });
  const [, prefix, id, slash, file] = match;
  if (id && !slash)
    return Response.redirect(new URL(t.prefix + path + "/", req.url), 301);
  const key = new Request(new URL(t.prefix + path, req.url));
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(key);
  if (hit) return hit;
  if (file) {
    const blob = await env.MEDIA.get(await mediaObject(t, file));
    if (!blob) return new Response("Imagine inexistentă", { status: 404 });
    const res = new Response(blob.body, {
      headers: {
        "Content-Type": file.endsWith(".png") ? "image/png" : "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public,max-age=31536000,immutable",
      },
    });
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  }
  const prepared = await env.DB.prepare(
    "SELECT body FROM rendered WHERE path=?",
  )
    .bind(path)
    .first<{ body: string }>();
  let body = prepared?.body;
  // Previously published pages can still have the original footer in D1.
  if (id && body) body = withAdminLink(body, prefix ? "en" : "ro");
  if (!body) {
    const [config, items] = await env.DB.batch<any>([
      env.DB.prepare("SELECT categories,promotion FROM settings"),
      id
        ? env.DB.prepare(
            "SELECT live FROM projects WHERE deleted=0 AND live IS NOT NULL AND id=?",
          ).bind(id)
        : env.DB.prepare(
            "SELECT live FROM projects WHERE deleted=0 AND live IS NOT NULL ORDER BY position",
          ),
    ]);
    const { categories, promotion } = config.results[0];
    const data = items.results.map((p) => JSON.parse(p.live)),
      lang = prefix ? "en" : "ro";
    if (id && !data.length)
      return new Response("Proiect inexistent", { status: 404 });
    body = id
      ? page(data[0], JSON.parse(categories), lang)
      : catalog(data, JSON.parse(categories), JSON.parse(promotion), lang);
  }
  body = id
    ? countryHtml(body!, t, !!prefix, true)
    : countryCatalog(body!, t, !!prefix);
  const headers = {
    "Content-Type": (id ? "text/html" : "text/javascript") + "; charset=utf-8",
    "Cache-Control": "public, max-age=0, s-maxage=30, must-revalidate",
    "X-Content-Type-Options": "nosniff",
  };
  const res = new Response(body, { headers });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
