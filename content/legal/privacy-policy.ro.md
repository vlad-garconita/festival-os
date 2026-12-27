# Politica de confidențialitate – FESTIVAL OS (demo)

**Ultima actualizare:** 27 decembrie 2026

> **Acesta este un demo. Te rugăm să nu introduci date personale reale.**
> Informațiile pe care le trimiți pot fi văzute de alte persoane. Nu există conturi protejate prin parolă, iar pozele pot fi deschise de oricine are linkul lor. Folosește doar nume, rapoarte și imagini inventate.

## 1. Cine suntem

FESTIVAL OS este un prototip de platformă operațională pentru organizatorii de festivaluri, realizat de **echipa FESTIVAL OS**. Echipa este responsabilă pentru datele prelucrate în acest demo.

Contact: **festivalos.team@gmail.com**

Demo-ul folosește date fictive despre festival. Nu este conectat la sistemele reale ale vreunui festival și nu este destinat persoanelor sub 16 ani.

## 2. Ce date folosește demo-ul

| Date | Ce includ |
|---|---|
| **Sesiunea** | Numele pe care îl scrii (maximum 30 de caractere), rolul și departamentul sau echipa. Nu cerem adresă de email, număr de telefon sau parolă. |
| **Rapoarte de incident** | Titlu, descriere, categorie, severitate, zonă, oră, stare și numele persoanei care raportează |
| **Poze** | Imaginile pe care le atașezi la un raport |
| **Locație** | Un pin opțional pe harta festivalului, pus manual sau din GPS-ul telefonului, când apeși butonul |
| **Jurnalul de activitate** | Acțiunile legate de incidente, cu ora, echipa și numele persoanei care le-a făcut |
| **Apeluri vocale** | Numele, rolurile și echipele participanților, ora intrării, starea microfonului și date de rețea, inclusiv adrese IP |
| **Scanări de brățări** | Numărul de serie al cipului NFC. Dacă scanarea este legată de un incident, jurnalul reține și codul brățării, motivul, echipa, ora și numele persoanei care a scanat. |
| **Date tehnice** | Adresa IP și datele cererilor necesare funcționării site-ului. Jurnalele serverului nostru conțin o formă scurtată și codificată (hash) a adresei IP, pagina cerută, rezultatul și uneori ID-ul și severitatea unui incident. |

**Locația.** Aplicația nu îți urmărește poziția în timp real. Odată cu raportul se trimite doar punctul de pe harta festivalului, nu latitudinea și longitudinea din GPS. Dacă harta este legată de un loc real, punctul poate totuși corespunde destul de precis unei poziții reale.

**Brățările.** Profilurile de vizitatori afișate după scanare (nume, vârstă, bilet, acces și date medicale) sunt fictive și incluse în aplicație. Aplicația citește doar numărul de serie al cipului, nu și conținutul lui.

**Date despre sănătate.** Te rugăm să nu incluzi informații reale despre sănătatea cuiva în rapoarte, poze sau apeluri.

## 3. De ce le folosim

Folosim aceste date ca aplicația să funcționeze și să poată fi prezentată: pentru afișarea și coordonarea incidentelor, conectarea apelurilor, jurnalul de activitate, modul offline și securitatea serviciului.

Temeiul legal este interesul nostru legitim de a prezenta și a proteja prototipul (art. 6 alin. (1) lit. f) din GDPR). Accesul la locație, microfon și NFC este opțional, iar permisiunile sunt controlate de dispozitivul sau browserul tău. Le poți refuza sau dezactiva din setările acestuia.

## 4. Cine poate vedea datele

- **Alte persoane care folosesc demo-ul.** Rolurile se aleg liber și nu sunt verificate, deci limitele pe roluri din interfață nu protejează datele.
- **Persoane din afara aplicației.** Rapoartele și jurnalul de activitate pot fi citite de oricine folosește cheia publică a bazei de date a site-ului. Pozele pot fi deschise de oricine are linkul lor.
- **Participanții la apeluri.** Apelurile sunt destinate directorului, managerilor și echipelor trimise la un incident, dar limita se aplică doar în interfață. Dispozitivele participanților pot vedea adresele IP ale celorlalți.

## 5. AI și trimiterea automată a echipelor

Demo-ul folosește **Groq** pentru analiza incidentelor și pentru concluziile din raportul zilnic.

**Ce se trimite:** detaliile incidentului, inclusiv descrierea, zona și ora; detalii despre incidente apropiate; numele, rolul, disponibilitatea și distanța echipelor; contextul festivalului; textele scrise de manageri și un rezumat al analizei anterioare, dacă există. Raportul zilnic folosește cifre operaționale și detalii despre incidente, fără descrieri.

**Ce nu se trimite:** pozele, pinul de locație, coordonatele GPS și câmpul cu numele persoanei care raportează. Dacă cineva scrie un nume într-o descriere sau într-un text al managerului, acel nume ajunge la Groq.

**Trimiterea automată:** la incidentele cu severitate ridicată sau critică, aplicația trimite automat o echipă, fără să aștepte aprobarea unui manager. Celelalte incidente au nevoie de aprobarea unui manager.

## 6. Apeluri vocale și dictare

**Apelurile** nu sunt înregistrate sau transcrise de aplicație. Sunetul circulă direct între dispozitive, criptat. Supabase ajută la conectarea participanților, iar serverele Google și Cloudflare primesc date de rețea, inclusiv adrese IP, pentru stabilirea legăturii.

**Dictarea** folosește serviciul de recunoaștere vocală al browserului tău. În funcție de browser, vocea poate fi trimisă furnizorului acestuia, de exemplu Google sau Apple. Aplicația noastră primește doar textul. Pentru sunet se aplică politica de confidențialitate a furnizorului.

## 7. Servicii care primesc date

| Serviciu | Rol |
|---|---|
| **Vercel** | Găzduiește site-ul |
| **Supabase** | Stochează datele, oferă actualizări în timp real și conectează apelurile |
| **Groq** | Analiza AI |
| **Google și Cloudflare** | Ajută la stabilirea apelurilor vocale |
| **Furnizorul de recunoaștere vocală al browserului** | Dictarea, doar dacă o folosești |

Nu vindem date personale, iar aplicația nu conține instrumente de publicitate sau de analiză a traficului. Unele dintre aceste servicii pot prelucra date în afara Spațiului Economic European, inclusiv în Statele Unite.

## 8. Ce rămâne pe dispozitivul tău

Aplicația nu setează cookie-uri. Folosește spațiul de stocare al browserului ca să poată funcționa offline. Acesta poate include:

- sesiunea: nume, rol, departament și echipă;
- ciorne, rapoarte netrimise și poze netrimise;
- o copie a incidentelor deschise, a ultimelor 100 de incidente rezolvate și a cel mult 3.000 de intrări din jurnal, inclusiv nume;
- coordonatele GPS reale folosite pentru a lega harta de un loc, dacă funcția a fost folosită;
- brățările asociate, concluziile AI, codul directorului, notificările și preferințele de afișare;
- paginile și fișierele aplicației necesare offline.

„Ieși din tură” șterge doar sesiunea. Pentru a șterge restul, elimină datele acestui site din setările browserului. **Rapoartele care nu au fost trimise se vor pierde.**

## 9. Cât timp păstrăm datele

Ciornele și elementele netrimise sunt șterse de pe dispozitiv după trimitere. Celelalte date de pe dispozitiv nu au termen de expirare și rămân până le ștergi.

Rapoartele, pozele și intrările din jurnal stocate online nu se șterg automat. Rămân până când le șterge echipa. Ne poți cere să ștergem ceva ce ai trimis.

## 10. Drepturile tale

Ne poți cere acces la datele tale personale, corectarea, ștergerea sau restricționarea lor. Te poți și opune folosirii lor. Scrie-ne la **festivalos.team@gmail.com** și spune-ne numele folosit și aproximativ când ai folosit demo-ul, ca să putem găsi datele.

Poți depune și o plângere la autoritatea de protecție a datelor. În România, aceasta este **ANSPDCP**: www.dataprotection.ro.

## 11. Modificări

Această politică descrie demo-ul actual. O vom actualiza dacă aplicația se schimbă și înainte ca produsul să fie folosit cu festivaluri reale sau date personale reale.
