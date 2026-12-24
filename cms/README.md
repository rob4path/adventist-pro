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

Pentru a testa invitațiile local, generează un link din Echipă, deschide-l într-o fereastră privată și alege o parolă de test. La ieșire revii la super administratorul fictiv. Pentru a testa reconectarea folosește [/admin/#login](http://127.0.0.1:8791/admin/#login). Modul demonstrativ funcționează numai pe adresa locală de mai sus. Nu expune serverul local prin tuneluri publice.

## Traduceri și navigare

În editor, deschide „Conținut” sau „Căutare” și alege „Traducere cu AI”. Poți traduce în ambele direcții între română și engleză. Cererea include numele proiectului și numai textele din câmpurile vizate, inclusiv pașii ghidului, etichetele, descrierile imaginilor și termenii de căutare. Verifică cererea, copiaz-o în aplicația AI pe care o preferi și lipește răspunsul JSON în panou. Nu este necesară o cheie API. Verifică diferențele, bifează modificările dorite și aplică-le în editor. Salvează ciorna separat.

Pe telefon, meniul de jos din panou ține cont de drepturile persoanei conectate. În catalog, după ce treci de filtre, ai la îndemână căutarea, categoriile, lista de proiecte salvate și formularul de propuneri.

## Propuneri publice

Formularele din `/propune/` și `/en/propune/` acceptă recomandări și înscrieri fără cont. Formularul și Workerul folosesc același modul de recunoaștere a adreselor. Se pot trimite până la opt linkuri HTTPS distincte, o descriere și o adresă de contact opțională. Primul site devine adresa principală, iar celelalte rămân linkuri suplimentare. Sunt detectate Google Play și App Store (un link pentru fiecare magazin), YouTube, Facebook și Instagram. Workerul validează datele, limitează frecvența trimiterilor și ignoră copiile identice ale propunerilor în așteptare. Nu descarcă resurse de pe site-urile propuse.

În panou, secțiunea „Propuneri” este disponibilă superadministratorilor și rolurilor cu acces la toate proiectele și drepturi de creare, editare și revizuire. Publicarea se acordă separat. Verifică sursa și descrierea, alege categoria, apoi acceptă sau respinge propunerea. La acceptare se deschide o ciornă. Adaugă imaginile și verifică textele înainte de publicare. Datele de contact rămân în lista privată din D1, inclusiv după decizie. După salvarea unei propuneri noi, Workerul trimite o notificare prin Cloudflare Email Sending către adresa verificată din secretul Worker `PROPOSAL_RECIPIENT`. Configurează destinatarul cu `npx wrangler secret put PROPOSAL_RECIPIENT` după verificarea lui în Cloudflare. Expeditorul este restricționat în `wrangler.jsonc`. Trimiterea se face în fundal, doar pentru inserări noi. Duplicatele în așteptare și mediul local nu trimit notificări. În caz de eroare, propunerea rămâne în panou și Workerul înregistrează `proposal_email_failed` cu identificatorul propunerii. Invitațiile de echipă se trimit în continuare manual.

## Flux editorial

- Proiecte permite filtrare și ordonare în fila Toate, fără căutare activă. Folosește mânerul din stânga sau tastele spațiu, săgeți și spațiu.
- Numele poate fi modificat. Adresa rămâne stabilă pentru favorite și linkuri distribuite. Pentru publicare completează descrierea și rezumatul în română, captura principală și linkurile pentru platformele selectate. O aplicație exclusiv mobilă are nevoie și de copertă.
- Salvează ciorna păstrează pagina publicată. În Istoric poți încărca o versiune anterioară și o poți salva din nou. Retragerea sau mutarea în coș elimină pagina publică. Restaurarea o readuce în ciorne. Imaginile încărcate sunt accesibile prin URL și sunt păstrate pentru istoric, inclusiv după ștergerea logică.
- În Catalog editezi categoriile, ordinea lor, proiectul promovat și expirarea în UTC. O categorie folosită de un proiect din coș este încă rezervată.
- În Catalog, apasă pictograma unei categorii. Poți căuta după numele englezesc sau după termeni românești pentru simbolurile uzuale, poți lipi un emoji sau poți încărca o imagine. Imaginile sunt convertite în PNG de 128 × 128 px înainte de încărcare. Apasă „Salvează modificările” pentru publicare.
- În Echipă, un super administrator poate alege „Invită o persoană” → „Super administrator” → „Confirmă accesul” → „Generează invitația”. Acest rol este rezervat. Oferă acces la toate proiectele actuale și viitoare, la roluri și la echipă, inclusiv dreptul de a invita alți superadministratori. Contul principal este protejat. Nimeni nu își poate modifica propriul rol sau revoca propriul acces. Schimbarea între un rol obișnuit și cel de super administrator închide sesiunile existente.
- Pentru celelalte roluri, accesul la Echipă este dezactivat. Rolul stabilește acțiunile, iar accesul stabilește proiectele vizibile. Pentru a permite exclusiv trimiterea de ciorne alege Contributor și proiecte proprii. Pentru un responsabil de două proiecte alege Editor și bifează cele două proiecte. Crearea este o permisiune independentă. Proiectele noi ale unui membru cu selecție fixă trebuie alocate explicit pentru acces ulterior.
- Alege rolul, apoi proiectele. În „Doar proiectele selectate” bifează titlurile existente sau adaugă unul ori mai multe titluri. Acestea devin ciorne numai după confirmare. Rolul Redactor permite completarea lor fără publicare.
- Invitațiile sunt trimise manual. „Deschide e-mailul” pregătește mesajul în aplicația ta. Trimite numai destinatarului corect. Prima persoană care folosește linkul poate alege o parolă pentru contul invitat și intră direct în panou. Nu se verifică separat căsuța de e-mail. Linkul expiră după șapte zile sau la prima activare. Reînnoirea îl invalidează. Revocarea șterge datele de autentificare și sesiunile membrului. Înainte de a trimite invitația, verifică rezumatul drepturilor efective.

## Administrare și recuperare

Pagina `/admin/` afișează sarcinile aferente contului curent. Adresele `/admin/projects/?filter=drafts`, `/admin/projects/<id>/images/`, `/admin/proposals/<id>/`, `/admin/team/`, `/admin/settings/` și `/admin/activity/` pot fi deschise direct. Fiecare operație este autorizată pe server.

În `/admin/account/`, confirmă parola și salvează codul de recuperare într-un manager de parole. Este de unică folosință, valabil un an. Generarea unui cod nou îl înlocuiește pe cel vechi. O schimbare sau resetare a parolei închide toate sesiunile contului și anulează toate codurile și linkurile. Rolul și proiectele se păstrează.

În `/admin/recover/` poți folosi codul sau cere un link de unică folosință, valabil 30 de minute. Workerul încearcă livrarea numai către adresa contului activ, cel mult o dată la cinci minute. Pe planul gratuit, Cloudflare livrează doar la adrese verificate. În Echipă, un superadministrator poate genera un link după ce verifică identitatea membrului. Trimite-l privat. Doar titularul contului principal poate genera linkuri pentru alți superadministratori. Pentru contul principal păstrează codul personal în siguranță.

## Arhitectură și publicare separată

React, Tailwind și dnd-kit sunt încărcate doar în administrare. Hono verifică accesul, iar D1 păstrează versiunile, utilizatorii, rolurile și indexurile publice. Publicarea scrie proiectul și versiunile RO și EN în același lot cu control de concurență. Cererile pentru pagini fără o versiune pregătită folosesc datele publicate. Cache-ul Worker păstrează răspunsurile publice până la 30 de secunde. Fișierele WebP noi ajung în R2 sub nume unice. Resursele existente sunt livrate static.

Versiunea publică este la https://adventistpro-cms.techandfriends.ro/ și panoul la /admin/. Adresa este folosită explicit în configurația Wrangler, verificarea originii cererilor, activarea inițială și generatorul de pagini. Fiecare utilizator își alege parola la activare. Formularul cere minimum 15 caractere. Sesiunile expiră după 12 ore sau, cu opțiunea de memorare, după 30 de zile. Secretul Worker OWNER_PEPPER trebuie păstrat între publicări. Înlocuirea lui invalidează autentificarea cu parola existentă. Nu încărca niciodată .private sau .dev.vars în cloud.

Workerul folosește baza D1 și bucketul R2 Standard dedicate. Înainte de o nouă publicare verifică ținta din wrangler.jsonc, rulează verificările de mai jos, apoi aplică numai migrările noi cu `npx wrangler d1 migrations apply DB --remote` și publică din cms cu `npx wrangler deploy`. Nu rula scriptul de activare pentru o bază deja inițializată. Acesta creează o invitație unică în .private/Activare.html pentru primul administrator. Păstrează parola de administrator într-un manager de parole.

## Verificare

```sh
npm run check
npm test
npm run build
npx wrangler deploy --dry-run
```

Testele folosesc o bază SQLite în memorie și nu modifică baza locală sau serviciile din cloud.

## Administrarea mai multor țări

Migrarea 0012 adaugă registrul țărilor, domeniile, referințele către fișiere și jurnalul global. Tabelele inițiale rămân ale României. Salvează o copie a bazei D1 înaintea modificărilor de schemă. Pentru restaurare păstrează și obiectele din R2, inclusiv fișierele folosite în proiecte importate.

Titularul contului principal deschide `/admin/countries/` pe gazda centrală. Creează țara, alege limba și responsabilul și transmite manual linkul unic de activare valabil șapte zile. Pentru codul `de`, adresa inițială este `/c/de/`. Folosește `/c/de/admin/` pentru management și `/c/de/admin/team/` pentru reînnoirea invitației. Contul global intră prin sesiunea centrală, iar o sesiune locală are prioritate. Un rol local de superadministrator nu conferă drepturi globale.

Fiecare echipă își gestionează conținutul, aspectul, textele, notificările și participarea la biblioteca internațională din propriul panou. În `country/` activează explicit partajarea. În `library/` se pot copia numai proiecte publicate de surse active. Copia păstrează textele sursă și referințele imaginilor, fără sincronizare. Nu șterge obiectele R2 la arhivarea unui proiect. Notificările necesită o adresă eligibilă în Cloudflare Email Routing. Interfața publică are traduceri suplimentare pentru germană, franceză și italiană și folosește engleza ca limbă de rezervă. Traducerile proiectelor sunt editoriale. În panourile internaționale, browserele în alte limbi decât româna afișează în engleză accesul, navigarea și acțiunile principale. Unele mesaje și comenzi avansate rămân în română.

În D1, fiecare țară nouă folosește propriile tabele cu prefixul `country_<cod>_`. Aplicația rezolvă gazda sau calea înaintea autentificării. Folosește numai SQL controlat de aplicație și valori legate prin `bind`. Pentru modificări ulterioare ale schemei actualizează lista și șablonul din `api/edition-db.ts` și aplică modificările și țărilor existente. Verifică `checks/countries.ts`. Monitorizează consumul cumulat al aceluiași Worker, al bazei D1 și al spațiului R2.

### Conectarea domeniilor

Adresele pe cale funcționează fără servicii suplimentare. Nu pune chei în Git sau în interfața client.

- Pentru subdomenii automate în zona techandfriends.ro, configurează ACCOUNT_ID și ZONE_ID în Worker și secretul DOMAIN_TOKEN cu drepturile limitate pentru [Worker Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). Verifică înregistrările existente înaintea activării. Exemplul pentru Germania este adventistpro-de.techandfriends.ro.
- Pentru un domeniu extern configurează în prealabil [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/) și [Worker ca origine](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/). Izolează rutarea de alte site-uri din zonă. Configurează ZONE_ID, destinația CNAME SAAS_TARGET și secretul SAAS_TOKEN limitat la administrarea Custom Hostnames. Verifică planul și limitele contului înainte de activare.
- În Țări → Domenii înscrie gazda exactă, de exemplu www.exemplu.de. Transmite proprietarului doar înregistrările DNS afișate pentru acel domeniu. Apasă „Verifică domeniul” după propagare. Aplicația acceptă o adresă externă numai după confirmarea domeniului și a certificatului TLS. Fără configurarea serviciului, adresa rămâne rezervată. Revocă legătura înainte de transferul sau renunțarea la domeniu.
