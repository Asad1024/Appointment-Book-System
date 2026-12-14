-- AlterTable
ALTER TABLE `appointments` ADD COLUMN `meeting_link` VARCHAR(500) NULL,
    ADD COLUMN `meeting_type` VARCHAR(120) NULL;

-- AlterTable
ALTER TABLE `partner_booking_sessions` ADD COLUMN `meeting_link` VARCHAR(500) NULL,
    ADD COLUMN `meeting_type` VARCHAR(120) NULL;
