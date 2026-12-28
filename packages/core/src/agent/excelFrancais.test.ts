import { describe, expect, it } from 'vitest';
import { frenchFormulas, wantsFrenchFormulas } from './excelFrancais.js';

describe('formules en français (tâche 04i)', () => {
  it.each([
    ['=SUMIF(A:A,"oui",B:B)', '=SOMME.SI(A:A;"oui";B:B)'],
    ['=COUNTIF(A:A;"oui")', '=NB.SI(A:A;"oui")'],
    ['=SOMME.SI(A:A;"oui";B:B)', '=SOMME.SI(A:A;"oui";B:B)'],
    ['=SUMIFS(B2:B100, A2:A100, "oui", C2:C100, ">10")', '=SOMME.SI.ENS(B2:B100;A2:A100;"oui";C2:C100;">10")'],
    ['=IF(AND(A1>0.5,B1="a, b"),SUM(C1:C9)*1.2,"non, rien")', '=SI(ET(A1>0,5;B1="a, b");SOMME(C1:C9)*1,2;"non, rien")'],
    ['=IFERROR(VLOOKUP(A2,Feuil2!A:C,3,FALSE),"")', '=SIERREUR(RECHERCHEV(A2;Feuil2!A:C;3;FAUX);"")'],
    ['=SOMME.SI(A:A;"oui";B:B)*1,5', '=SOMME.SI(A:A;"oui";B:B)*1,5'],
    ['=SUM(A1:A3)/COUNT(A1:A3)', '=SOMME(A1:A3)/NB(A1:A3)'],
    ['=A1+SUM(B1:B3)', '=A1+SOMME(B1:B3)'],
  ])('%s', (from, to) => {
    expect(frenchFormulas(from)).toBe(to);
    expect(frenchFormulas(to), 'deux fois ne change rien').toBe(to);
  });

  it('dans une réponse : la formule et son nom changent, les phrases restent', () => {
    const reply = 'Voici la formule :\n\n```excel\n=SUMIF(A:A, "oui", B:B)\n```\n\nLa fonction SUMIF additionne, si la colonne A vaut « oui », les valeurs de B, C ou D (en 2024, 3 cas). Écris `COUNTIF(A:A,"oui")` pour compter.';
    expect(frenchFormulas(reply)).toBe('Voici la formule :\n\n```excel\n=SOMME.SI(A:A;"oui";B:B)\n```\n\nLa fonction SOMME.SI additionne, si la colonne A vaut « oui », les valeurs de B, C ou D (en 2024, 3 cas). Écris `NB.SI(A:A;"oui")` pour compter.');
  });

  it('plusieurs formules dans une phrase, et une formule sur plusieurs lignes', () => {
    expect(frenchFormulas('Utilise =SUM(A1,A2), ou =AVERAGE(A1,A2), selon le cas.')).toBe('Utilise =SOMME(A1;A2), ou =MOYENNE(A1;A2), selon le cas.');
    expect(frenchFormulas('=IF(\n  A1="oui",\n  B1,\n  0\n)')).toBe('=SI(\n  A1="oui";\n  B1;\n  0\n)');
  });

  it('ce qui suit la formule dans la phrase ne change pas', () => {
    expect(frenchFormulas('Écris =SUM(A1:A3), C2 (ou D2), puis valide.')).toBe('Écris =SOMME(A1:A3), C2 (ou D2), puis valide.');
    expect(frenchFormulas('=SUM(A1,B1), =SUM(C1,D1)')).toBe('=SOMME(A1;B1), =SOMME(C1;D1)');
    expect(frenchFormulas('Total : =SUM(B2:B9), C2 (HT), D2 (TTC)')).toBe('Total : =SOMME(B2:B9), C2 (HT), D2 (TTC)');
  });

  it('sans parenthèse, déjà en français, nom de feuille avec une virgule', () => {
    expect(frenchFormulas('=A1*1.2')).toBe('=A1*1,2');
    expect(frenchFormulas('=PRODUIT(A1*1,2)')).toBe('=PRODUIT(A1*1,2)');
    expect(frenchFormulas('=SOMME(A1,B1)')).toBe('=SOMME(A1;B1)');
    expect(frenchFormulas("=SUM('Ventes, 2026'!A1:A3)")).toBe("=SOMME('Ventes, 2026'!A1:A3)");
  });

  it('ce qui n’est pas une formule reste intact', () => {
    for (const text of ['En anglais : =SUMIF(A:A,"oui",B:B)', 'Le résultat est a = b, puis c.', 'Il pèse 2.5 kg, soit 3 de plus.', 'La NASA (agence, États-Unis) existe.', '=SUM(A1,A2'])
      expect(frenchFormulas(text)).toBe(text);
  });

  it('seulement pour un Excel en français', () => {
    for (const yes of ['donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui', 'il me faudrait une formule qui compte les oui dans la colonne A'])
      expect(wantsFrenchFormulas(yes)).toBe(true);
    expect(wantsFrenchFormulas('et quand c’est non ?', ['donne-moi une formule Excel pour la colonne A'])).toBe(true);
    for (const no of ['donne-moi une formule pour mon Excel en anglais', 'une formule Google Sheets', 'écris une macro VBA pour Excel', 'une regex pour la colonne A', 'écris du code Java qui additionne les cellules d’un tableau', 'donne-moi la formule CSS pour centrer deux colonnes', 'écris une formule PowerShell pour additionner une colonne', 'formule en JS pour additionner une colonne', 'écris une fonction qui lit les colonnes d’un tableau'])
      expect(wantsFrenchFormulas(no)).toBe(false);
    for (const other of ['et en bash ?', 'et en C# ?']) expect(wantsFrenchFormulas(other, ['donne-moi une formule Excel'])).toBe(false);
    expect(wantsFrenchFormulas('et en anglais ?', ['donne-moi une formule Excel'])).toBe(false);
  });
});
