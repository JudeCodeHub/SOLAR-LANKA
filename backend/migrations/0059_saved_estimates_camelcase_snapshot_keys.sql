-- The original FastAPI backend stored configuration_snapshot with snake_case top-level keys
-- (source_metadata, published_at), matching Python's JSON convention. The new backend uses
-- camelCase throughout its API and stored JSON, so this constraint is updated to match
-- (sourceMetadata, publishedAt). No existing saved_estimates rows at the time of this migration.
ALTER TABLE public.saved_estimates DROP CONSTRAINT ck_saved_estimates_configuration;
ALTER TABLE public.saved_estimates ADD CONSTRAINT ck_saved_estimates_configuration CHECK (
    jsonb_typeof(configuration_snapshot) = 'object'
    AND configuration_snapshot ?& ARRAY['assumptions', 'sourceMetadata', 'scenario', 'version', 'publishedAt']
);
