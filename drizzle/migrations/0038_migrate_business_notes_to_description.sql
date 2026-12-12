-- Moves the old 500-character owner notes (agent_policy.businessNotes) into the single
-- business_description column. The content moves, it is not lost: only rows that have no
-- description yet are filled, and blank notes are treated as no notes.
UPDATE "business_configs"
SET "business_description" = NULLIF(btrim("agent_policy"->>'businessNotes'), '')
WHERE "business_description" IS NULL
  AND "agent_policy" ? 'businessNotes';--> statement-breakpoint
-- The key goes from EVERY row that has it, not only the ones with notes: migration 0008 and
-- the default policy wrote businessNotes: null on every tenant.
UPDATE "business_configs"
SET "agent_policy" = "agent_policy" - 'businessNotes'
WHERE "agent_policy" ? 'businessNotes';
