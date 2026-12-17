export type VersionData = {
  version: string;
  releaseDate: string;
  changeNew?: string[];
  changeImprove?: string[];
  changeFix?: string[];
};

export const versionHistory: VersionData[] = [
  {
    version: '3.17.1',
    releaseDate: '17 noiembrie 2026',
    changeNew: [],
    changeImprove: [
      'Yandex: Închidere la butonul global de scroll-top când modalul se deschide sau se închide.',
    ],
    changeFix: [
      'Click în afara modalului apasă elementul de dedesubt.',
      'Mici probleme la stil.',
    ]
  },
  {
    version: '3.17',
    releaseDate: '15 decembrie 2026',
    changeNew: [
      'Posibilitate de a dona pentru proiect. Vezi în meniu.',
      'Buton de a șterge / reseta favoritele, când sunt prea multe în listă și încărcarea durează prea mult. Apare după ~8s.',
    ],
    changeImprove: [
      'Concurență pe apelurile făcute la publi24 redusă cu 50%, pentru a prevenii erori de limitări sau detectare bot.',
      'Pentru aceeași scop, lista de duplicate încarcă numai 10 de odata.',
      'Interacțiunile se blochează pe partea de Google la căutare. Acesta se poate debloca cu un buton care apare.',
      'Mesaj status automatizare pe partea de Google Lens, care se schimbă depinzănd de stagiul la care este.',
      'Îmbunătățiri mici la afiș.',
    ],
    changeFix: [
      'Datele se stricau, mai ales numarul de telefon asociat unui anunț, când anunțuri erau încarcate prin inspector.',
      'Anumite anunțuri nu se puteau șterge din favorite, de la date stricate.',
      'Linkurile publi24 de la rezultate poze nu se încărcau în anumite cazuri.',
      'Titlul linkului nu se afișa în anumite cazuri la căutare după telefon.',
    ]
  },
  {
    version: '3.16.2',
    releaseDate: '12 noiembrie 2026',
    changeNew: [],
    changeImprove: [
      'iOS: Pagina publi24 nu se mai reîncarcă la cautare după telefon sau poze.',
    ],
    changeFix: [
      'iOS: Nu funcționa analiza rezultatelor de poze publi24.'
    ]
  },
  {
    version: '3.16.1',
    releaseDate: '9 noiembrie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'iOS: Rezultatele erau blocate din cauza verificării permisiilor incorecte',
      'iOS: Loader principal nu se anima.',
    ]
  },
  {
    version: '3.16',
    releaseDate: '8 noiembrie 2026',
    changeNew: [
      'Rezultatele de la publi24 la căutarea dupa poze afișează mai multe detalii: locație în cazul în care e diferită de cea curentă și \'x\' când anunțul specific mai există.',
      'Căutarea după poze acum automat face în Lens zoom-out când este necesar, găsind astfel rezultate mai exacte.',
      'Rezultatele după telefon sau poze se pot copia ușor acum, în format \'rich text\'.',
    ],
    changeImprove: [
      'Deduplicare rezultate poze de la publi24 mai agresivă când acestea duc la pagini de listare.',
      'După căutare poze se scrolează la secțiunea de rezultate poze.',
      'Setarea \'Numai deplasări\' ascunde doar anunțul, fără a ascunde toate anunțurile cu același număr de telefon.',
      'Înălțimea este detectată și când este scrisă sub forma „1 metru 43”.',
      'Pentru București diferitele sectoare nu se mai arată ca și alte localități în favorite.',
      'Îmbunătățiri mici la afiș.',
    ],
    changeFix: [
      'Pentru București sectoarele nu se afișau corect în modalul cu favorite sau anunțuri.',
      'Unele rezultate de la publi24 la căutarea după poze în unele cazuri se afișau ca și domeniul de la google.',
      'Unele rezultate la căutarea după număr telefon se afișau fară domeniu sau titlul paginii.',
    ]
  },
  {
    version: '3.14.1',
    releaseDate: '25 octombrie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Butoanele globale se ascundeau la scrol în jos.',
    ]
  },
  {
    version: '3.14',
    releaseDate: '25 octombrie 2026',
    changeNew: [
      'Setare mod compact pe mobile, pentru salvare spațiu vertical.',
      'Posibilitatea de a închide butoanele globale.',
      'Mesaj de eroare când se detectează lipsă permisiuni la extensie.',
    ],
    changeImprove: [
      'Închidere modal cu poze mai ușoară.',
      'Mici ajustări de stil.',
    ],
    changeFix: [
      'La încărcare lentă nu se înregistra extensia pe anunțuri pe pagina de listă.',
    ]
  },
  {
    version: '3.13.1',
    releaseDate: '8 octombrie 2026',
    changeFix: [
      'La mai puțin de 4 poze slider-ul nu funcționa bine.',
    ]
  },
  {
    version: '3.13',
    releaseDate: '8 octombrie 2026',
    changeNew: [
      'Numărul de telefon din anunț se extrage și din descriere, chiar și din formate criptate.'
    ],
    changeImprove: [
      'Schimbat libraria de slider pentru a rezolva varii probleme și inconsistențe în modalul cu poze.'
    ],
    changeFix: [
      'În anumite cazuri numarul de căutrare eșuată pentru poze nu se afișa corect.',
      'Mici probleme de stil.',
    ]
  },
  {
    version: '3.12',
    releaseDate: '6 octombrie 2026',
    changeNew: [
      'Cănd cautarea după poze eșuează pe parte de Google Lens, nu se mai blochează, și acest aspect este afișat sub \'Rezultate poze\'.'
    ],
    changeImprove: [],
    changeFix: []
  },
  {
    version: '3.11',
    releaseDate: '2 octombrie 2026',
    changeNew: [
      'Zoom pentru poze din slider.',
    ],
    changeImprove: [
      'Poze mai mari în slider pe mobil.',
      'Afișare îmbunătățită a sliderului când există o singură imagine.',
      'Rezultatele pozelor și butonul de căutare după imagini sunt ascunse când anunțul nu are poze.',
    ],
    changeFix: [
      'Prioritizarea incorectă a linkurilor nimfomane când rezultatele conțin linkuri de redirecționare.',
      'Datele anunțurilor nu erau interpretate corect după schimbări facute de publi24.',
    ]
  },
  {
    version: '3.10',
    releaseDate: '26 septembrie 2026',
    changeNew: [
      'Filtru \'Exclus\' pentru a ascunde anunțuri din anumite orașe/sectoare. Apare numai cănd filtrul de județ este selectat dar cel de oraș de la publi24 nu este selectat.',
    ],
    changeImprove: [
      'Mai multe rezultate inutile filtrate la cautarea dupa telefon.',
      'Mai multe domenii de listare escorte categorizate pentru cautarea dupa poze.'
    ],
    changeFix: []
  },
  {
    version: '3.9',
    releaseDate: '19 septembrie 2026',
    changeNew: [],
    changeImprove: [
      'Mai multe rezultate inutile filtrare la cautarea dupa telefon.',
      'Mai multe domenii de listare escorte categorizate pentru cautarea dupa poze.'
    ],
    changeFix: []
  },
  {
    version: '3.8.3',
    releaseDate: '13 septembrie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Linkuri afișate la rezultate fără titlul paginii pe desktop cu varianta nou de funcționare Google',
    ]
  },
  {
    version: '3.8.2',
    releaseDate: '29 august 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Linkuri și texte incorecte în rezultatele de la căutarea de telefon pe Google.',
    ]
  },
  {
    version: '3.8',
    releaseDate: '21 august 2026',
    changeNew: [
      'Randomizarea mesajului predefinit de WhatsApp printr-un emoji sau caracter la sfârșit, activată implicit în setări.'
    ],
    changeImprove: [],
    changeFix: [
      'Setarea \'Singur anunț\' ascundea toate anunțurile cănd acestea erau afișate prin duplicate de la \'inspector\'.',
    ]
  },
  {
    version: '3.7',
    releaseDate: '17 august 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Probleme la detectarea lipsei rezultatelor la căutarea dupa poze.',
      'Paginare incorectă la modalul cu duplicate, când sursa datelor era \'inspector\' și și locală.',
    ]
  },
  {
    version: '3.5',
    releaseDate: '9 august 2026',
    changeNew: [
      'Curățarea progresivă a datelor vechi atunci când se atinge limita spațiului de stocare.',
    ],
    changeImprove: [
      'Curățarea automată a datelor vechi îmbunătățită din nou.',
      'Duplicatele locale care nu apar pe \'inspector-escort.com\' sunt afișate în modalul de duplicate.',
      'Linkurile Publi24 care duc la paginile de listare sunt acum colorate în gri în rezultatele de imagini.',
      'Procentul spațiului de stocare folosit, afișat în setări, este mai exact.',
      'Mai multe domenii de escorte categorizate.',
    ],
    changeFix: []
  },
  {
    version: '3.4',
    releaseDate: '6 iulie 2026',
    changeNew: [
      'Afiș procent spațiu de stocare folosit, în setări.',
    ],
    changeImprove: [
      'Scos acțiunea \'ascunde toate\' din modalul de duplicate.',
      'Curățare automată date vechi îmbunătățită.',
    ],
    changeFix: [
      'Erori la încărcarea anunțurilor duplicate nu se arătau când sursa era inspector.'
    ]
  },
  {
    version: '3.3.1',
    releaseDate: '25 aprilie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Integrare inspector-escorte.com pe Firefox.'
    ]
  },
  {
    version: '3.3',
    releaseDate: '22 aprilie 2026',
    changeNew: [
      'Integrare cu inspector-escorte.com pentru duplicate și căutare după telefon.',
      'Paginare anunțuri in modalul de duplicate și căutare după telefon, cănd sunt mai mult de 15 anunțuri.'
    ],
    changeImprove: [
      'Tutorial cu alertă și opțiuni în mod incognito.'
    ],
    changeFix: []
  },
  {
    version: '3.2.2',
    releaseDate: '29 aprilie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Anumite anunțuri vechi își pierdeau datele.',
    ]
  },
  {
    version: '3.2.1',
    releaseDate: '25 aprilie 2026',
    changeNew: [],
    changeImprove: [],
    changeFix: [
      'Scroll la anunț după căutare și redeschidere modaluri pe ios.',
      'Date vechi foloseau prea mult spațiu de stocare. Curățare automată.',
    ]
  },
  {
    version: '3.2',
    releaseDate: '20 aprilie 2026',
    changeNew: [],
    changeImprove: [
      'Tratat finalul listei pentru \'următorul anunț vizibil\'.',
      'Nu se mai face scroll sus la apăsare pe \'următorul\'.',
      'Culegere alternativă a rezultatelor pe anumite dispozitive de pe Google Lens.',
      'Spinner sub rezultate când se caută după poze sau telefon.',
      'Filtrarea rezultatelor care duc la liste de Publi24.',
      'Domenii străine noi clasificate pentru rezultatele după poze.',
    ],
    changeFix: [
      'Stil pe modalul istoric de verziuni.',
      'Ascuns elementele noi conflictuale de pe anunțurile premium, pe mobil.',
    ]
  },
  {
    version: '3.1',
    releaseDate: '7 aprilie 2026',
    changeNew: [
      'Formular de \'Feedback\'.',
      'Analitică V2.',
    ],
    changeImprove: [
      'Scroll lin la acțiunea \'următorul anunț vizibil\'.',
      'Buton global când \'următorul anunț vizibil\' este activat.',
      'Schimbări minore de stil.',
    ],
    changeFix: [
      'Încadrare corecată la inspector-escorte.com la rezultate poze.'
    ]
  },
  {
    version: '3.0.1',
    releaseDate: '16 martie 2026',
    changeFix: [
      'Culoare incorectă la textul din modalul istoric de verziuni.',
    ]
  },
  {
    version: '3.0',
    releaseDate: '16 martie 2026',
    changeImprove: [
      'Filtrare mai bună pe rezultate care duc la aceași anunț.',
      '150 de site-uri suplimentare de tip escort indexate pentru rezultatele căutării de imagini.',
      'Optimizarea mărimi datelor stocate (redus 35%).',
    ],
    changeNew: [
      'Afiș numar de anunțuri ascunse pe pagina la modul \'Focus\'.'
    ],
    changeFix: [
      'Modalul de duplicate se deschidea la navigare pe anunț.',
      'Analiza de poze nu se încărca in toate contextele.',
    ]
  },
  {
    version: '2.42.3',
    releaseDate: '25 ianuarie 2026',
    changeFix: [
      'Configurări noi necesare pentru livrare pe Firefox.',
    ],
  },
  {
    version: '2.42.2',
    releaseDate: '25 ianuarie 2026',
    changeFix: [
      'Rezultate inconsistente sau neculese pe \'căutare telefon\'.',
    ],
  },
  {
    version: '2.42.1',
    releaseDate: '14 ianuarie 2026',
    changeImprove: [
      'Încărcare mai rapidă a UI-ului pe Google search.',
    ],
    changeFix: [
      'Tutorial nefuncțional când mod focus activat.',
      'Animație mai simplă pe \'Rezultate\' când sistemul cere animații reduse.',
      'Aliniere button logo și închidere pe mobil în modalul de poze.',
      'Anumite poze nu se încarcau.',
    ],
  },
  {
    version: '2.42',
    releaseDate: '13 ianuarie 2026',
    changeNew: [
      'Setare nouă: căutare manuală pentru telefon și poze.',
      'Pe Desktop implicit căutare manuală pornită în setări pe poze.',
      'Modal cu explicații la apăsare pe titluri rezultate.',
      'Animație puls când rezultatele sunt actualizate.',
      'Layout nou butoane globale cu logo și meniu.',
      'Tutorial refăcut și adăugat în meniu.',
      'Istoricul versiunilor în meniu.',
      'Separarea anunțurilor active și inactive în modalul de favorite.',
      'Animație pe butonul modalului de favorite la schimbare.',
      'Protecție la ștergerea tuturor pe modalul de favorite.',
      'Reafișare modal la reîncărcarea paginii, îmbunătățind UX pe iOS.',
    ],
    changeImprove: [
      'Modalele se închid la apăsarea înapoi și nu navighează pagina.',
      'Motiv ascundere îmbunătățit.',
      'Redenumire titlurilor de rezultate sub anunț.',
      'Afișare eroare la încărcarea pozelor.',
      'Prevenire limitare rată îmbunătățită și încărcare leneșă imagini.',
      'Afiș mai scurt al link-urilor rezultate pe căutare telefon.',
      'Firefox: scos stilul "neclar" de pe modaluri pentru performanță mai bună.',
    ],
    changeFix: [
      'Înălțimea imaginilor în modalul de imagini.',
      'Căutare poze nefuncțională în pagina anunțului când rulat din modalul de duplicate.',
    ],
  },
  {
    version: '2.41',
    releaseDate: '28 decembrie 2025',
    changeNew: [
      'Colectare date analitice de utilizare (nicio informație personală nu este colectată). Consultați politica de confidențialitate pe GitHub.',
    ],
  },
  {
    version: '2.40',
    releaseDate: '2 decembrie 2025',
    changeNew: [
      'Gestionare mai bună a erorilor și afișare efectivă pentru acțiuni cheie.',
    ],
  },
  {
    version: '2.39.2',
    releaseDate: '1 decembrie 2025',
    changeFix: [
      'Problemă cu încărcarea extensiei pe pagina de listare publi24.',
      'Problemă cu iconița Whatsapp pe Opera.',
      'Problemă cu determinarea locației pentru rezultatele căutării de imagini publi24.',
    ],
  },
  {
    version: '2.39.1',
    releaseDate: '30 noiembrie 2025',
    changeNew: [
      'Indicator de primă apariție / vârstă pentru numărul de telefon (când a fost văzut prima dată de extensie).',
    ],
    changeImprove: [
      '150 de site-uri suplimentare de tip escort indexate pentru rezultatele căutării de imagini.',
      'Încărcare mai rapidă a paginii pentru extensie pe publi24.',
    ],
  },
  {
    version: '2.38',
    releaseDate: '28 noiembrie 2025',
    changeFix: [
      'Compatibilitate cu ultimele modificări de pe paginile de anunțuri pe Publi24.',
    ],
  },
  {
    version: '2.37',
    releaseDate: '13 noiembrie 2025',
    changeNew: [
      'Setări pentru adăugarea unui mesaj WhatsApp predefinit.',
    ],
    changeImprove: [
      'Îmbunătățirea performanței, stabilității și indicatorului vizual la căutarea de imagini.',
      'Remedieri și îmbunătățiri minore.',
    ],
  },
  {
    version: '2.36.1',
    releaseDate: '1 noiembrie 2025',
    changeFix: [
      'Link-uri invalide analizate și afișate la efectuarea căutării de imagini.',
    ],
  },
  {
    version: '2.36',
    releaseDate: '14 octombrie 2025',
    changeNew: [
      'Motive îmbunătățite de ascundere cu categorii principale și subcategorii.',
      'Motiv temporar de ascundere. Va ascunde timp de 15 zile apoi se va reseta.',
      'Motivele poze false și doar deplasări se vor reseta după 90 și, respectiv, 15 zile.',
      'Configurare opțională pentru selectarea categoriei implicite de motiv de ascundere.',
      'Indicator de siguranță circular pentru rezultatele imaginilor, bazat pe domenii sigure / suspicioase / nesigure și timpul căutării.',
    ],
    changeImprove: [
      'Îmbunătățiri minore de funcționalitate și actualizări de stil.',
    ],
  },
  {
    version: '2.35',
    releaseDate: '17 septembrie 2025',
    changeNew: [
      'Include anunț temporar.',
    ],
  },
  {
    version: '2.34',
    releaseDate: '28 august 2025',
    changeNew: [
      'Import și export date în setări. Migrarea datelor între dispozitive diferite.',
    ],
    changeFix: [
      'Remediere detectare lipsă pe trans.',
    ],
  },
  {
    version: '2.33',
    releaseDate: '6 august 2025',
    changeNew: [
      'Adăugată temă care se potrivește cu tema întunecată de pe Publi24.',
      'Numărul de favorite fără anunțuri se afișează acum separat în buton față de cele cu anunțuri.',
      'Setare pentru activarea săriturii peste anunțuri noi, dar ascunse automat când se caută următorul anunț vizibil.',
      'Vârsta, greutatea și înălțimea specifice anunțului au acum prioritate față de cele generale ale telefonului, în cazul anunțurilor duplicate.',
    ],
    changeFix: [
      'Rezultatele imaginilor legate de București de pe Publi24 nu avertizau despre anunțuri active în altă locație.',
    ],
  },
  {
    version: '2.32.3',
    releaseDate: '29 iulie 2025',
    changeFix: [
      'Favoritele fără anunțuri nu se reîmprospătează cu anunțuri când apare anunț pe telefon.',
      'Telefonul și conținutul unui anunț nu sunt reanalizate, cauzând comportament ciudat, în special pe modalul de duplicate care arată numere diferite când numărul se schimbă pe anunț.',
    ],
  },
  {
    version: '2.32.2',
    releaseDate: '25 iulie 2025',
    changeFix: [
      'Anunțurile mai vechi, nevăzute niciodată, ar fi invizibile când deduplicarea anunțurilor este activată în setări.',
      'Butonul de anunț următor ar sări la anunțuri ascunse din cauza deduplicării activate.',
    ],
    changeImprove: [
      'Afișare număr eliminat când se deschide modalul de duplicate, îmbunătățirea formulării.',
    ],
  },
  {
    version: '2.32.1',
    releaseDate: '12 iulie 2025',
    changeNew: [
      'Date pe listarea imaginilor nimfomane.',
    ],
    changeFix: [
      'Duplicatele nu se afișează după căutarea telefonului.',
      'Deduplicarea anunțurilor ascunde toate anunțurile când acestea au aceeași dată.',
      'Ajustări mici ale criteriilor de ascundere automată.',
    ],
  },
  {
    version: '2.32',
    releaseDate: '29 iunie 2025',
    changeNew: [
      'Rezultatele imaginilor de pe site-uri de escortă străine sunt acum colorate în galben și afișează steagul țării înaintea domeniului.',
      'Setări suplimentare: Singur Anunț: Dacă este activat pentru numerele de telefon care au mai multe anunțuri, doar primul se va afișa pe pagina de listare.',
    ],
    changeFix: [
      'Favoritele pot rămâne blocate din cauza schimbărilor de telefon.',
      'Remedieri probleme ale criteriilor de ascundere automată.',
    ],
  },
  {
    version: '2.31',
    releaseDate: '4 iunie 2025',
    changeFix: [
      'Imaginile uneori nu se încarcă pe nimfomane.',
      'Adăugare mesaj pentru rezultate goale pentru lista imaginilor nimfomane.',
      'Remediere auto-filtrare potrivire imagini publi.',
      'Eliminare criteriu auto-ascundere "servicii totale" în favoarea "risc bts".',
    ],
  },
  {
    version: '2.30',
    releaseDate: '31 mai 2025',
    changeNew: [
      'Link-urile de conținut comentarii nimfomane sunt toate făcute clicabile.',
    ],
    changeImprove: [
      'Remedieri minore.',
    ],
  },
  {
    version: '2.29.1',
    releaseDate: '26 mai 2025',
    changeFix: [
      'Remedieri mici de stil.',
    ],
  },
  {
    version: '2.29',
    releaseDate: '25 mai 2025',
    changeNew: [
      'Imaginile pot fi căutate acum pe anunțuri fără număr de telefon.',
      'FUNCȚIE NOUĂ: Imagini subiect pe forumul nimfomane. Listare imagini profil utilizator într-un modal.',
    ],
    changeFix: [
      'Remedieri mici de stil și funcționalitate.',
    ],
  },
  {
    version: '2.28',
    releaseDate: '8 mai 2025',
    changeNew: [
      'Buton specific forum ddc când link în rezultatele căutării.',
    ],
    changeImprove: [
      'Remedieri și îmbunătățiri de stil.',
    ],
  },
  {
    version: '2.27.3',
    releaseDate: '28 aprilie 2025',
    changeFix: [
      'Remediere căutare Google aplicată în contexte nedorite.',
    ],
  },
  {
    version: '2.27.2',
    releaseDate: '28 aprilie 2025',
    changeFix: [
      'Remediere căutare Google nefuncțională.',
    ],
  },
  {
    version: '2.27.1',
    releaseDate: '27 aprilie 2025',
    changeFix: [
      'Remedieri mici de stil.',
      'Remediere duplicate lipsă din favorite.',
    ],
  },
  {
    version: '2.27',
    releaseDate: '26 aprilie 2025',
    changeNew: [
      'Buton de salt la următorul vizibil adăugat în partea de jos a paginii după paginare.',
    ],
    changeImprove: [
      'Performanță îmbunătățită de redare și responsivitate.',
    ],
    changeFix: [
      'Remediere: imaginile webp sunt acum căutabile.',
    ],
  },
  {
    version: '2.26',
    releaseDate: '12 aprilie 2025',
    changeNew: [
      'Utilizatorii noi primesc un mini tutorial.',
      'Mai multe anunțuri pentru același număr de telefon sunt afișate, dacă există, și le poți compara într-un modal.',
      'Ascunderea unui anunț poate fi motivată opțional, anunțurile cu rezultate de imagini de pe site-uri dubioase sunt marcate automat cu motivul imagini furate.',
      'Ascunderea automată a anunțurilor poate fi activată, care poate fi bazată pe mai multe criterii, cum ar fi înălțimea.',
      'Modul focus poate fi activat pentru a vedea doar anunțuri noi, cele pe care le-ai ascuns anterior nu vor apărea deloc.',
      'Favoritele pot fi adăugate și văzute într-un modal, grupate pe locație.',
    ],
    changeImprove: [
      'Mai multe îmbunătățiri în căutarea de link-uri și imagini.',
      'Pe listă, făcând clic pe imaginea anunțului, se afișează direct sliderul fără a părăsi listarea.',
    ],
  },
];
