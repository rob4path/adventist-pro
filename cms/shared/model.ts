import { z } from "zod";
import lucide from "./lucide.json";
export const labels = {
  create: "Creare",
  edit: "Editare",
  publish: "Publicare și retragere",
  delete: "Ștergere și restaurare",
  sort: "Ordonare",
  settings: "Categorii și promovare",
  review: "Revizuirea propunerilor",
};
export type Right = keyof typeof labels;
export const rights = Object.keys(labels) as Right[];
export const slug = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Folosește litere mici, cifre și cratime.",
  )
  .max(90);
const text = z.string().trim().max(8000),
  title = text.min(1).max(140);
const url = z.url({ protocol: /^https$/ }).max(2048);
const image = z.string().regex(/^[a-z0-9_-]+\.webp$/i);
const copy = z.object({
  summary: text,
  detail: text,
  guideTitle: text,
  steps: z.array(z.object({ title: text, text })).max(30),
  previewAlt: text,
});
const terms = z.object({
  aliases: z.array(text),
  primary: z.array(text),
  terms: z.array(text),
});
export const icons = [
  "grid",
  "globe",
  "link",
  "heart",
  "music",
  "book",
  "radio",
  "library",
  "people",
  "church",
  "mail",
  "bookmark",
] as const;
const symbolNames = new Set<string>([
  ...icons,
  ...lucide.map((k) => "lucide:" + k),
]);
export const glyph = z
  .string()
  .max(32)
  .regex(/^[\p{L}\p{N}\p{M}\p{S}\p{P}\u200d\u{e0020}-\u{e007f}]+$/u)
  .refine(
    (value) => Array.from(new Intl.Segmenter("ro").segment(value)).length === 1,
    "Alege un singur emoji sau simbol.",
  );
export const categoryIcon = z
  .string()
  .max(90)
  .refine(
    (value) =>
      symbolNames.has(value) ||
      /^upload-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.png$/.test(value) ||
      (value.startsWith("glyph:") && glyph.safeParse(value.slice(6)).success),
    "Alege o pictogramă validă.",
  );
export const category = z.object({
  id: slug.refine((v) => v !== "all"),
  name: title,
  en: title,
  icon: categoryIcon,
});
export const promotion = z.object({
  enabled: z.boolean(),
  projectId: z.string(),
  appLabel: title,
  en: title,
  endsAt: z.iso.datetime({ offset: true }).nullable(),
});
export const project = copy.extend({
  id: slug,
  title,
  domain: text.optional(),
  url: url.optional(),
  en: copy,
  roTerms: terms,
  enTerms: terms,
  keywords: text.optional(),
  categories: z.array(slug).min(1),
  platforms: z.array(z.enum(["Web", "Email", "iOS", "Android"])).min(1),
  preview: z.string().regex(/^[a-z0-9_-]*$/i),
  coverImage: image.optional(),
  cover: slug.optional(),
  wordmark: text.optional(),
  stores: z.object({ Android: url.optional(), iOS: url.optional() }).optional(),
  social: z
    .object({
      facebook: url.optional(),
      instagram: url.optional(),
      youtube: url.optional(),
    })
    .optional(),
  links: z
    .array(z.object({ label: title, url, en: text.optional() }))
    .max(40)
    .optional(),
  mobileScreenshots: z
    .array(
      z.object({
        file: image,
        width: z.number().int().positive().max(8000),
        height: z.number().int().positive().max(8000),
        alt: text,
        label: text,
        altEn: text.optional(),
        labelEn: text.optional(),
      }),
    )
    .max(10)
    .optional(),
});
export type Project = z.infer<typeof project>;
export type Category = z.infer<typeof category>;
export type Promo = z.infer<typeof promotion>;
export const role = z.object({
  id: slug,
  name: title,
  rights: z.array(z.enum(rights)).max(rights.length),
});
export const member = z.object({
  email: z.email().toLowerCase(),
  role: slug,
  scope: z.enum(["all", "assigned", "own"]),
  assigned: z.array(slug),
});
export type Role = z.infer<typeof role>;
export type Member = z.infer<typeof member> & {
  expires?: number | null;
  recoveryRequested?: number | null;
};
export type User = Member & {
  root: boolean;
  ownerEmail?: string;
  rights: Right[];
  name: string;
};
export type Row = {
  id: string;
  owner: string;
  draft: Project;
  live: boolean;
  changed: boolean;
  deleted: boolean;
  updated: string;
};
export type EventRow = {
  seq: number;
  action: string;
  actor: string;
  project: string | null;
  created: string;
};
export type State = {
  edition: import("./countries").Edition;
  pendingProposals: number;
  backupExpires?: number | null;
  revision: number;
  me: User;
  categories: Category[];
  promotion: Promo;
  rows: Row[];
  roles: Role[];
  members: Member[];
  history: EventRow[];
  local: boolean;
};
export function applies(user: User, row: Pick<Row, "id" | "owner">) {
  return (
    user.root ||
    user.scope === "all" ||
    (user.scope === "own"
      ? row.owner === user.email
      : user.assigned.includes(row.id))
  );
}
export function allowed(
  user: User,
  right: Right,
  row?: Pick<Row, "id" | "owner">,
) {
  if (user.root) return true;
  if (!user.rights.includes(right)) return false;
  if (right === "review")
    return (
      user.scope === "all" &&
      user.rights.includes("create") &&
      user.rights.includes("edit")
    );
  if (right === "settings") return user.scope === "all";
  return !row || applies(user, row);
}
export function ready(p: Project) {
  if (!p.summary || !p.detail)
    return "Completează rezumatul și descrierea în limba principală.";
  if (!p.preview) return "Adaugă o imagine de prezentare.";
  if (
    (p.platforms.includes("Web") || p.platforms.includes("Email")) !==
    Boolean(p.url)
  )
    return "Verifică adresa site-ului și platformele Web / Email.";
  for (const platform of ["Android", "iOS"] as const)
    if (p.platforms.includes(platform) !== Boolean(p.stores?.[platform]))
      return "Verifică linkul pentru " + platform + " și platforma selectată.";
  if (!p.url && !p.coverImage)
    return "Pentru o aplicație mobilă, adaugă și coperta.";
}

const blankCopy = {
  summary: "",
  detail: "",
  guideTitle: "",
  steps: [],
  previewAlt: "",
};
const blankTerms = { primary: [], aliases: [], terms: [] };
export function emptyProject(categoryId: string): Project {
  return {
    ...blankCopy,
    id: "",
    title: "",
    platforms: ["Web"],
    categories: [categoryId],
    preview: "",
    cover: "misiune",
    en: blankCopy,
    roTerms: blankTerms,
    enTerms: blankTerms,
  };
}
export const slugify = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
