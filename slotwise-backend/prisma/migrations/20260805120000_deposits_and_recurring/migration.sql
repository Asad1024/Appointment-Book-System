-- Deposits + recurring series support
ALTER TABLE `services`
  ADD COLUMN `deposit_cents` INT NULL,
  ADD COLUMN `deposit_required` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `appointments`
  ADD COLUMN `balance_due_cents` INT NULL,
  ADD COLUMN `series_id` VARCHAR(191) NULL,
  ADD COLUMN `series_index` INT NULL,
  ADD COLUMN `recurrence_rule` TEXT NULL;

CREATE INDEX `appointments_series_id_idx` ON `appointments`(`series_id`);
