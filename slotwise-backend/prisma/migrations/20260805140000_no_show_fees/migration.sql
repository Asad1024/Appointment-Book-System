ALTER TABLE `services`
  ADD COLUMN `no_show_fee_cents` INT NULL;

ALTER TABLE `appointments`
  ADD COLUMN `no_show_fee_cents` INT NULL,
  ADD COLUMN `no_show_fee_status` VARCHAR(191) NULL,
  ADD COLUMN `no_show_fee_checkout_url` TEXT NULL,
  ADD COLUMN `no_show_fee_session_id` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `appointments_no_show_fee_session_id_key` ON `appointments`(`no_show_fee_session_id`);
