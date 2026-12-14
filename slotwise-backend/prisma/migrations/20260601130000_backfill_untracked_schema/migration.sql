-- Catch-up migration: these schema changes reached production through
-- `prisma db push` and were never recorded as migrations, so a new, empty
-- database could not be built from the migration history (later migrations
-- such as 20260602120000 and 20260804120000 alter tables that no migration
-- created). Every statement checks first, so this is a no-op on a database
-- that already has these objects (production) and builds them on a new one.
-- Objects that later migrations create or change are left to those migrations.

-- organizations: billing, onboarding and status
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'booking_currency') = 0, 'ALTER TABLE `organizations` ADD COLUMN `booking_currency` VARCHAR(191) NOT NULL DEFAULT ''aed''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'is_active') = 0, 'ALTER TABLE `organizations` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'onboarding_checklist') = 0, 'ALTER TABLE `organizations` ADD COLUMN `onboarding_checklist` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'onboarding_completed_at') = 0, 'ALTER TABLE `organizations` ADD COLUMN `onboarding_completed_at` DATETIME(3) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'payment_method_brand') = 0, 'ALTER TABLE `organizations` ADD COLUMN `payment_method_brand` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'payment_method_last4') = 0, 'ALTER TABLE `organizations` ADD COLUMN `payment_method_last4` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'stripe_customer_id') = 0, 'ALTER TABLE `organizations` ADD COLUMN `stripe_customer_id` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'stripe_subscription_id') = 0, 'ALTER TABLE `organizations` ADD COLUMN `stripe_subscription_id` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'subscription_expires_at') = 0, 'ALTER TABLE `organizations` ADD COLUMN `subscription_expires_at` DATETIME(3) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'subscription_plan') = 0, 'ALTER TABLE `organizations` ADD COLUMN `subscription_plan` VARCHAR(191) NOT NULL DEFAULT ''free''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'subscription_status') = 0, 'ALTER TABLE `organizations` ADD COLUMN `subscription_status` VARCHAR(191) NOT NULL DEFAULT ''inactive''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'organizations' AND column_name = 'webhook_enabled') = 0, 'ALTER TABLE `organizations` ADD COLUMN `webhook_enabled` BOOLEAN NOT NULL DEFAULT true', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'organizations' AND index_name = 'organizations_stripe_customer_id_key') = 0, 'CREATE UNIQUE INDEX `organizations_stripe_customer_id_key` ON `organizations`(`stripe_customer_id`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'organizations' AND index_name = 'organizations_stripe_subscription_id_key') = 0, 'CREATE UNIQUE INDEX `organizations_stripe_subscription_id_key` ON `organizations`(`stripe_subscription_id`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- users, locations
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'is_active') = 0, 'ALTER TABLE `users` ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'locations' AND column_name = 'reminder_offsets_minutes') = 0, 'ALTER TABLE `locations` ADD COLUMN `reminder_offsets_minutes` VARCHAR(191) NOT NULL DEFAULT ''[1440,120,60,30]''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- providers, services: slugs and archiving
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'providers' AND column_name = 'archived_at') = 0, 'ALTER TABLE `providers` ADD COLUMN `archived_at` DATETIME(3) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'providers' AND column_name = 'slug') = 0, 'ALTER TABLE `providers` ADD COLUMN `slug` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'providers' AND index_name = 'providers_location_id_archived_at_idx') = 0, 'CREATE INDEX `providers_location_id_archived_at_idx` ON `providers`(`location_id`, `archived_at`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'providers' AND index_name = 'providers_organization_id_slug_key') = 0, 'CREATE UNIQUE INDEX `providers_organization_id_slug_key` ON `providers`(`organization_id`, `slug`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'services' AND column_name = 'archived_at') = 0, 'ALTER TABLE `services` ADD COLUMN `archived_at` DATETIME(3) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'services' AND column_name = 'slug') = 0, 'ALTER TABLE `services` ADD COLUMN `slug` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'services' AND index_name = 'services_location_id_archived_at_idx') = 0, 'CREATE INDEX `services_location_id_archived_at_idx` ON `services`(`location_id`, `archived_at`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'services' AND index_name = 'services_organization_id_slug_key') = 0, 'CREATE UNIQUE INDEX `services_organization_id_slug_key` ON `services`(`organization_id`, `slug`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- customers: scoped to an organization
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'organization_id') = 0, 'ALTER TABLE `customers` ADD COLUMN `organization_id` VARCHAR(191) NOT NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'reminder_offsets_minutes') = 0, 'ALTER TABLE `customers` ADD COLUMN `reminder_offsets_minutes` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'reminders_enabled') = 0, 'ALTER TABLE `customers` ADD COLUMN `reminders_enabled` BOOLEAN NOT NULL DEFAULT true', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_email_idx') = 0, 'CREATE INDEX `customers_email_idx` ON `customers`(`email`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_user_id_idx') = 0, 'CREATE INDEX `customers_user_id_idx` ON `customers`(`user_id`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_organization_id_email_key') = 0, 'CREATE UNIQUE INDEX `customers_organization_id_email_key` ON `customers`(`organization_id`, `email`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_organization_id_user_id_key') = 0, 'CREATE UNIQUE INDEX `customers_organization_id_user_id_key` ON `customers`(`organization_id`, `user_id`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND table_name = 'customers' AND constraint_name = 'customers_organization_id_fkey' AND constraint_type = 'FOREIGN KEY') = 0, 'ALTER TABLE `customers` ADD CONSTRAINT `customers_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_email_key') > 0, 'DROP INDEX `customers_email_key` ON `customers`', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customers' AND index_name = 'customers_user_id_key') > 0, 'DROP INDEX `customers_user_id_key` ON `customers`', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- appointments: payments, reminders, Google event id
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'amount_paid_cents') = 0, 'ALTER TABLE `appointments` ADD COLUMN `amount_paid_cents` INTEGER NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'google_calendar_event_id') = 0, 'ALTER TABLE `appointments` ADD COLUMN `google_calendar_event_id` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'payment_status') = 0, 'ALTER TABLE `appointments` ADD COLUMN `payment_status` VARCHAR(191) NOT NULL DEFAULT ''not_required''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'reminder_offsets_minutes') = 0, 'ALTER TABLE `appointments` ADD COLUMN `reminder_offsets_minutes` VARCHAR(191) NOT NULL DEFAULT ''[]''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'reminders_sent_minutes') = 0, 'ALTER TABLE `appointments` ADD COLUMN `reminders_sent_minutes` VARCHAR(191) NOT NULL DEFAULT ''[]''', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'stripe_payment_intent_id') = 0, 'ALTER TABLE `appointments` ADD COLUMN `stripe_payment_intent_id` VARCHAR(191) NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'appointments' AND index_name = 'appointments_stripe_payment_intent_id_key') = 0, 'CREATE UNIQUE INDEX `appointments_stripe_payment_intent_id_key` ON `appointments`(`stripe_payment_intent_id`)', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'reminder_sent_1h') > 0, 'ALTER TABLE `appointments` DROP COLUMN `reminder_sent_1h`', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'appointments' AND column_name = 'reminder_sent_24h') > 0, 'ALTER TABLE `appointments` DROP COLUMN `reminder_sent_24h`', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- idempotency_records: response can exceed 191 characters
SET @s = (SELECT IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'idempotency_records' AND column_name = 'response' AND data_type <> 'text') > 0, 'ALTER TABLE `idempotency_records` MODIFY `response` TEXT NOT NULL', 'SELECT 1'));
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- New tables. Shapes are as they were before later migrations change them:
-- partner_booking_sessions gets meeting fields in 20260602120000, and
-- provider_calendar_connections is reshaped in 20260804120000 / 20260804140000.
CREATE TABLE IF NOT EXISTS `partner_booking_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `ref` VARCHAR(191) NULL,
    `return_url` VARCHAR(191) NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'partner',
    `customer_name` VARCHAR(191) NULL,
    `customer_email` VARCHAR(191) NULL,
    `customer_phone` VARCHAR(191) NULL,
    `service_id` VARCHAR(191) NULL,
    `provider_id` VARCHAR(191) NULL,
    `lead_label` VARCHAR(191) NULL,
    `campaign` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `partner_booking_sessions_token_key`(`token`),
    INDEX `partner_booking_sessions_token_idx`(`token`),
    INDEX `partner_booking_sessions_organization_id_expires_at_idx`(`organization_id`, `expires_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `partner_booking_sessions_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `provider_calendar_connections` (
    `id` VARCHAR(191) NOT NULL,
    `provider_id` VARCHAR(191) NOT NULL,
    `calendar_type` VARCHAR(191) NOT NULL DEFAULT 'google',
    `access_token` TEXT NOT NULL,
    `refresh_token` TEXT NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `calendar_id` VARCHAR(191) NOT NULL DEFAULT 'primary',
    `connected_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `provider_calendar_connections_provider_id_key`(`provider_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `provider_calendar_connections_provider_id_fkey` FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `outbound_webhooks` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `url` VARCHAR(191) NOT NULL,
    `secret` VARCHAR(191) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `outbound_webhooks_organization_id_is_active_idx`(`organization_id`, `is_active`),
    PRIMARY KEY (`id`),
    CONSTRAINT `outbound_webhooks_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `api_keys` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `key_prefix` VARCHAR(191) NOT NULL,
    `key_hash` VARCHAR(191) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NULL,
    `last_used_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `api_keys_organization_id_revoked_at_idx`(`organization_id`, `revoked_at`),
    INDEX `api_keys_key_prefix_idx`(`key_prefix`),
    PRIMARY KEY (`id`),
    CONSTRAINT `api_keys_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `intake_fields` (
    `id` VARCHAR(191) NOT NULL,
    `service_id` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `help_text` VARCHAR(191) NULL,
    `type` ENUM('text', 'textarea', 'select', 'checkbox', 'number') NOT NULL,
    `options` JSON NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `intake_fields_service_id_order_idx`(`service_id`, `order`),
    PRIMARY KEY (`id`),
    CONSTRAINT `intake_fields_service_id_fkey` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `intake_responses` (
    `id` VARCHAR(191) NOT NULL,
    `appointment_id` VARCHAR(191) NOT NULL,
    `field_id` VARCHAR(191) NOT NULL,
    `value` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `intake_responses_appointment_id_idx`(`appointment_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `intake_responses_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `intake_responses_field_id_fkey` FOREIGN KEY (`field_id`) REFERENCES `intake_fields`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reviews` (
    `id` VARCHAR(191) NOT NULL,
    `appointment_id` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `customer_name` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `reviews_appointment_id_key`(`appointment_id`),
    INDEX `reviews_appointment_id_idx`(`appointment_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `reviews_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `appointment_notes` (
    `id` VARCHAR(191) NOT NULL,
    `appointment_id` VARCHAR(191) NOT NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `edited_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `appointment_notes_appointment_id_created_at_idx`(`appointment_id`, `created_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `appointment_notes_appointment_id_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `appointment_notes_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
