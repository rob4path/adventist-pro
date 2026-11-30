# adventist.pro

Catalog în română și engleză pentru aplicații, site-uri și resurse adventiste din România. Poți căuta un proiect după nume, categorie sau platformă. Pe pagina fiecărui proiect găsești o prezentare, indicații de utilizare și linkuri către resursele oficiale.

[Deschide catalogul](https://adventist-pro.techandfriends.ro/) · [Proiectul pe GitHub](https://github.com/rob4path/adventist-pro)

## Pornire locală

Ai nevoie de Git, Node.js 22 și Python 3. Generatorul folosește doar module incluse în Node.js. Următoarele comenzi descarcă proiectul, generează paginile și pornesc serverul local.

```sh
git clone https://github.com/rob4path/adventist-pro.git
cd adventist-pro
node build.cjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Deschide [catalogul local](http://127.0.0.1:8000/). După ce editezi sursele, rulează din nou `node build.cjs` într-un al doilea terminal, din rădăcina proiectului, apoi reîncarcă pagina.

## Unde găsești fiecare lucru

| Fișier sau director | Rol |
| --- | --- |
| [src/content/catalog.js](src/content/catalog.js) | Proiectele, categoriile, platformele și promovarea de pe prima pagină. |
| [src/content/search/](src/content/search/) | Vocabularul căutării pentru fiecare proiect, în română și engleză. |
| [src/index.html](src/index.html) | Pagina principală, cele trei pictograme din antet și elementele comune preluate pe paginile proiectelor. |
| [src/assets/](src/assets/) | Fonturi și identitate vizuală. Siglele și capturile proiectelor se află în [src/assets/projects/](src/assets/projects/). |
| [src/scripts/](src/scripts/) · [src/styles/](src/styles/) | Interacțiunile din browser și stilurile catalogului. |
| [build.cjs](build.cjs) | Copiază fișierele statice și generează câte o pagină de prezentare pentru fiecare proiect. |
| `dist/` | Site-ul generat pentru previzualizare și publicare. Git ignoră acest director. |
| [wrangler.jsonc](wrangler.jsonc) | Configurația Cloudflare pentru generarea site-ului și publicarea pe domeniul public. |

## Limbile catalogului

Pagina principală și paginile proiectelor se deschid implicit în română. Butonul din dreapta sus afișează steagul și codul limbii curente. O apăsare comută aceeași pagină între română și engleză și salvează alegerea în `localStorage`, la cheia `adventist.pro.language`. Un link către [/en/](https://adventist-pro.techandfriends.ro/en/) deschide direct versiunea engleză.

La adăugarea unui proiect, completează [descrierea și pașii în engleză](src/content/en/projects.json) sub același `id`. [Dicționarul interfeței](src/content/en/interface.json) conține etichetele, categoriile și descrierile capturilor de telefon. Generatorul produce pagini HTML pentru ambele limbi. Numele proiectelor, capturile originale și adresele oficiale sunt comune.

## Adaugă sau actualizează un proiect

1. Deschide lista `projects` din [catalog.js](src/content/catalog.js). Pentru o intrare nouă, poți folosi `adventist-romania` ca model pentru un site sau `mybible` pentru o aplicație cu versiuni Web, Android și iOS.
2. Alege un `id` unic, cu litere mici și cratime, și păstrează-l după publicare. Acesta devine adresa `/proiecte/<id>/` și identifică proiectul în lista „Salvate”. Alege identificatorii de categorie din lista `categories`.
3. Completează `summary` pentru card și `detail`, `guideTitle` și `steps` pentru pagina de prezentare. Verifică adresa oficială din `url`, platformele disponibile și, pentru aplicații, linkurile din `stores`.
4. Adaugă imaginile în [src/assets/projects/](src/assets/projects/). Pentru captura site-ului, `preview: 'bible-site'` indică fișierul `bible-site.webp`, iar `previewAlt` descrie imaginea. În `mobileScreenshots`, fiecare captură are numele complet al fișierului, dimensiunile, eticheta și textul alternativ. Prima captură apare peste imaginea site-ului pe pagina proiectului.
   Pentru o copertă compusă, setează `coverImage` la numele complet al imaginii WebP. Aceasta apare în catalog și la distribuirea paginii. Pentru aplicații exclusiv mobile, urmează exemplul `speranta-plus`: folosește `stores` și platformele Android/iOS, iar pagina va afișa cele două butoane de instalare. Pentru un newsletter, platforma `Email` folosește adresa ediției din `url`.

5. Adaugă proiectul cu același identificator în [vocabularul românesc](src/content/search/ro.json) și în [cel englezesc](src/content/search/en.json). În `aliases` treci denumiri alternative și abrevieri precum „RVS”. În `primary` scrie ce ar căuta cineva care are nevoie chiar de acel proiect, de exemplu „proiectare imnuri”. În `terms` adaugă alte formulări relevante, precum „cântări pe ecran”. Titlul, site-ul, platformele și textele de prezentare sunt deja indexate.
6. Regenerează site-ul cu `node build.cjs` și verifică ordonarea cu `node --test`. Deschide proiectul în catalogul local și verifică imaginile și linkurile.

### Alege aplicația promovată

În obiectul `promotion` de la începutul [catalogului](src/content/catalog.js), alege proiectul prin `projectId` și eticheta prin `appLabel`. De exemplu, `projectId: 'zecimi-si-daruri'` selectează „Zecimi și Daruri”. Cu `enabled: true` afișezi cardul, iar cu `enabled: false` îl ascunzi. Valoarea `endsAt: null` lasă promovarea fără dată de expirare. Pentru retragere automată, setează o dată cu fus orar, de exemplu `endsAt: '2027-01-15T20:00:00+02:00'`. Regenerează site-ul după modificare.

## Trimite o contribuție

Creează o ramură pentru modificare. Dacă lucrezi din afara echipei, folosește un fork al proiectului. Verifică rezultatul local și deschide un pull request către `main` cu sursele și imaginile modificate. În descriere, menționează proiectul afectat și ce ai verificat. Pentru schimbări vizuale, o captură de ecran ajută la revizuire.

## Publicare pe Cloudflare

Pentru a publica versiunea verificată, rulează comenzile de mai jos din rădăcina proiectului. Autentificarea se face cu un cont care are acces la site.

```sh
npx wrangler@4 login
npx wrangler@4 deploy
```

Wrangler rulează generatorul configurat în [wrangler.jsonc](wrangler.jsonc) și publică fișierele din `dist/`. Verifică pagina modificată pe [site-ul public](https://adventist-pro.techandfriends.ro/).
