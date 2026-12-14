-- Allow Google + Outlook connections per provider at the same time.
-- MySQL: unique index on provider_id backs the FK, so drop FK first.

ALTER TABLE `provider_calendar_connections`
  DROP FOREIGN KEY `provider_calendar_connections_provider_id_fkey`;

ALTER TABLE `provider_calendar_connections`
  DROP INDEX `provider_calendar_connections_provider_id_key`;

CREATE UNIQUE INDEX `pcc_provider_type_uk`
  ON `provider_calendar_connections`(`provider_id`, `calendar_type`);

CREATE INDEX `provider_calendar_connections_provider_id_idx`
  ON `provider_calendar_connections`(`provider_id`);

ALTER TABLE `provider_calendar_connections`
  ADD CONSTRAINT `provider_calendar_connections_provider_id_fkey`
  FOREIGN KEY (`provider_id`) REFERENCES `providers` (`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `appointments`
  ADD COLUMN `microsoft_calendar_event_id` VARCHAR(191) NULL;
