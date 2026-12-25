/*!
 * Driver's Ink — lien entre le configurateur et le panier Shopify
 * -----------------------------------------------------------------------------
 * - lit la configuration JSON écrite par la section Liquid ;
 * - charge les polices depuis les assets du thème ;
 * - charge la vue 3D seulement au moment d'afficher la voiture ;
 * - choisit le bon produit (bandeau, sticker Instagram, cache-plaque) puis la
 *   bonne variante selon les choix du client. Le nom de la valeur d'option décide :
 *     « Standard » / « Premium »                     → couleur standard ou premium (chromé)
 *     « Jusqu'à 20 cm » / « 20 à 27 cm »             → taille (20,0 cm = la première, 20,1 cm = la seconde)
 *     « Sans logo » / « 1 logo » / « 2 logos »       → nombre de logos posés
 *     « Une plaque » / « Avant et arrière »          → cache-plaque : une plaque (avant ou arrière), ou les deux
 *     un nom de couleur ou de logo du catalogue      → cette couleur, ce logo
 *   Règle d'or : on ne fait JAMAIS payer moins en silence. Si la variante qui correspond exactement n'existe pas,
 *   l'ajout au panier est bloqué et le client lit pourquoi ;
 * - dans l'éditeur de thème (jamais pour un client), affiche un contrôle des variantes : ce qui est prêt, ce qui manque ;
 * - envoie au panier avec /cart/add.js et les « propriétés de ligne ». Plusieurs stickers Instagram = plusieurs lignes,
 *   chacune avec son texte, sa taille, son emplacement et son code design.
 */
(function () {
  'use strict';

  function normaliser(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // Lit une valeur d'option Shopify. Renvoie null si elle ne dit rien d'utile au configurateur, sinon
  // { critere, ok } : ce dont elle parle, et si elle correspond aux choix du client.
  function lireOption(valeur, c) {
    var n = normaliser(valeur).trim();
    if (!n || n === 'default title') return null;
    if (n.indexOf('premium') > -1) return { critere: 'vinyle', ok: c.premium };
    if (n.indexOf('standard') > -1) return { critere: 'vinyle', ok: !c.premium };
    if (/^(sans|aucun|0)( logo| motif)?s?$/.test(n)) return { critere: 'logos', ok: c.logos === 0 };
    var m = n.match(/(\d+)\s*(logo|motif)/);
    if (m) return { critere: 'logos', ok: c.logos === +m[1] };
    if (/^(avec|un)( un)?( logo| motif)?$/.test(n)) return { critere: 'logos', ok: c.logos === 1 };   // « Avec logo » = un seul
    if (c.places.length) {
      if (/^(les )?(2|deux) plaques\b/.test(n) || /^(plaques? )?avant (et|\+|&) arriere$/.test(n)) return { critere: 'plaques', ok: c.pieces === 2 };
      if (/^(1|une)( seule)? plaque\b/.test(n) || /^(plaque )?avant ou arriere$/.test(n)) return { critere: 'plaques', ok: c.pieces === 1 };
      if (/^(plaque )?(avant|arriere)( seule?| seulement)?$/.test(n)) return { critere: 'plaques', ok: c.place === n.match(/avant|arriere/)[0] };
    }
    if (/\bcm\b/.test(n)) {
      var nb = (n.match(/\d+(?:[.,]\d+)?/g) || []).map(function (x) { return Math.round(parseFloat(x.replace(',', '.')) * 10); });
      var plage = nb.length > 1 ? [Math.min(nb[0], nb[1]), Math.max(nb[0], nb[1])]
        : nb.length && /(plus|au-dela|au dela|a partir|>)/.test(n) ? [nb[0], Infinity]
        : nb.length && /(jusqu|max|moins|<)/.test(n) ? [0, nb[0]] : null;
      if (plage) return { critere: 'taille', ok: c.taille <= plage[1] && (c.taille > plage[0] || plage[0] <= c.tailleMin) };
    }
    if (c.couleurs.indexOf(n) > -1) return { critere: 'couleur', ok: n === c.couleur };
    if (c.logosNoms.indexOf(n) > -1) return { critere: 'logo', ok: n === c.logo };
    return null;
  }

  // Les choix du client, sous la forme utile pour trouver la variante
  function criteres(etat, cat) {
    var DI = window.DriversInk, P = DI.produitDe(cat, etat.produit), lim = P.limites || {};
    var couleur = cat.couleurs.filter(function (x) { return x.id === etat.couleur; })[0] || {};
    var logo = cat.motifs.filter(function (x) { return x.id === etat.motif; })[0] || {};
    var mesure = (P.prix.paliers && P.prix.paliers.mesure) || 'hauteur';
    return {
      P: P, premium: !!couleur.premium, nomCouleur: couleur.nom, couleur: normaliser(couleur.nom),
      couleurs: cat.couleurs.map(function (x) { return normaliser(x.nom); }),
      logos: DI.nombreLogos(cat, etat), logo: normaliser(logo.nom), logosNoms: cat.motifs.filter(function (x) { return /^logo-/.test(x.id); }).map(function (x) { return normaliser(x.nom); }),
      taille: Math.round(etat.mesures && etat.mesures[mesure] != null ? etat.mesures[mesure] : etat[mesure] || P.hauteur),
      tailleMin: lim[mesure] ? lim[mesure].min : 0,
      places: P.emplacements || [], place: etat.emplacement || '', pieces: DI.nombrePieces(cat, etat),
      palier: DI.palierDe(cat, etat)
    };
  }

  // La variante qui correspond EXACTEMENT aux choix : { variante } ou { raison, detail }
  function variantePour(produit, etat, cat) {
    var c = criteres(etat, cat), vus = {};
    var bonnes = produit.variantes.filter(function (v) {
      return (v.options || []).map(function (val) {
        var o = lireOption(val, c);
        if (o) vus[o.critere] = true;
        return !o || o.ok;
      }).every(Boolean);
    });
    // Un choix qui coûte plus cher doit exister dans les options du produit, sinon le client paierait le prix normal.
    var manque = null;
    if (c.palier && !vus.taille) manque = { quoi: 'cette taille', detail: 'il manque une option de taille (par exemple « Jusqu\'à 20 cm » et « 20 à 27 cm »)' };
    else if (c.logos && c.P.prix.logo && !vus.logos) manque = { quoi: 'ce sticker avec logo', detail: 'il manque une option « Logos » (« Sans logo », « 1 logo », « 2 logos »)' };
    else if (c.pieces > 1 && !vus.plaques) manque = { quoi: 'le cache-plaque avant et arrière', detail: 'il manque une option « Plaques » (« Une plaque », « Avant et arrière »)' };
    else if (c.premium && c.P.prix.premium && !vus.vinyle) manque = { quoi: 'la couleur ' + c.nomCouleur, detail: 'il manque une option « Vinyle » (« Standard », « Premium »)' };
    else if (!bonnes.length) manque = { quoi: 'cette version', detail: 'aucune variante ne correspond' };
    if (manque) {
      return { raison: 'Désolé, ' + manque.quoi + ' n\'est pas encore en vente. ' + conseil(c) + 'Tu peux aussi nous écrire.', detail: manque.detail };
    }
    // Plusieurs variantes possibles à des prix différents : on ne devine pas.
    var prix = bonnes.map(function (v) { return v.prix; }).filter(function (p, i, l) { return l.indexOf(p) === i; });
    if (prix.length > 1) return { raison: 'Désolé, le prix de cette version n\'est pas encore réglé. Écris-nous, on s\'en occupe.', detail: 'plusieurs variantes correspondent, à des prix différents' };
    var dispo = bonnes.filter(function (v) { return v.dispo; })[0];
    return dispo ? { variante: dispo } : { variante: bonnes[0], epuise: true };
  }
  function conseil(c) {
    if (c.palier) return 'Choisis ' + window.DriversInk._interne.cm(c.palier.auDela) + ' cm ou moins. ';
    if (c.pieces > 1) return 'Choisis une seule plaque, avant ou arrière. ';
    if (c.logos > 1) return 'Essaie avec un seul logo. ';
    if (c.logos) return 'Essaie sans logo. ';
    if (c.premium) return 'Choisis une autre couleur. ';
    return '';
  }

  /* ---------- Contrôle des variantes, visible seulement dans l'éditeur de thème ---------- */
  function controler(cfg, cat) {
    var lignes = [];
    Object.keys(cfg.produits).forEach(function (id) {
      var P = window.DriversInk.produitDe(cat, id), base = { produit: id, position: 'droite', motif: 'aucun', numero: '7' };
      var simple = cat.couleurs.filter(function (x) { return !x.premium; })[0], prem = cat.couleurs.filter(function (x) { return x.premium; })[0];
      var logo = cat.motifs.filter(function (x) { return /^logo-/.test(x.id); })[0], pl = P.prix.paliers;
      var tailles = pl && pl.actif && pl.liste.length ? [{ t: pl.liste[0].auDela, n: 'jusqu\'à ' + pl.liste[0].auDela / 10 + ' cm', s: 0 }].concat(pl.liste.map(function (p) { return { t: p.auDela + 1, n: 'plus de ' + p.auDela / 10 + ' cm', s: p.supplement }; })) : [{ t: null, n: '', s: 0 }];
      [simple, P.prix.premium ? prem : null].filter(Boolean).forEach(function (coul) {
        tailles.forEach(function (ta) {
          // les logos du bandeau ; pour le cache-plaque, l'avant, l'arrière, ou les deux
          (P.motifs ? [0, 1, 2] : P.emplacements || [0]).forEach(function (choix) {
            var nb = P.motifs ? choix : 0, ou = choix && choix.id ? choix : null, n = ou && ou.pieces || 1;
            var e = Object.assign({}, base, { couleur: coul.id, motif: nb ? logo.id : 'aucun', position: nb > 1 ? 'deux' : 'droite', emplacement: ou ? ou.id : null, mesures: {} });
            if (ta.t) e.mesures[pl.mesure] = ta.t;
            var r = variantePour(cfg.produits[id], e, cat);
            var attendu = n * P.prix.base + (coul.premium ? P.prix.premium : 0) + ta.s + nb * (P.prix.logo || 0);
            var nom = [P.nom, coul.premium ? 'Premium' : 'Standard', ta.n, P.motifs ? (nb ? nb + ' logo' + (nb > 1 ? 's' : '') : 'sans logo') : ou ? ou.nom : ''].filter(Boolean).join(' · ');
            lignes.push(r.raison ? { ok: false, nom: nom, dit: r.detail }
              : { ok: Math.abs(r.variante.prix / 100 - attendu) < 0.005, nom: nom, dit: (r.variante.prix / 100).toFixed(2).replace('.', ',') + ' €' + (Math.abs(r.variante.prix / 100 - attendu) < 0.005 ? '' : ' en boutique, ' + attendu.toFixed(2).replace('.', ',') + ' € dans le catalogue') + (r.epuise ? ' (épuisé)' : '') });
          });
        });
      });
    });
    return lignes;
  }
  function montrerControle(racine, cfg, cat) {
    var l = controler(cfg, cat), faux = l.filter(function (x) { return !x.ok; });
    var d = document.createElement('details'), t = document.createElement('summary'), u = document.createElement('ul');
    d.className = 'di-controle'; d.open = faux.length > 0;
    t.textContent = faux.length ? 'Contrôle des variantes : ' + faux.length + ' à corriger (visible seulement ici, pas par tes clients)' : 'Contrôle des variantes : tout est prêt (visible seulement ici)';
    d.appendChild(t); d.appendChild(u);
    l.forEach(function (x) { var li = document.createElement('li'); li.textContent = (x.ok ? '✔ ' : '✘ ') + x.nom + ' : ' + x.dit; u.appendChild(li); });
    racine.parentNode.insertBefore(d, racine);
  }

  function demarrer(racine) {
    if (racine.getAttribute('data-di-pret')) return;
    racine.setAttribute('data-di-pret', '1');
    var cfgNode = document.getElementById(racine.getAttribute('data-di-config'));
    var cfg = JSON.parse(cfgNode.textContent);
    var cat = window.DI_CATALOGUE;
    delete cfg.produits._;
    var ids = Object.keys(cfg.produits);
    function produitShopify(etat) { return cfg.produits[etat.produit] || cfg.produits[ids[0]]; }
    var chargement3D = null;
    if (window.Shopify && window.Shopify.designMode) montrerControle(racine, cfg, cat);

    racine.diConfig = cfg;
    racine.diApi = window.DriversInk.mount(racine, {
      mode: 'shopify',
      theme: cfg.theme,
      produits: ids,
      produit: ids.indexOf(cfg.depart) > -1 ? cfg.depart : ids[0],
      textes: { bandeau: { titre: cfg.titre, mention: cfg.mention } },
      reglages: cfg.reglages,            // limites réglées dans la section
      modeles3d: cfg.modeles3d,          // adresse de la voiture (.glb), lue au moment d'afficher la 3D
      // La vue 3D (fichier plus lourd) est chargée à part, sans bloquer la page.
      charger3D: function () {
        if (window.DI_VUE3D) return window.DI_VUE3D;
        if (!chargement3D) {
          chargement3D = new Promise(function (ok, ko) {
            var sc = document.createElement('script');
            sc.src = cfg.vue3d; sc.async = true;
            sc.onload = function () { ok(window.DI_VUE3D); };
            sc.onerror = function () { ko(new Error('Vue 3D introuvable')); };
            document.head.appendChild(sc);
          });
        }
        return chargement3D;
      },
      chargerPolice: function (p) {
        return fetch(cfg.polices[p.fichier]).then(function (r) {
          if (!r.ok) throw new Error('Police introuvable : ' + p.fichier);
          return r.arrayBuffer();
        });
      },
      tarif: function (etat) {
        var produit = produitShopify(etat);
        var r = variantePour(produit, etat, cat), v = r.variante;
        if (r.raison) return { unitaire: 0, devise: cfg.devise || 'EUR', disponible: false, raison: r.raison, lignes: [] };
        if (r.epuise) return { unitaire: v.prix / 100, devise: cfg.devise || 'EUR', disponible: false, raison: 'Ce modèle est en rupture de stock.', lignes: [] };
        var nom = (v.options || []).filter(function (o) { return normaliser(o) !== 'default title'; }).join(' · ');
        return {
          unitaire: v.prix / 100,
          devise: cfg.devise || 'EUR',
          disponible: true,
          lignes: [[produit.titre + (nom ? ' — ' + nom : ''), v.prix / 100]],
          variante: v.id
        };
      },
      ajouterAuPanier: function (envoi) {
        // envoi.articles : une ligne de commande par sticker. S'il en manque une seule, rien ne part (jamais une commande à moitié).
        var sans = envoi.articles.filter(function (a) { return !a.tarif.variante; })[0];
        if (sans) return Promise.reject(new Error(sans.tarif.raison || 'Ce modèle n\'est pas en vente.'));
        return fetch(cfg.ajoutUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ items: envoi.articles.map(function (a) { return { id: a.tarif.variante, quantity: a.quantite, properties: a.proprietes }; }) })
        }).then(function (r) {
          return r.json().then(function (data) {
            if (!r.ok) throw new Error(data.description || data.message || 'Ajout impossible.');
            document.dispatchEvent(new CustomEvent('driversink:ajout', { detail: data, bubbles: true }));
            if (cfg.apresAjout === 'panier') { window.location.href = cfg.panierUrl; return 'Direction le panier…'; }
            return 'Ajouté au panier';
          });
        });
      }
    });
  }

  // pour les essais, et pour comprendre un souci de prix depuis la console du navigateur
  window.DI_SHOPIFY = { variantePour: variantePour, lireOption: lireOption, criteres: criteres, controler: controler };

  function tout() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-di-config]'), demarrer);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tout); else tout();
  // Éditeur de thème Shopify : la section peut être rechargée à chaud
  document.addEventListener('shopify:section:load', tout);
})();
