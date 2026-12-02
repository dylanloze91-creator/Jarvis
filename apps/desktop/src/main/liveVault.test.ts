import { createCipheriv, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SCRIPT_OUVRIR_CLE, clairDuCoffreDeLive, cleProtegeeDeLocalState, ouvrirV10 } from './liveVault.js';

/** Un texte chiffré comme le fait `safeStorage` sous Windows : « v10 », nonce, corps, sceau. */
function fermerV10(clair: string, cle: Buffer): Buffer {
  const nonce = randomBytes(12);
  const chiffre = createCipheriv('aes-256-gcm', cle, nonce);
  const corps = Buffer.concat([chiffre.update(clair, 'utf8'), chiffre.final()]);
  return Buffer.concat([Buffer.from('v10'), nonce, corps, chiffre.getAuthTag()]);
}

function localState(protegee: Buffer): string {
  return JSON.stringify({ os_crypt: { encrypted_key: Buffer.concat([Buffer.from('DPAPI'), protegee]).toString('base64') } });
}

describe('coffre de Jarvis Live lu depuis Jarvis Test', () => {
  const cle = randomBytes(32);
  const protegee = Buffer.from('cle-protegee-par-windows');
  const clair = JSON.stringify({ version: 1, secrets: { searchApiKey: 'cle-inventee-pour-l-essai' } });

  it('retrouve la clé protégée dans Local State, et rien si le fichier n’en a pas', () => {
    expect(cleProtegeeDeLocalState(localState(protegee))?.equals(protegee)).toBe(true);
    expect(cleProtegeeDeLocalState('{}')).toBeNull();
    expect(cleProtegeeDeLocalState('pas du json')).toBeNull();
    expect(cleProtegeeDeLocalState(JSON.stringify({ os_crypt: { encrypted_key: Buffer.from('AUTRE').toString('base64') } }))).toBeNull();
  });

  it('ouvre un texte « v10 » avec la bonne clé, jamais avec une autre ni s’il est abîmé', () => {
    const ferme = fermerV10(clair, cle);
    expect(ouvrirV10(ferme, cle)).toBe(clair);
    expect(ouvrirV10(ferme, randomBytes(32))).toBeNull();
    const abime = Buffer.from(ferme);
    abime[abime.length - 1] = abime[abime.length - 1]! ^ 1;
    expect(ouvrirV10(abime, cle)).toBeNull();
    expect(ouvrirV10(Buffer.from('v11abc'), cle)).toBeNull();
    expect(ouvrirV10(ferme, cle.subarray(0, 16))).toBeNull();
  });

  it('rend le clair du coffre quand Windows rouvre la clé, et efface la clé ensuite', async () => {
    const rendue = Buffer.from(cle);
    const vu: Buffer[] = [];
    const resultat = await clairDuCoffreDeLive(localState(protegee), fermerV10(clair, cle), async (p) => {
      vu.push(p);
      return rendue;
    });
    expect(resultat).toBe(clair);
    expect(vu[0]?.equals(protegee)).toBe(true);
    expect(rendue.every((octet) => octet === 0)).toBe(true);
  });

  it('rend null si Windows refuse, si la clé n’est pas la bonne ou si le clair n’est pas un coffre', async () => {
    const ferme = fermerV10(clair, cle);
    expect(await clairDuCoffreDeLive(localState(protegee), ferme, async () => null)).toBeNull();
    expect(await clairDuCoffreDeLive(localState(protegee), ferme, async () => randomBytes(32))).toBeNull();
    expect(await clairDuCoffreDeLive('{}', ferme, async () => Buffer.from(cle))).toBeNull();
    expect(await clairDuCoffreDeLive(localState(protegee), fermerV10('"une phrase"', cle), async () => Buffer.from(cle))).toBeNull();
  });

  it('le script qui rouvre la clé est constant : aucun chemin, aucune valeur', () => {
    expect(SCRIPT_OUVRIR_CLE).toContain('ProtectedData]::Unprotect');
    expect(SCRIPT_OUVRIR_CLE).toContain("'CurrentUser'");
    expect(SCRIPT_OUVRIR_CLE).not.toMatch(/[A-Za-z]:\\|\$env:|Out-File|Set-Content/);
  });
});
