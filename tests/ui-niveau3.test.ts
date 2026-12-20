import { describe, expect, it } from "vitest";
import { appliquerNiveau3, demarrerNiveau3, politiqueReferenceN3 } from "../src/sim/partie-niveau3";
import { htmlCourbeVibratoire } from "../src/ui/courbe-vib";
import { htmlBandeauCritiquesN3, htmlConsignationN3, htmlFeedbackAccumulation, htmlSynoptiqueN3 } from "../src/ui/niveau3";
import { enregistrerRonde, etatVibratoireInitial, oublierRonde } from "../src/sim/vibratoire-n3";
import { photoLigneN3 } from "../src/sim/ligne-n3";
import { ORDRE_ETAPES } from "../src/sim/consignation-n3";

describe("interface niveau 3", () => {
  it("affiche le bandeau Critiques 7/7 avec une pastille par pièce", () => {
    const partie = demarrerNiveau3("ui-critiques", "Ada");
    const html = htmlBandeauCritiquesN3(partie);
    expect(html).toContain("Critiques 7/7");
    expect(html.match(/pastille-critique/g)?.length).toBe(7);
    expect(html).toContain("REM-01");
  });

  it("dessine la courbe vibratoire avec seuils et ronde oubliée", () => {
    let vib = etatVibratoireInitial("ui-vib");
    vib = enregistrerRonde(vib, 1);
    vib = oublierRonde(vib, 2);
    vib = enregistrerRonde(vib, 3);
    const html = htmlCourbeVibratoire(vib.courbe, 3);
    expect(html).toContain("alerte 4,5");
    expect(html).toContain("critique 7,1");
    expect(html).toContain("ronde oubliée");
    expect(html).toContain("<svg");
  });

  it("montre le synoptique, les réservoirs d'accumulation et le feedback absorbé / répercuté", () => {
    const partie = demarrerNiveau3("ui-ligne", "Ada");
    const photo = photoLigneN3([], 80);
    const synoptique = htmlSynoptiqueN3(partie, photo);
    expect(synoptique).toContain("reservoir");
    expect(synoptique).toContain("A_ligne");
    expect(synoptique).toContain("Ao");
    const feedback = htmlFeedbackAccumulation(photo);
    expect(feedback).toContain("Absorbé / répercuté");
    expect(feedback).toContain("10 min");
  });

  it("bloque l'intervention tant que les 4 cartes de consignation ne sont pas dans l'ordre", () => {
    let partie = demarrerNiveau3("consigne", "Ada");
    partie = appliquerNiveau3(partie, { type: "goulot", equipement: "REM" });
    for (let garde = 0; garde < 40 && partie.phase !== "consignation" && partie.phase !== "termine"; garde += 1) {
      if (partie.phase === "planifier") partie = appliquerNiveau3(partie, politiqueReferenceN3(partie));
      else if (partie.phase === "evenements") partie = appliquerNiveau3(partie, { type: "lire" });
      else if (partie.phase === "bilan") {
        if (partie.bilan && (partie.bilan.preuve && !partie.bilan.preuve.resolu || partie.bilan.questions.some((q) => !q.resolu) || partie.bilan.atelier && !partie.bilan.atelier.resolu)) {
          partie = appliquerNiveau3(partie, politiqueReferenceN3(partie));
        } else partie = appliquerNiveau3(partie, { type: "tour-suivant" });
      } else break;
    }
    expect(partie.phase).toBe("consignation");
    const html = htmlConsignationN3(partie);
    expect(html).toContain("Consigner");
    expect(html).toContain("Électrique");
    expect(html).toContain("Les deux");
    expect(html.match(/data-etape=/g)?.length).toBe(4);
    expect(html).toContain("Intervenir sans consigner");
    const type = partie.consignation.session?.typeRequis ?? "les_deux";
    partie = appliquerNiveau3(partie, { type: "consignation-type", consignation: type });
    for (const etape of ORDRE_ETAPES) partie = appliquerNiveau3(partie, { type: "consignation-etape", etape });
    expect(partie.phase).toBe("intervenir");
  });
});
