-- ============================================================================
-- En-tête personnalisé des documents : permet à l'école d'importer sa propre
-- bannière (ex: en-tête bilingue avec logo, coordonnées...) pour qu'elle
-- s'affiche en haut de tous les PDF générés et documents imprimés, à la
-- place du bandeau logo + nom d'école par défaut.
-- ============================================================================

alter table app_settings add column if not exists header_image_url text;
