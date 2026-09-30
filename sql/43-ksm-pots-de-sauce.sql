-- KSM Burger — les pots de sauce, vendus seuls (2026-09-30).
--
-- Rien a voir avec les sauces OFFERTES d'un plat ni avec la « sauce
-- supplementaire » : c'est un article de la carte, qu'on ajoute au
-- panier comme une canette. D'ou sa propre categorie, affichee apres
-- les boissons.
--
-- Le parfum se choisit sur la fiche (groupe « Votre sauce » dans
-- clients/Ksm/carte.js) : un seul produit en base plutot que douze,
-- sinon la carte affiche douze vignettes identiques.

insert into produits (client_id, nom, prix, description, categorie, disponible)
select 'dff6ff69-5c68-4ee3-b2f1-21da6304ff5b', 'Pot de sauce', 0.50,
       'Au choix : algérienne, blanche, samouraï, barbecue, ketchup, curry, harissa, mayonnaise, moutarde, tartare.',
       'Sauces', true
where not exists (
  select 1 from produits
  where client_id = 'dff6ff69-5c68-4ee3-b2f1-21da6304ff5b'
    and nom = 'Pot de sauce'
);

insert into produits (client_id, nom, prix, description, categorie, disponible)
select 'dff6ff69-5c68-4ee3-b2f1-21da6304ff5b', 'Pot de sauce gruyère', 1.00,
       'Notre sauce gruyère maison.',
       'Sauces', true
where not exists (
  select 1 from produits
  where client_id = 'dff6ff69-5c68-4ee3-b2f1-21da6304ff5b'
    and nom = 'Pot de sauce gruyère'
);
