import { site } from "./base";
import type { Project } from "../shared/model";

export const examples = [
  {
    name: "Hope Discovery",
    file: "discovery-cover.webp",
    mobile: false,
    style:
      "Folosește un degrade închis în culorile proiectului, cu linii paralele fine, îndoite spre mijloc. Pune sigla mică și titlul deschis la stânga. În dreapta, înclină ușor fereastra site-ului spre stânga și lasă marginea ei dreaptă să iasă din cadru.",
  },
  {
    name: "Librării Sola Scriptura",
    file: "sola-cover.webp",
    mobile: false,
    style:
      "Alege un fond pastel luminos, cu unde subțiri și ample. Așază sigla deasupra titlului închis, aliniat la stânga pe cel mult trei rânduri. În dreapta pune o fereastră de browser luminoasă cu umbră fină, rotită la −5°.",
  },
  {
    name: "Blogul președintelui",
    file: "blogul-presedintelui-cover.webp",
    mobile: false,
    style:
      "Folosește un degrade sobru, mai luminos în dreapta, un contur interior fin și un titlu editorial cu serif în stânga. Așază sigla discret deasupra. Pune în dreapta o fereastră de browser ușor înclinată, cu colțuri rotunjite.",
  },
  {
    name: "Speranța+",
    file: "speranta-plus-cover.webp",
    mobile: true,
    style:
      "Alege un degrade profund, cu arce concentrice fine. În stânga pune pictograma oficială deasupra titlului într-o culoare de accent luminoasă. În dreapta arată un telefon întreg, rotit la +6°, cu ramă subțire și umbră discretă.",
  },
  {
    name: "Copiii Regelui",
    file: "copiii-cover.webp",
    mobile: true,
    style:
      "Folosește un degrade pastel foarte deschis, cu unde subțiri și ample. Așază pictograma oficială cu umbră fină și titlul închis în stânga. În dreapta pune un telefon întreg, ușor înclinat spre dreapta.",
  },
];
export type Example = (typeof examples)[number];
export const asset = (file: string) => site("/assets/projects/") + file;
export function sources(p: Pick<Project, "url" | "stores">) {
  return [
    { field: "Web", label: "Site", url: p.url, mobile: false },
    {
      field: "Android",
      label: "Google Play",
      url: p.stores?.Android,
      mobile: true,
    },
    { field: "iOS", label: "App Store", url: p.stores?.iOS, mobile: true },
  ].flatMap(({ field, label, url, mobile }) => {
    if (!url || !/^https:\/\//i.test(url.trim()) || !URL.canParse(url))
      return [];
    const u = new URL(url);
    if (u.username || u.password) return [];
    return [{ field, label, url: u.href, mobile }];
  });
}
export function coverPrompt(
  title: string,
  source: ReturnType<typeof sources>[number],
  example: Example,
) {
  const target =
    title.trim().replace(/\s+/g, " ") || "proiectul de la adresa indicată";
  return `Creează o singură copertă pentru „${target}” în catalogul Adventist Pro.
Sursa oficială (${source.label}) — ${source.url}
Model de compoziție (${example.name}) — https://adventistpro-cms.techandfriends.ro${asset(example.file)}

1. Deschide sursa oficială și exemplul vizual. Folosește exemplul doar pentru compoziție, proporții și stil. Toate culorile, sigla, numele și conținutul ecranului trebuie să provină de la proiectul țintă.
2. ${source.mobile ? "Ia pictograma la rezoluția maximă din pagina oficială a aplicației și alege o captură reală, reprezentativă, din galeria ei." : "Caută sigla în antetul site-ului, preferabil SVG sau PNG transparent. Pentru pictogramă verifică în HTML link[rel=apple-touch-icon], apoi icons din manifestul web și link[rel~=icon]. Rezolvă căile relative față de pagina sau manifestul sursă. Alege fișierul clar la dimensiunea finală."} Inserează sigla originală ca atare, păstrând culorile și proporțiile. Nu o redesena și nu mări o favicon neclară.
3. ${example.mobile ? "Folosește o captură reală în format portret din aplicație sau din versiunea mobilă a site-ului." : "Folosește o captură reală a paginii pe desktop, fără bannere de cookie-uri, notificări sau date personale."} Dacă nu poți accesa exemplul, sigla sau captura potrivită, cere-mi să atașez fișierele lipsă înainte de generare. Nu inventa interfața.
4. ${example.style} Rezervă aproximativ 40% din lățime pentru identitate și 60% pentru ecran. Scrie doar numele exact al proiectului cu diacritice, fără sloganuri, filigrane sau alte texte adăugate.
5. Livrează o imagine PNG sau WebP de 1000 × 500 px (2:1), fără margini exterioare. Păstrează titlul și sigla la cel puțin 6% de margini, ca să rămână vizibile la decuparea centrală a cardului la 2,18:1. Verifică lizibilitatea la 320 px lățime.`;
}
