-- ===================================================================
--  57. Suivi commercial dans la liste des clients
--
--  Chaque fiche porte une categorie de suivi :
--    C  = a paye
--    P2 = apercu envoye, on attend la reponse
--    P  = prospect, apercu pas encore envoye (ou pas encore fait)
--    R  = a relancer, avec une date de relance
--  plus le lien de l'apercu. Les prospects sont des lignes `clients`
--  avec statut = 'prospect' : ils ne comptent pas dans le revenu
--  mensuel (calcule sur statut = 'actif' uniquement).
--
--  Les fiches des prospects eux-memes (noms, telephones, notes) ne sont
--  PAS dans ce depot public : elles ont ete chargees a part, depuis
--  LocWeb/devis/suivi-commercial-prospects-2026-11-28.sql.
-- ===================================================================

alter table clients add column if not exists suivi        text;
alter table clients add column if not exists date_relance date;
alter table clients add column if not exists apercu       text;

alter table clients drop constraint if exists clients_suivi_valide;
alter table clients add  constraint clients_suivi_valide
  check (suivi is null or suivi in ('C', 'P2', 'P', 'R'));

-- Un prospect n'a pas encore de compte de connexion. Sans effet si la
-- colonne acceptait deja l'absence de valeur.
alter table clients alter column auth_user_id drop not null;
