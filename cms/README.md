# Adventist Pro · CMS

Varianta din acest director folosește un Worker separat. Citește stilurile, imaginile și codul de căutare din `../src`. Toate fișierele generate, datele locale și dependențele rămân aici. Configurația din rădăcina repository-ului continuă să construiască site-ul original.

## Pornire locală

Cu Node.js 24 și npm, din rădăcina repo-ului, rulează

```sh
cd cms
npm ci
npm run init
npm run dev
```

Deschide [catalogul](http://127.0.0.1:8791/) sau [administrarea](http://127.0.0.1:8791/admin/). Folosește exact adresa 127.0.0.1 și portul 8791. La prima inițializare se creează `.dev.vars`, cu un super admin fictiv. Wrangler folosește D1 și R2 locale. Comanda de inițializare aplică numai migrările noi. Importul inițial conține cele 21 de proiecte existente. `database/seed.cjs` a generat migrarea inițială și nu este necesar la pornire.

În mediul local, pentru a testa invitațiile, generează un link din Echipă și adaugă `LOCAL_EMAIL=editor@example.test` în `.dev.vars` folosind adresa exactă invitată. Repornește serverul, apoi deschide linkul. Elimină LOCAL_EMAIL și repornește pentru a reveni la super admin. Modul demonstrativ funcționează numai pe adresa locală de mai sus. Nu expune serverul local prin tuneluri publice.

## Flux editorial

- Proiecte permite filtrare și ordonare în fila Toate, fără căutare activă. Folosește mânerul din stânga sau tastele spațiu, săgeți și spațiu.
- Numele poate fi modificat. Adresa rămâne stabilă pentru favorite și linkuri distribuite. Pentru publicare completează descrierea și rezumatul în română, captura principală și linkurile pentru platformele selectate. O aplicație exclusiv mobilă are nevoie și de copertă.
- Salvează ciorna păstrează pagina publicată. În Istoric poți încărca o versiune anterioară și o poți salva din nou. Retragerea sau mutarea în coș elimină pagina publică. Restaurarea o readuce în ciorne. Imaginile încărcate sunt accesibile prin URL și sunt păstrate pentru istoric, inclusiv după ștergerea logică.
- În Catalog editezi categoriile, ordinea lor, proiectul promovat și expirarea în UTC. O categorie folosită de un proiect din coș este încă rezervată.
- Echipă este disponibilă exclusiv super administratorului din configurație. Rolul stabilește acțiunile, iar accesul stabilește proiectele vizibile. Pentru a permite exclusiv trimiterea de ciorne alege Contributor și proiecte proprii. Pentru un responsabil de două proiecte alege Editor și bifează cele două proiecte. Crearea este o permisiune independentă. Proiectele noi ale unui membru cu selecție fixă trebuie alocate explicit pentru acces ulterior.
- Trimite manual linkul generat. Este legat de adresa invitată, expiră în șapte zile și poate fi folosit o dată. Reînnoirea îl invalidează pe cel anterior. În cazul unei redirecționări de autentificare care pierde fragmentul URL, redeschide linkul după autentificare.

## Arhitectură și publicare separată

React, Tailwind și dnd-kit sunt încărcate doar în administrare. Hono verifică accesul, iar D1 păstrează versiunile, utilizatorii, rolurile și indexurile publice. Publicarea scrie proiectul și versiunile RO și EN în același lot cu control de concurență. Cererile pentru pagini fără o versiune pregătită folosesc datele publicate. Cache-ul Worker păstrează răspunsurile publice până la 30 de secunde. Fișierele WebP noi ajung în R2 sub nume unice. Resursele existente sunt livrate static.

Pentru producție, creează resurse distincte din directorul cms. Verifică mai întâi planul, cotele și facturarea R2 ale contului. Cererile dinamice și operațiile de stocare consumă cote.

1. Creează baza cu `npx wrangler d1 create adventist-pro-cms` și înlocuiește identificatorul local din `wrangler.jsonc`. Creează bucketul cu `npx wrangler r2 bucket create adventist-pro-cms-media`. Menține accesul public direct la bucket dezactivat.
2. Alege un domeniu dedicat, diferit de cel al site-ului original. Adaugă în configurația Worker o rută custom_domain pentru acel domeniu. Actualizează URL-ul canonic din `api/render.js` și înlocuiește originea din pagina citită de `build.cjs` dacă domeniul public final se schimbă.
3. Configurează o aplicație Cloudflare Access pentru `/admin` și toate subrutele inclusiv `/admin/api/*`. Activează autentificarea prin cod de e-mail și permite adresele colaboratorilor în politica Access. Invitația din CMS acordă rolul în aplicație. Accesul prin Cloudflare se configurează separat.
4. Adaugă în variabilele Worker `ACCESS_ISSUER` (https://echipa.cloudflareaccess.com fără slash final), `ACCESS_AUD` (Audience Tag) și `SUPER_ADMIN` (adresa verificată a administratorului). Nu publica `.dev.vars`, LOCAL_DEMO sau LOCAL_EMAIL. În lipsa unei identități Access valide, API-ul de producție refuză accesul.
5. Rulează `npm run build`, apoi `npx wrangler d1 migrations apply DB --remote` și `npx wrangler deploy` numai din cms. Verifică autentificarea și o invitație pe domeniul separat înainte de folosirea cu date reale. Nu există deploy automat configurat aici.

## Verificare

```sh
npm run check
npm test
npm run build
npx wrangler deploy --dry-run
```

Testele folosesc o bază SQLite în memorie și nu modifică baza locală sau serviciile din cloud.
