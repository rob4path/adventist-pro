import { z } from "zod";
export const platformHost = "adventistpro-cms.techandfriends.ro";
export const codeSchema = z.string().regex(/^[a-z]{2}$/);
export const languages = {
  ro: "Română",
  de: "Deutsch",
  fr: "Français",
  it: "Italiano",
  es: "Español",
  pt: "Português",
  hu: "Magyar",
  en: "English",
  nl: "Nederlands",
  pl: "Polski",
  uk: "Українська",
};
export type Language = keyof typeof languages;
const text = z.string().trim().max(800).default("");
export const brandSchema = z.object({
  name: z.string().trim().max(65).default(""),
  color: z
    .string()
    .regex(/^(#[0-9a-f]{6})?$/i)
    .default(""),
  logo: z
    .string()
    .regex(/^(upload-[a-f0-9-]{36}\.png)?$/)
    .default(""),
  headline: text,
  description: text,
  about: text,
  legal: text,
  seo: text,
  headlineEn: text,
  descriptionEn: text,
  aboutEn: text,
  legalEn: text,
  seoEn: text,
});
export type Profile = z.infer<typeof brandSchema>;
export const countryForm = z.object({
  name: z.string().trim().min(2).max(64),
  code: codeSchema,
  lang: z.enum(Object.keys(languages) as Language[]),
});
export type Country = z.infer<typeof countryForm> & {
  version: number;
  active: number;
  sharing: number;
  profile: Profile;
  recipient: string | null;
};
export type Domain = {
  host: string;
  country: string;
  kind: "subdomain" | "custom";
  enabled: number;
  details: string | null;
  remote?: string | null;
  proof?: string | null;
};
export const subdomain = (code: string) =>
  "adventistpro-" + code + ".techandfriends.ro";
export const countryPath = (code: string) =>
  code === "ro" ? "" : "/c/" + code;
export type Edition = {
  code: string;
  name: string;
  lang: Language;
  platform: boolean;
  bridge: boolean;
  profile?: Profile;
  sharing?: number;
  recipient?: string | null;
  version: number;
  domains: Domain[];
  url: string;
};
