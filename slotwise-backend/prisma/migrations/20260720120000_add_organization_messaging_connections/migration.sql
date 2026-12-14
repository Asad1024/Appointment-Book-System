-- CreateTable
CREATE TABLE `organization_messaging_connections` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'disconnected',
    `resend_api_key` TEXT NULL,
    `resend_from_email` VARCHAR(191) NULL,
    `resend_from_name` VARCHAR(191) NULL,
    `unipile_account_id` VARCHAR(191) NULL,
    `display_phone` VARCHAR(191) NULL,
    `connected_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `omc_org_idx`(`organization_id`),
    UNIQUE INDEX `omc_org_channel_uidx`(`organization_id`, `channel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `organization_messaging_connections` ADD CONSTRAINT `organization_messaging_connections_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
