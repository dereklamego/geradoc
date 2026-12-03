-- Webhook events are now claimed before processing and marked processed
-- after. Existing rows (and rows inserted by the previous code while this is
-- being deployed) get processedAt = now(), so they still count as processed.
ALTER TABLE "StripeEvent" ADD COLUMN "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "StripeEvent" ADD COLUMN "processedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
