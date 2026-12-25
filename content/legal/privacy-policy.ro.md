# Politica de confidențialitate – FESTIVAL OS

**Ultima actualizare:** 25 decembrie 2026

> \*\*Notă despre demo.\*\* FESTIVAL OS este un prototip realizat pentru hackathonul Hackstage. Versiunea pe care o folosești rulează cu \*\*date demonstrative și simulări controlate\*\*. Nu este conectată la senzori, CCTV sau sistemele operaționale ale vreunui festival. \*\*Te rugăm să nu introduci date personale reale despre participanți, pacienți sau alte persoane.\*\*

## 1\. Cine suntem

FESTIVAL OS este o platformă de management operațional pentru organizatorii de festivaluri. Conectează echipele din teren, managerii și departamentele într-un singur centru de comandă (hartă 3D, gestionarea incidentelor, triaj AI, aplicație de teren și istoric de audit).

Această politică este oferită de **echipa FESTIVAL OS**. Contact: **festivalos@demo.com**

**Rolul nostru.** În demo, noi decidem cum sunt folosite conturile și datele demonstrative, deci suntem *operator*. Într-o implementare reală, organizatorul festivalului decide ce date se colectează despre echipele sale și despre incidente și este *operatorul*. FESTIVAL OS ar prelucra datele în numele lui, ca *persoană împuternicită*, pe baza unui acord de prelucrare a datelor (DPA) semnat cu fiecare organizator.

## 2\. Cui se aplică această politică

* Managerilor și coordonatorilor care folosesc Command Center
* Membrilor echipelor din teren (securitate, medical, logistică) care folosesc Field App
* Persoanelor menționate în rapoartele de incident, de exemplu participanți la festival

FESTIVAL OS este un instrument pentru personalul festivalului. Nu este o aplicație pentru participanți și nu este destinat persoanelor sub 16 ani.

## 3\. Ce date prelucrăm

|Categorie|Exemple|De ce|
|-|-|-|
|**Date de cont**|Nume, adresă de email, rol, echipă, departament|Pentru autentificare, pentru a arăta cine răspunde de fiecare sarcină și pentru istoricul de audit|
|**Locația echipelor din teren**|Poziția pe harta festivalului cât timp Field App este activă în timpul turei|Pentru a arăta echipele disponibile pe hartă și a trimite cea mai apropiată echipă la un incident|
|**Rapoarte de incident**|Descriere, locație, oră, gravitate, status, echipa desemnată, acțiuni luate|Pentru triajul incidentelor, coordonarea intervenției și păstrarea istoricului deciziilor|
|**Poze și fișiere atașate**|Fotografii sau fișiere adăugate la un raport|Pentru ca managerii să înțeleagă incidentul|
|**Date tehnice**|Adresă IP, tipul dispozitivului și al browserului, jurnale de erori|Pentru funcționarea, securitatea și depanarea serviciului|
|**Date offline**|Rapoarte salvate pe dispozitiv când nu există conexiune|Ca rapoartele să nu se piardă; sunt trimise la reconectare|

**Date sensibile.** Un raport de incident poate descrie starea de sănătate a cuiva, de exemplu o urgență medicală. Conform GDPR, aceasta este o categorie specială de date. Rapoartele trebuie să descrie doar ce e necesar pentru intervenție și să nu includă numele unui participant decât dacă este nevoie. Pozele trebuie să evite persoanele identificabile, dacă nu sunt necesare pentru incident.

**Locația.** Locația este colectată doar cât timp Field App este deschisă și ești în tură. Nu este urmărită în afara festivalului sau după terminarea turei.

## 4\. Temeiuri legale (GDPR)

* **Demo:** interesul nostru legitim de a demonstra produsul (art. 6 alin. (1) lit. f) și consimțământul tău, acolo unde îl cerem (art. 6 alin. (1) lit. a).
* **Implementări reale, stabilite de organizator:** interesul legitim al organizatorului de a desfășura un eveniment sigur și contractele sale de muncă sau de servicii cu personalul (art. 6 alin. (1) lit. b și f); obligații legale privind siguranța evenimentelor (art. 6 alin. (1) lit. c); iar pentru urgențe medicale, protejarea intereselor vitale ale unei persoane (art. 6 alin. (1) lit. d și art. 9 alin. (2) lit. c).

## 5\. Cum folosim AI

Rapoartele de incident pot fi trimise către un model AI (furnizat de **Groq**) care propune o prioritate, identifică incidente similare și sugerează acțiuni.

* **AI-ul recomandă, un om decide.** Fiecare recomandare este acceptată, modificată sau respinsă de un manager.
* Nu folosim AI pentru a lua despre tine decizii care produc efecte juridice sau efecte similare semnificative (art. 22 GDPR).
* Nu folosim datele din rapoarte pentru a antrena modele AI.

## 6\. Cu cine împărtășim datele

Nu vindem date personale. Le împărtășim doar cu furnizorii care fac posibilă funcționarea FESTIVAL OS:

|Furnizor|Rol|
|-|-|
|**Supabase**|Baza de date, autentificare și actualizări în timp real|
|**Vercel**|Găzduirea aplicației web|
|**Groq**|Analiza AI a rapoartelor de incident|

Într-o implementare reală, datele sunt vizibile și personalului autorizat al organizatorului, în funcție de rol.

**Transferuri în afara UE.** Unii furnizori pot prelucra date în afara Spațiului Economic European, de exemplu în Statele Unite. În aceste cazuri ne bazăm pe garanții recunoscute de GDPR, cum ar fi Cadrul UE-SUA privind protecția datelor (Data Privacy Framework) sau clauzele contractuale standard, după caz pentru fiecare furnizor.

## 7\. Cât timp păstrăm datele

* **Demo:** datele demonstrative sunt resetate periodic și șterse după hackathon.
* **Implementări reale:** perioada de păstrare este stabilită de organizator în DPA. Ca punct de plecare, locația în timp real este păstrată doar cât e necesar pentru eveniment, iar rapoartele de incident și istoricul de audit sunt păstrate **12 luni** după eveniment.
* **Datele offline** de pe dispozitiv sunt șterse după sincronizare.

## 8\. Securitate

Datele sunt transmise prin conexiuni criptate (HTTPS). Accesul este limitat în funcție de rol, astfel încât fiecare vede doar ce îi trebuie. Fiecare decizie și intervenție este înregistrată în istoricul de audit.

## 9\. Drepturile tale

Conform GDPR, poți cere:

* să vezi datele pe care le deținem despre tine (acces);
* să le corectăm (rectificare);
* să le ștergem (ștergere);
* să limităm modul în care sunt folosite (restricționare);
* să le primești într-un format portabil (portabilitate);
* să te opui prelucrării bazate pe interes legitim;
* să îți retragi oricând consimțământul, acolo unde prelucrarea se bazează pe consimțământ.

Scrie-ne la **festivalos@demo.com**. Într-o implementare reală, vom transmite cererea organizatorului festivalului, care este responsabil să îți răspundă.

Ai și dreptul să depui o plângere la autoritatea de protecție a datelor. În România, aceasta este **Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP)**, www.dataprotection.ro.

## 10\. Cookie-uri

FESTIVAL OS folosește doar cookie-urile și spațiul de stocare local necesare funcționării aplicației, de exemplu pentru a te menține autentificat și pentru a salva rapoarte offline. Nu folosim cookie-uri de publicitate sau de urmărire.

## 11\. Modificări

Putem actualiza această politică pe măsură ce produsul evoluează. Data de la început arată ultima versiune.

## 12\. Contact

Echipa FESTIVAL OS – **festivalos@demo.com**

