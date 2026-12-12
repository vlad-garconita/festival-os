// Ce poate face raportorul până ajunge ajutorul. Texte fixe, alese după cuvinte din raport:
// AI-ul nu scrie sfaturi medicale. Merg și fără internet. Sursele sunt în docs/EMERGENCY_DISPATCH.md.

export interface EmergencyAdvice {
  title: string;
  steps: string[];
}

const RULES: { match: RegExp; advice: EmergencyAdvice }[] = [
  {
    match: /electrocut|curentat/,
    advice: {
      title: "Electrocutare",
      steps: [
        "Nu atinge persoana cât timp e în contact cu sursa de curent.",
        "Oprește curentul, dacă poți fără risc, și ține lumea departe.",
        "Sună la 112.",
        "După ce curentul e oprit: dacă nu respiră normal, apasă tare și repede în mijlocul pieptului.",
      ],
    },
  },
  {
    match: /inco\w{1,5}ient|lesin|nu (mai )?(respir|raspund|reactioneaz|are puls)|stop cardiac|resuscit/,
    advice: {
      title: "Persoană care nu răspunde",
      steps: [
        "Sună la 112 și pune telefonul pe difuzor.",
        "Vorbește-i și uită-te dacă respiră normal.",
        "Nu respiră normal: apasă tare în mijlocul pieptului, 5–6 cm adâncime, de 100–120 de ori pe minut, cu cât mai puține pauze.",
        "Trimite pe cineva după un defibrilator și folosește-l imediat ce ajunge.",
        "Respiră normal și nu e lovită: întoarce persoana pe o parte și stai lângă ea.",
      ],
    },
  },
  {
    match: /convulsi|epilep/,
    advice: {
      title: "Convulsii",
      steps: [
        "Pune ceva moale sub cap și îndepărtează obiectele din jur.",
        "Nu ține persoana cu forța și nu îi pune nimic în gură.",
        "Notează ora la care au început.",
        "Sună la 112 dacă e prima criză, dacă trece de 5 minute sau dacă respiră greu.",
        "După ce se opresc, întoarce persoana pe o parte și stai lângă ea.",
      ],
    },
  },
  {
    match: /sanger|hemorag|injunghi|s-a taiat/,
    advice: {
      title: "Sângerare puternică",
      steps: [
        "Sună la 112 și pune telefonul pe difuzor.",
        "Apasă ferm, direct pe rană, cu un pansament sau o haină curată.",
        "Nu ridica mâna ca să verifici. Continuă să apeși până vine ajutorul.",
      ],
    },
  },
  {
    match: /imbulz|strivi|busculad|calcat in picioare|aglomerat|multimea/,
    advice: {
      title: "Mulțime care împinge",
      steps: [
        "Nu intra în mulțime. Rămâi la margine, unde poți fi văzut.",
        "Oprește-i pe cei care mai vor să intre și trimite-i pe alt drum.",
        "Ține libere ieșirile și drumul echipelor de intervenție.",
        "Sună la 112 dacă cineva e căzut, prins sau nu poate respira.",
      ],
    },
  },
  {
    match: /\binec\w* cu\b|sufoc|s-a inecat mancand/,
    advice: {
      title: "Persoană care se îneacă cu ceva",
      steps: [
        "Îndeamn-o să tușească.",
        "Dacă nu poate tuși: până la 5 lovituri între omoplați, apoi până la 5 apăsări bruște sub coaste.",
        "Dacă nu s-a desfundat, sună la 112 și continuă, câte 5 și 5.",
        "Dacă nu mai răspunde, apasă tare și repede în mijlocul pieptului.",
      ],
    },
  },
  {
    match: /\binec|cazut\w* in (apa|mare)/,
    advice: {
      title: "Persoană în pericol în apă",
      steps: [
        "Sună la 112 și cheamă salvamarul.",
        "Nu intra în apă dacă nu ești instruit. Aruncă un colac sau ceva care plutește.",
        "Pe mal, dacă nu respiră normal, începe resuscitarea: 112 te ghidează la telefon.",
      ],
    },
  },
  {
    match: /incendiu|\bfoc(ul)?\b|flacar|explozi|miroase a gaz|scurgere de gaz/,
    advice: {
      title: "Foc sau pericol de explozie",
      steps: [
        "Îndepărtează-te și ia-i cu tine pe cei din jur.",
        "Sună la 112 de la distanță sigură.",
        "Ține lumea departe și lasă liber drumul pompierilor.",
        "Nu te întoarce după lucruri.",
      ],
    },
  },
  {
    match: /durer\w* (puternic\w* |mare |mari )?(in|de) piept|infarct/,
    advice: {
      title: "Durere în piept",
      steps: [
        "Sună la 112.",
        "Așază persoana într-o poziție comodă și liniștește-o.",
        "Nu o lăsa singură.",
        "Dacă nu mai răspunde și nu respiră normal, apasă tare și repede în mijlocul pieptului.",
      ],
    },
  },
  {
    match: /alergi|anafila/,
    advice: {
      title: "Reacție alergică gravă",
      steps: [
        "Sună la 112.",
        "Dacă are la ea un stilou cu adrenalină, ajut-o să îl folosească imediat, în partea din afară a coapsei.",
        "Ține persoana întinsă. Dacă respiră greu, o poți așeza în șezut.",
      ],
    },
  },
  {
    match: /insolati|soc termic|supraincalzi/,
    advice: {
      title: "Supraîncălzire",
      steps: [
        "Sună la 112 dacă persoana e confuză sau nu răspunde.",
        "Mut-o la umbră și scoate-i hainele groase.",
        "Răcește-o cu apă rece, gheață sau vânt și continuă până vine ajutorul.",
      ],
    },
  },
  {
    match: /\barma\b|\barme\b|cutit|bataie|batut|altercat|agresiv|agresiune/,
    advice: {
      title: "Violență",
      steps: [
        "Nu interveni fizic. Păstrează distanța.",
        "Sună la 112 dacă există arme sau răniți.",
        "Îndepărtează-i pe cei din jur și ține minte încotro pleacă agresorii.",
      ],
    },
  },
];

const GENERAL: EmergencyAdvice = {
  title: "Urgență",
  steps: [
    "Ai grijă întâi de siguranța ta.",
    "Sună la 112 dacă viața cuiva e în pericol.",
    "Ține lumea departe și lasă liber drumul echipelor.",
    "Rămâi aproape, la loc sigur, ca să arăți echipei unde e problema.",
  ],
};

export function adviceFor(text: string): EmergencyAdvice {
  const plain = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  return RULES.find((rule) => rule.match.test(plain))?.advice ?? GENERAL;
}
