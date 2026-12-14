-- Allow personal (user-owned) Google/Outlook connections for admins,
-- alongside existing provider-owned connections.

ALTER TABLE `provider_calendar_connections`
  DROP FOREIGN KEY `provider_calendar_connections_provider_id_fkey`;

ALTER TABLE `provider_calendar_connections`
  MODIFY `provider_id` VARCHAR(191) NULL;

ALTER TABLE `provider_calendar_connections`
  ADD COLUMN `user_id` VARCHAR(191) NULL;

ALTER TABLE `provider_calendar_connections`
  ADD CONSTRAINT `provider_calendar_connections_provider_id_fkey`
  FOREIGN KEY (`provider_id`) REFERENCES `providers` (`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `provider_calendar_connections`
  ADD CONSTRAINT `provider_calendar_connections_user_id_fkey`
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX `pcc_user_type_uk`
  ON `provider_calendar_connections`(`user_id`, `calendar_type`);

CREATE INDEX `provider_calendar_connections_user_id_idx`
  ON `provider_calendar_connections`(`user_id`);
