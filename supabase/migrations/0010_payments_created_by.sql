-- ============================================================================
-- Trace qui a enregistré un paiement (demande : "on pourra voir qui a fait
-- quoi" dans l'historique des paiements). Valeur posée automatiquement à
-- l'insertion (auth.uid()) : aucun changement nécessaire dans le code qui
-- crée des paiements (PaymentForm, FamilyPaymentForm...). Les paiements déjà
-- existants restent à NULL (auteur inconnu / importé avant cette fonctionnalité).
-- ============================================================================

alter table payments add column if not exists created_by uuid references profiles(id) on delete set null default auth.uid();
