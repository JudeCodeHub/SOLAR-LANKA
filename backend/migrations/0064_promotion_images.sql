-- Lets a company upload a picture for a promotion.

ALTER TABLE public.media_assets DROP CONSTRAINT ck_media_assets_category_parent;
ALTER TABLE public.media_assets ADD CONSTRAINT ck_media_assets_category_parent CHECK (
    (category IN ('product_image', 'product_datasheet') AND parent_kind = 'product')
    OR (category IN ('company_logo', 'company_credential_document', 'promotion_image') AND parent_kind = 'company')
    OR (category IN ('installation_gallery', 'installation_evidence') AND parent_kind = 'installation')
    OR (category = 'quotation_document' AND parent_kind = 'quotation_revision')
    OR (category = 'support_evidence' AND parent_kind = 'support_case')
);

ALTER TABLE public.media_assets DROP CONSTRAINT ck_media_assets_category_visibility;
ALTER TABLE public.media_assets ADD CONSTRAINT ck_media_assets_category_visibility CHECK (
    (category IN ('product_image', 'company_logo', 'installation_gallery', 'product_datasheet', 'promotion_image') AND visibility = 'public')
    OR (category IN ('company_credential_document', 'quotation_document', 'installation_evidence', 'support_evidence') AND visibility = 'private')
);
