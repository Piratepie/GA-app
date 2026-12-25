-- When people can apply. Until then the opportunity is visible, but closed.
ALTER TABLE "opportunities" ADD COLUMN "will_open_at" TIMESTAMPTZ(3);
