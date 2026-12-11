-- Fixes a pre-existing bug in trg_estimator_config_immutable's function (from the original
-- FastAPI backend's migration history): a BEFORE UPDATE trigger that unconditionally
-- `RETURN OLD` discards every update to a non-published row, not just blocking changes to an
-- already-published one. `RAISE EXCEPTION` still correctly blocks changing a published row;
-- the fix is letting everything else actually proceed (`RETURN NEW` for UPDATE), while a
-- DELETE trigger still needs `RETURN OLD` to let the delete go ahead (NULL would cancel it).
CREATE OR REPLACE FUNCTION public.prevent_published_estimator_config_change()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.status = 'published' THEN
        RAISE EXCEPTION 'Published estimator configurations are immutable';
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$function$;
