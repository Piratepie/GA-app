-- How many months personal data is kept once its opportunity or vote is over; null keeps it.
ALTER TABLE "app_configurations" ADD COLUMN "personal_data_retention_months" INTEGER;
