import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DIAGNOSTICS } from "../src/sim/diagnostic-n2";
import { usine } from "../src/sim/usine";
import { joindreBase } from "../src/narration/images";
import {
  cheminIllustrationPanne,
  diagnosticMasqueLeMode,
  fichierIllustrationPanne,
  htmlIllustrationPanne,
  libelleIllustrationPanne,
} from "../src/ui/illustration-panne";

const modes = usine.equipements.flatMap((eq) =>
  eq.modes.map((mode) => ({ idMode: mode.id_mode, eqId: eq.id_equipement, designation: mode.designation })),
);

describe("illustrations de pannes", () => {
  it("relie les 13 id_mode d'usine.json à un WebP existant", () => {
    expect(modes).toHaveLength(13);
    expect(DIAGNOSTICS).toHaveLength(13);
    for (const mode of modes) {
      const fichier = fichierIllustrationPanne(mode.idMode);
      expect(fichier).toBe(`panne-${mode.idMode.toLowerCase()}.webp`);
      expect(cheminIllustrationPanne(mode.idMode)).toBe(`assets/img/${fichier}`);
      expect(existsSync(`public/assets/img/${fichier}`), fichier).toBe(true);
      expect(existsSync(`assets-src/${fichier.replace(/\.webp$/, ".png")}`), mode.idMode).toBe(true);
    }
    expect(joindreBase("/jeu-maintenance-bts/", cheminIllustrationPanne("REM-M1"))).toBe(
      "/jeu-maintenance-bts/assets/img/panne-rem-m1.webp",
    );
  });

  it("n'écrit pas le mode dans le libellé tant que le diagnostic n'est pas résolu", () => {
    const ouvert = { etape: "famille" as const };
    const modeOuvert = { etape: "mode" as const };
    const resolu = { etape: "resolu" as const };
    expect(diagnosticMasqueLeMode(ouvert)).toBe(true);
    expect(diagnosticMasqueLeMode(modeOuvert)).toBe(true);
    expect(diagnosticMasqueLeMode(resolu)).toBe(false);
    expect(diagnosticMasqueLeMode(null)).toBe(false);

    for (const mode of modes) {
      for (const diagnostic of [ouvert, modeOuvert]) {
        const libelle = libelleIllustrationPanne(mode.idMode, mode.eqId, diagnostic);
        const html = htmlIllustrationPanne(mode.idMode, mode.eqId, diagnostic);
        expect(libelle.toLowerCase()).not.toContain(mode.idMode.toLowerCase());
        expect(libelle.toLowerCase()).not.toContain(mode.designation.toLowerCase());
        expect(libelle).toMatch(/symptômes visibles/i);
        expect(html).toContain(`alt="${libelle}"`);
        expect(html).toContain(`panne-${mode.idMode.toLowerCase()}.webp`);
        expect(html.toLowerCase()).not.toContain(mode.designation.toLowerCase());
        expect(html).not.toContain(mode.idMode);
      }
      const apres = libelleIllustrationPanne(mode.idMode, mode.eqId, resolu);
      expect(apres).toContain(mode.designation);
    }
  });
});
