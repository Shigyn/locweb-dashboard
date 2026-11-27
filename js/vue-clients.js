// ===================================================================
//  Accueil — la liste des clients.
//
//  C'est la page qu'on ouvre le matin. Elle doit repondre a une seule
//  question en un coup d'oeil : QUI a besoin de moi aujourd'hui ?
//
//  D'ou le classement : les clients qui demandent une action remontent
//  en tete, ceux qui vont bien descendent. Trier par ordre alphabetique
//  serait plus previsible, mais obligerait a lire toute la liste chaque
//  matin pour trouver les trois lignes qui comptent.
// ===================================================================

import { h, vider, nombre, euros, depuis, pastilleEtat, ETATS_CLIENT, SUIVIS, differer, mesure, grapheAires, joursGlissants } from './outils.js';
import * as D from './donnees.js';
import { charger, tete, oublier } from './app.js';
import { METIERS } from './metiers.js';

export async function rendre(page) {
  const [clients, demandes, brouillons, visites] = await Promise.all([
    charger('clients',    () => D.listerClients()),
    charger('demandes',   () => D.listerDemandes({})),
    charger('brouillons', () => D.brouillonsEnAttente()),
    charger('visites30',  () => D.listerVisites({ jours: 30 })),
  ]);

  // Un seul passage sur chaque liste plutot qu'un filtre par client :
  // avec cinquante clients et deux mille visites, la difference se voit.
  const parClient = new Map(clients.map((c) => [c.id, {
    client: c, nouvelles: 0, demandes30: 0, brouillons: brouillons.get(c.id) || 0,
    visites30: 0, derniere: null,
  }]));

  const limite = Date.now() - 30 * 864e5;
  for (const d of demandes) {
    const l = parClient.get(d.client_id);
    if (!l) continue;
    if ((d.statut || 'nouvelle') === 'nouvelle') l.nouvelles++;
    if (new Date(d.date_creation) >= limite) l.demandes30++;
    if (!l.derniere || d.date_creation > l.derniere) l.derniere = d.date_creation;
  }
  for (const v of visites) {
    const l = parClient.get(v.client_id);
    if (l) l.visites30++;
  }

  const lignes = [...parClient.values()];
  for (const l of lignes) l.signal = signalDe(l);

  tete(
    h('h1', 'Clients'),
    h('a.bt.bt-plein', { href: '#/demandes' }, 'Voir les demandes'),
    h('button.bt.bt-nu', { onclick: () => { oublier(); location.reload(); }, title: 'Recharger les donnees' }, 'Actualiser'),
  );

  /* ---------- bandeau de synthese ---------- */

  const actifs = clients.filter((c) => c.statut === 'actif');
  const mrr = actifs.reduce((s, c) => s + Number(c.tarif_mensuel || 0), 0);
  const totalNouvelles = lignes.reduce((s, l) => s + l.nouvelles, 0);
  const totalBrouillons = lignes.reduce((s, l) => s + l.brouillons, 0);
  const aRelancer = clients.filter((c) => c.suivi === 'R' && relanceDue(c)).length;

  page.append(
    h('div.synthese',
      mesure('horloge', 'Demandes a traiter', totalNouvelles, totalNouvelles ? 'action' : 'bien',
        totalNouvelles ? 'en attente de reponse' : 'tout est traite'),
      mesure('crayon', 'Modifications en attente', totalBrouillons, totalBrouillons ? 'veille' : 'bien',
        totalBrouillons ? 'pas encore publiees' : 'rien a publier'),
      mesure('horloge', 'A relancer', aRelancer, aRelancer ? 'action' : 'bien',
        aRelancer ? 'date de relance atteinte' : "personne a relancer aujourd'hui"),
      mesure('clients', 'Clients actifs', actifs.length, 'bien',
        `${clients.filter((c) => c.statut === 'prospect').length} prospects en cours`),
      mesure('revenu', 'Revenu mensuel', euros(mrr), '', 'abonnements actifs'),
    ),
  );

  /* ---------- tendance 14 jours, tous clients ---------- */

  const parJour14 = joursGlissants(14);
  const visitesParJour = new Map(parJour14.map((j) => [j, 0]));
  for (const v of visites) {
    const j = new Date(v.horodatage).toISOString().slice(0, 10);
    if (visitesParJour.has(j)) visitesParJour.set(j, visitesParJour.get(j) + 1);
  }
  const serieVisites = parJour14.map((j) => visitesParJour.get(j));
  const totalVisites14 = serieVisites.reduce((s, v) => s + v, 0);

  page.append(h('div.carte',
    h('div.carte-tete',
      h('h2', 'Visites — 14 derniers jours'),
      h('span.droite', h('a.bt.bt-nu.bt-mini', { href: '#/performances' }, 'Voir le detail'))),
    h('div.carte-corps',
      totalVisites14
        ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '18px' } },
            h('div', { style: { flex: '1' } }, grapheAires(serieVisites, { hauteur: 56 })),
            h('div', { style: { flex: 'none', textAlign: 'right' } },
              h('p.val', { style: { fontFamily: 'var(--mono)', fontSize: '1.5rem', fontWeight: '650' } }, nombre(totalVisites14)),
              h('p', { style: { fontSize: '.78rem', color: 'var(--sourdine)' } }, 'visites cumulees')))
        : h('p', { style: { color: 'var(--sourdine)', fontSize: '.86rem' } },
            "Pas encore de visites enregistrees — le journal se remplit des que les sites clients sont branches dessus."))));

  /* ---------- categories de suivi : C / P2 / Prospect / R ---------- */

  let categorie = lireCategorie();
  const barre = h('div.onglets', { role: 'tablist' });
  const CATEGORIES = [['tous', 'Tous'], ...Object.entries(SUIVIS).map(([c, s]) => [c, s.libelle])];
  const boutonsCat = CATEGORIES.map(([cle, libelle]) => {
    const n = cle === 'tous' ? clients.length : clients.filter((c) => c.suivi === cle).length;
    const b = h('button', {
      role: 'tab', type: 'button', 'aria-selected': String(cle === categorie),
      onclick: () => { categorie = cle; ecrireCategorie(cle); majBarre(); dessiner(recherche.value); },
    }, libelle, h('span.compte', nombre(n)));
    barre.append(b);
    return [cle, b];
  });
  function majBarre() { boutonsCat.forEach(([cle, b]) => b.setAttribute('aria-selected', String(cle === categorie))); }

  /* ---------- filtre ---------- */

  const liste = h('div.clients');
  const recherche = h('input', {
    type: 'text', placeholder: 'Filtrer par nom, ville ou metier...',
    style: { maxWidth: '320px' },
    oninput: differer((e) => dessiner(e.target.value), 180),
  });

  page.append(
    barre,
    h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' } },
      recherche,
      h('span', { style: { color: 'var(--sourdine)', fontSize: '.82rem' } },
        `${clients.length} fiche${clients.length > 1 ? 's' : ''}`),
    ),
    liste,
  );

  function dessiner(filtre = '') {
    const f = filtre.toLowerCase().trim();
    const vues = lignes
      .filter((l) => categorie === 'tous' || l.client.suivi === categorie)
      .filter((l) => !f || [l.client.nom_site, l.client.ville, METIERS[l.client.metier]?.libelle, l.client.domaine, l.client.notes]
        .some((x) => (x || '').toLowerCase().includes(f)))
      .sort(categorie === 'R' ? parRelance : comparer);

    vider(liste);
    if (!vues.length) {
      liste.append(h('div.carte', h('p.vide',
        h('strong', clients.length ? 'Aucun client ne correspond' : 'Aucun client'),
        clients.length ? 'Essayez un autre terme.' : 'Les clients apparaitront ici une fois crees dans Supabase.')));
      return;
    }
    // Decalage plafonne : au-dela d'une vingtaine de lignes, tout le
    // monde partage le meme delai plutot que d'etaler l'apparition sur
    // plusieurs secondes pour une longue liste.
    vues.forEach((l, i) => liste.append(carteClient(l, Math.min(i, 20) * 22)));
  }

  dessiner();
}

/* ------------------------------------------------------------------
   Le signal : ce que la ligne reclame.
     action — quelque chose attend une intervention aujourd'hui
     veille — rien d'urgent mais quelque chose se prepare
     calme  — le client tourne, on peut passer son chemin
   ------------------------------------------------------------------ */
function signalDe(l) {
  if (l.client.suivi === 'R') return relanceDue(l.client) ? 'action' : 'veille';
  if (l.client.statut === 'suspendu') return 'action';
  if (l.nouvelles > 0) return 'action';
  if (l.brouillons > 0) return 'veille';
  if (l.client.statut === 'en_construction') return 'veille';
  if (l.client.statut === 'actif') return 'calme';
  return '';
}

const RANG = { action: 0, veille: 1, calme: 2, '': 3 };

function comparer(a, b) {
  const r = RANG[a.signal] - RANG[b.signal];
  if (r) return r;
  if (a.nouvelles !== b.nouvelles) return b.nouvelles - a.nouvelles;
  return (a.client.nom_site || '').localeCompare(b.client.nom_site || '');
}

/* ---------- relances ---------- */

function aujourdhui() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function relanceDue(c) { return !!c.date_relance && c.date_relance <= aujourdhui(); }
function dateCourte(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
function parRelance(a, b) {
  return (a.client.date_relance || '9999').localeCompare(b.client.date_relance || '9999')
    || (a.client.nom_site || '').localeCompare(b.client.nom_site || '');
}

// La categorie choisie reste d'une visite a l'autre (simple confort).
function lireCategorie() { try { return localStorage.getItem('locweb-suivi') || 'tous'; } catch { return 'tous'; } }
function ecrireCategorie(v) { try { localStorage.setItem('locweb-suivi', v); } catch { /* navigation privee */ } }

function carteClient(l, delaiMs = 0) {
  const c = l.client;
  const meta = [METIERS[c.metier]?.libelle, c.ville].filter(Boolean).join(' · ') || c.domaine || 'Metier non renseigne';
  const suivi = c.suivi ? pastilleEtat(c.suivi, Object.fromEntries(Object.entries(SUIVIS).map(([k, s]) => [k, { libelle: s.court, ton: s.ton }]))) : null;
  const prospect = c.suivi && c.suivi !== 'C';

  // Pour un prospect, demandes et visites ne veulent rien dire : on montre
  // ce qui sert a le suivre (relance, apercu, derniere note).
  const colonnes = prospect
    ? [
        colonne('Relance', c.date_relance ? dateCourte(c.date_relance) : '—', relanceDue(c),
          c.date_relance ? (relanceDue(c) ? 'a faire' : 'prevue') : 'pas de date', true),
        colonne('Apercu', c.apercu ? 'en ligne' : '—', false, c.apercu ? c.apercu.replace(/^https?:\/\//, '').replace(/\/$/, '') : 'pas encore', true),
        h('span.colonne', { style: { minWidth: '0' } },
          h('span.etiq', 'Note'),
          h('span', { style: { display: 'block', fontSize: '.78rem', color: 'var(--sourdine)', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, (c.notes || '—').split('\n')[0])),
      ]
    : [
        colonne('Demandes', l.nouvelles || l.demandes30, l.nouvelles > 0,
          l.nouvelles ? `${l.nouvelles} nouvelle${l.nouvelles > 1 ? 's' : ''}` : '30 derniers jours'),
        colonne('Visites', l.visites30, false, '30 derniers jours'),
        colonne('A publier', l.brouillons, false,
          l.derniere ? `contact ${depuis(l.derniere)}` : 'aucun contact'),
      ];

  return h('a.client', { href: `#/client/${c.id}`, 'data-signal': l.signal, style: { '--d': delaiMs } },
    h('span.liset'),

    h('span.client-id',
      h('span.nom', c.nom_site || 'Sans nom', suivi, c.suivi ? null : pastilleEtat(c.statut, ETATS_CLIENT)),
      h('span.meta', meta),
    ),

    ...colonnes,

    h('span', { style: { color: 'var(--sourdine)' } },
      h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        style: { width: '17px', height: '17px', display: 'block' },
        html: '<path d="m9 6 6 6-6 6"/>' })),
  );
}

function colonne(etiq, valeur, chaud, sous, texte = false) {
  const vide = texte ? valeur === '—' : !valeur;
  return h('span.colonne', { style: { minWidth: '0' } },
    h('span.etiq', etiq),
    h('span.nb', { class: `nb${vide ? ' rien' : (chaud ? ' chaud' : '')}` }, texte ? valeur : nombre(valeur)),
    h('span', { style: { display: 'block', fontSize: '.72rem', color: 'var(--sourdine)',
      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, sous),
  );
}
