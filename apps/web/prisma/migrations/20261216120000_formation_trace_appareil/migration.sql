-- The class of device of a trace (telephone, ordinateur), read by the server in the request, never received from the
-- page: a pause or an erasure does not mean the same on a phone and on a computer. Added only: no column removed, no row
-- rewritten ; null on every row written before, and when the request carried no header.
ALTER TABLE "learning_traces" ADD COLUMN "appareil" VARCHAR(16);
ALTER TABLE "learning_traces" ADD CONSTRAINT "learning_traces_appareil" CHECK ("appareil" IS NULL OR "appareil" IN ('telephone', 'ordinateur'));
