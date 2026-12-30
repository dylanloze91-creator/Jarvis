/** Un message d'agent, avec ses paragraphes, listes, gras et bouts de code. Le texte n'est jamais lu comme du HTML. */
function ligne(texte, el) {
  const suite = [];
  let ici = 0;
  for (const m of texte.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    suite.push(texte.slice(ici, m.index), m[1] ? el('b', '', m[1]) : m[2] ? el('code', '', m[2]) : m[3] === m[4] ? m[4] : `${m[3]} (${m[4]})`);
    ici = m.index + m[0].length;
  }
  return [...suite, texte.slice(ici)];
}

export function mettreEnForme(brut, el) {
  // un « ? » ou un « » » ne se retrouve jamais seul à la ligne
  const texte = brut.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
  const blocs = [];
  let liste = null;
  let para = [];
  let code = null;
  const finir = () => {
    if (para.length) blocs.push(el('p', '', ...para.flatMap((l, i) => [i ? el('br') : null, ...ligne(l, el)])));
    para = [];
    liste = null;
  };
  for (const l of texte.split(/\r?\n/)) {
    if (/^\s*```/.test(l)) {
      if (code) blocs.push(el('pre', '', code.join('\n')));
      else finir();
      code = code ? null : [];
      continue;
    }
    if (code) {
      code.push(l);
      continue;
    }
    const puce = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(l);
    const titre = /^#{1,6}\s+(.*)$/.exec(l);
    if (puce) {
      const sorte = puce[1] ? 'ol' : 'ul';
      if (liste?.localName !== sorte) {
        finir();
        liste = el(sorte);
        if (puce[1]) liste.start = Number(puce[1]);
        blocs.push(liste);
      }
      liste.append(el('li', '', ...ligne(puce[2], el)));
    } else if (titre) {
      finir();
      blocs.push(el('p', 'titre', ...ligne(titre[1], el)));
    } else if (!l.trim()) finir();
    else if (liste) liste.lastChild.append(' ', ...ligne(l.trim(), el));
    else para.push(l);
  }
  if (code?.length) blocs.push(el('pre', '', code.join('\n')));
  finir();
  return blocs;
}
