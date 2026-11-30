<?php
/**
 * hook.php — instalação, atualização e desinstalação do [URE] Tralla.
 */

/**
 * Cria o schema e os dados padrão. Idempotente: pode rodar em updates.
 */
function plugin_tralla_install(): bool
{
    global $DB;

    $charset   = DBConnection::getDefaultCharset();
    $collation = DBConnection::getDefaultCollation();
    $sign      = DBConnection::getDefaultPrimaryKeySignOption();

    if (!$DB->tableExists('glpi_plugin_tralla_boards')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_boards` (
                `id`           INT {$sign} NOT NULL AUTO_INCREMENT,
                `name`         VARCHAR(255) NOT NULL DEFAULT '',
                `type`         VARCHAR(20)  NOT NULL DEFAULT 'normal' COMMENT 'normal|maintenance|updates',
                `color`        VARCHAR(20)  NOT NULL DEFAULT '#0079bf',
                `background`   VARCHAR(40)  NOT NULL DEFAULT 'ocean',
                `comment`      TEXT         DEFAULT NULL,
                `entities_id`  INT {$sign} NOT NULL DEFAULT '0',
                `is_recursive` TINYINT(1)   NOT NULL DEFAULT '0',
                `is_archived`  TINYINT(1)   NOT NULL DEFAULT '0',
                `notify_email` TINYINT(1)   NOT NULL DEFAULT '0',
                `notify_whatsapp` TINYINT(1) NOT NULL DEFAULT '0',
                `users_id`     INT {$sign} NOT NULL DEFAULT '0',
                `date_creation` DATETIME    DEFAULT NULL,
                `date_mod`      DATETIME    DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `entities_id` (`entities_id`),
                KEY `type` (`type`),
                KEY `users_id` (`users_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // Canais de notificação escolhidos em cada quadro de manutenção.
    foreach (['notify_email', 'notify_whatsapp'] as $field) {
        if (!$DB->fieldExists('glpi_plugin_tralla_boards', $field)) {
            $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_boards` ADD COLUMN `{$field}` TINYINT(1) NOT NULL DEFAULT '0'") or die($DB->error());
        }
    }

    if (!$DB->tableExists('glpi_plugin_tralla_boards_users')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_boards_users` (
                `id`                      INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_boards_id` INT {$sign} NOT NULL DEFAULT '0',
                `users_id`                INT {$sign} NOT NULL DEFAULT '0',
                `role`                    VARCHAR(20)  NOT NULL DEFAULT '',
                `can_approve`             TINYINT(1)   NOT NULL DEFAULT '0' COMMENT 'aprova manutenções/exclusões neste quadro',
                `date_creation`           DATETIME     DEFAULT NULL,
                `date_mod`                DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uniq_board_user` (`plugin_tralla_boards_id`, `users_id`),
                KEY `users_id` (`users_id`),
                KEY `role` (`role`),
                KEY `can_approve` (`can_approve`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // Aprovadores por quadro: migração idempotente para instalações existentes.
    if (!$DB->fieldExists('glpi_plugin_tralla_boards_users', 'can_approve')) {
        $DB->doQuery("
            ALTER TABLE `glpi_plugin_tralla_boards_users`
            ADD COLUMN `can_approve` TINYINT(1) NOT NULL DEFAULT '0' COMMENT 'aprova manutenções/exclusões neste quadro'
        ") or die($DB->error());
        $DB->doQuery("
            ALTER TABLE `glpi_plugin_tralla_boards_users`
            ADD KEY `can_approve` (`can_approve`)
        ") or die($DB->error());
        // Mantém o comportamento anterior: SuperAdmins do quadro já aprovavam.
        $DB->update(
            'glpi_plugin_tralla_boards_users',
            ['can_approve' => 1],
            ['role' => 'superadmin']
        );
    }

    if (!$DB->tableExists('glpi_plugin_tralla_lists')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_lists` (
                `id`                       INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_boards_id`  INT {$sign} NOT NULL DEFAULT '0',
                `name`                     VARCHAR(255) NOT NULL DEFAULT '',
                `rank`                     DOUBLE       NOT NULL DEFAULT '0',
                `category`                 VARCHAR(40)  NOT NULL DEFAULT '' COMMENT 'categoria de manutenção; vazio = normal',
                `color`                    VARCHAR(20)  DEFAULT NULL,
                `is_archived`              TINYINT(1)   NOT NULL DEFAULT '0',
                `users_id`                 INT {$sign} NOT NULL DEFAULT '0',
                `date_creation`            DATETIME     DEFAULT NULL,
                `date_mod`                 DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_boards_id` (`plugin_tralla_boards_id`),
                KEY `category` (`category`),
                KEY `rank` (`rank`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    $cards_table_existed = $DB->tableExists('glpi_plugin_tralla_cards');
    if (!$cards_table_existed) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_cards` (
                `id`                      INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_boards_id` INT {$sign} NOT NULL DEFAULT '0',
                `plugin_tralla_lists_id`  INT {$sign} NOT NULL DEFAULT '0',
                `entities_id`             INT {$sign} NOT NULL DEFAULT '0',
                `tickets_id`              INT {$sign} NOT NULL DEFAULT '0',
                `whatsapp_chats_id`       INT {$sign} NOT NULL DEFAULT '0' COMMENT 'atendimento de origem no WhatsAppSimples',
                `whatsapp_transcript`     LONGTEXT     DEFAULT NULL COMMENT 'conversa do WhatsApp na abertura',
                `whatsapp_previous_chats` VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'atendimentos vinculados antes da transferência (ids, em ordem)',
                `name`                    VARCHAR(255) NOT NULL DEFAULT '',
                `description`             LONGTEXT     DEFAULT NULL,
                `call_category`           VARCHAR(255) NOT NULL DEFAULT '',
                `call_subcategory`        VARCHAR(255) NOT NULL DEFAULT '',
                `service_report`          LONGTEXT     DEFAULT NULL,
                `call_comments`           LONGTEXT     DEFAULT NULL,
                `update_mode`             VARCHAR(20) NOT NULL DEFAULT '',
                `update_solution`         LONGTEXT DEFAULT NULL,
                `update_observation`      LONGTEXT DEFAULT NULL,
                `rank`                    DOUBLE       NOT NULL DEFAULT '0',
                `users_id`                INT {$sign} NOT NULL DEFAULT '0',
                `technician_id`           INT {$sign} NOT NULL DEFAULT '0',
                `stage`                   TINYINT(1)   NOT NULL DEFAULT '1' COMMENT '1=manutenção, 2=aprovação',
                `parent_cards_id`         INT {$sign} NOT NULL DEFAULT '0' COMMENT 'card /1 de origem quando stage=2',
                `approval_cards_id`       INT {$sign} NOT NULL DEFAULT '0' COMMENT 'card /2 gerado pelo /1',
                `family_cards_id`         INT {$sign} NOT NULL DEFAULT '0' COMMENT 'card raiz da família',
                `code_root_cards_id`      INT {$sign} NOT NULL DEFAULT '0' COMMENT 'raiz da numeração visual',
                `family_seq`              INT {$sign} NOT NULL DEFAULT '1' COMMENT 'posição na numeração visual',
                `code_number`             INT {$sign} NOT NULL DEFAULT '0' COMMENT 'número visual sequencial do card raiz no quadro',
                `split_from_cards_id`     INT {$sign} NOT NULL DEFAULT '0' COMMENT 'card que originou a separação',
                `status`                  VARCHAR(30)  NOT NULL DEFAULT '' COMMENT 'normal,pending,in_progress,waiting_approval,withdrawal,done,approved,rejected,deletion_pending,deleted',
                `workflow_type`           VARCHAR(20)  NOT NULL DEFAULT 'maintenance' COMMENT 'maintenance|call',
                `is_locked`               TINYINT(1)   NOT NULL DEFAULT '0',
                `is_archived`             TINYINT(1)   NOT NULL DEFAULT '0',
                `source`                  VARCHAR(30)  NOT NULL DEFAULT '' COMMENT 'notebook_desktop|tablet_mobile|manual|whatsapp',
                `machines_total`          INT {$sign} NOT NULL DEFAULT '0',
                `date_taken`              DATETIME     DEFAULT NULL,
                `date_finalized`          DATETIME     DEFAULT NULL,
                `date_approved`           DATETIME     DEFAULT NULL,
                `date_withdrawn`          DATETIME     DEFAULT NULL,
                `pending_notified`        TINYINT(1)   NOT NULL DEFAULT '0',
                `withdrawal_reminded_at`  DATETIME     DEFAULT NULL,
                `pending_reminded_at`     DATETIME     DEFAULT NULL,
                `is_paused`               TINYINT(1)   NOT NULL DEFAULT '0',
                `is_draft`                TINYINT(1)   NOT NULL DEFAULT '0' COMMENT 'rascunho no Pendente: só SuperAdmin vê',
                `paused_at`               DATETIME     DEFAULT NULL,
                `paused_seconds`          INT {$sign} NOT NULL DEFAULT '0' COMMENT 'tempo pausado acumulado, somado aos prazos de SLA',
                `pause_reason`            TEXT         DEFAULT NULL,
                `sla_alerts_sent`         VARCHAR(255) NOT NULL DEFAULT '',
                `withdrawal_notice_marked` TINYINT(1) NOT NULL DEFAULT '0',
                `assignature_sent`        TINYINT(1)   NOT NULL DEFAULT '0',
                `rejection_reason`        TEXT         DEFAULT NULL,
                `users_id_approver`       INT {$sign} NOT NULL DEFAULT '0',
                `is_deleted`              TINYINT(1)   NOT NULL DEFAULT 0,
                `approval_kind`           VARCHAR(20)  NOT NULL DEFAULT 'maintenance' COMMENT 'maintenance|deletion|edit|split|call_release',
                `edit_payload`            LONGTEXT     DEFAULT NULL COMMENT 'JSON de edição pendente',
                `deletion_reason`         TEXT         DEFAULT NULL,
                `deletion_requested_at`   DATETIME     DEFAULT NULL,
                `deletion_requested_by`   INT {$sign} NOT NULL DEFAULT 0,
                `deletion_decided_at`     DATETIME     DEFAULT NULL,
                `deletion_decided_by`     INT {$sign} NOT NULL DEFAULT 0,
                `deletion_previous_lists_id` INT {$sign} NOT NULL DEFAULT 0,
                `deletion_previous_status`   VARCHAR(30)  NOT NULL DEFAULT '',
                `deletion_previous_is_locked` TINYINT(1)  NOT NULL DEFAULT 0,
                `date_creation`           DATETIME     DEFAULT NULL,
                `date_mod`                DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_boards_id` (`plugin_tralla_boards_id`),
                KEY `plugin_tralla_lists_id` (`plugin_tralla_lists_id`),
                KEY `parent_cards_id` (`parent_cards_id`),
                KEY `family_cards_id` (`family_cards_id`),
                KEY `code_root_cards_id` (`code_root_cards_id`),
                KEY `family_seq` (`family_seq`),
                KEY `split_from_cards_id` (`split_from_cards_id`),
                KEY `stage` (`stage`),
                KEY `status` (`status`),
                KEY `rank` (`rank`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // Colunas de exclusão em tabelas de cards já existentes.
    $cards_columns = [
        'entities_id'                => "INT {$sign} NOT NULL DEFAULT 0",
        'tickets_id'                 => "INT {$sign} NOT NULL DEFAULT 0",
        'call_category'              => "VARCHAR(255) NOT NULL DEFAULT ''",
        'call_subcategory'           => "VARCHAR(255) NOT NULL DEFAULT ''",
        'service_report'              => 'LONGTEXT DEFAULT NULL',
        'call_comments'               => 'LONGTEXT DEFAULT NULL',
        'update_mode'                 => "VARCHAR(20) NOT NULL DEFAULT ''",
        'update_solution'             => 'LONGTEXT DEFAULT NULL',
        'update_observation'          => 'LONGTEXT DEFAULT NULL',
        'workflow_type'               => "VARCHAR(20) NOT NULL DEFAULT 'maintenance' COMMENT 'maintenance|call'",
        'is_deleted'                  => 'TINYINT(1)   NOT NULL DEFAULT 0',
        'approval_kind'               => "VARCHAR(20)  NOT NULL DEFAULT 'maintenance' COMMENT 'maintenance|deletion|edit|split|call_release'",
        'edit_payload'                => 'LONGTEXT     DEFAULT NULL',
        'family_cards_id'             => "INT {$sign} NOT NULL DEFAULT 0",
        'code_root_cards_id'          => "INT {$sign} NOT NULL DEFAULT 0",
        'family_seq'                  => "INT {$sign} NOT NULL DEFAULT 1",
        'split_from_cards_id'         => "INT {$sign} NOT NULL DEFAULT 0",
        'deletion_reason'             => 'TEXT         DEFAULT NULL',
        'deletion_requested_at'       => 'DATETIME     DEFAULT NULL',
        'deletion_requested_by'       => "INT {$sign} NOT NULL DEFAULT 0",
        'deletion_decided_at'         => 'DATETIME     DEFAULT NULL',
        'deletion_decided_by'         => "INT {$sign} NOT NULL DEFAULT 0",
        'deletion_previous_lists_id'  => "INT {$sign} NOT NULL DEFAULT 0",
        'deletion_previous_status'    => "VARCHAR(30)  NOT NULL DEFAULT ''",
        'deletion_previous_is_locked' => 'TINYINT(1)   NOT NULL DEFAULT 0',
        'priority'                    => "VARCHAR(2)   NOT NULL DEFAULT '' COMMENT 'P1..P4'",
        'date_sla_start'              => 'DATETIME     DEFAULT NULL',
        'withdrawal_notice_marked'    => "TINYINT(1) NOT NULL DEFAULT '0'",
        'code_number'                 => "INT {$sign} NOT NULL DEFAULT 0",
        'pending_reminded_at'         => 'DATETIME     DEFAULT NULL',
        'is_paused'                   => "TINYINT(1)   NOT NULL DEFAULT '0'",
        'is_draft'                    => "TINYINT(1)   NOT NULL DEFAULT '0'",
        'paused_at'                   => 'DATETIME     DEFAULT NULL',
        'paused_seconds'              => "INT {$sign} NOT NULL DEFAULT 0",
        'pause_reason'                => 'TEXT         DEFAULT NULL',
        'sla_alerts_sent'             => "VARCHAR(255) NOT NULL DEFAULT ''",
        'whatsapp_chats_id'           => "INT {$sign} NOT NULL DEFAULT 0",
        'whatsapp_transcript'         => 'LONGTEXT     DEFAULT NULL',
        'whatsapp_previous_chats'     => "VARCHAR(255) NOT NULL DEFAULT ''",
    ];
    $added_is_deleted = false;
    $added_approval_kind = false;
    foreach ($cards_columns as $field => $definition) {
        if (!$DB->fieldExists('glpi_plugin_tralla_cards', $field)) {
            $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_cards` ADD COLUMN `{$field}` {$definition}") or die($DB->error());
            if ($field === 'code_root_cards_id') {
                $DB->doQuery('ALTER TABLE `glpi_plugin_tralla_cards` ADD KEY `code_root_cards_id` (`code_root_cards_id`)') or die($DB->error());
            }
            if ($field === 'is_deleted') {
                $added_is_deleted = true;
            } elseif ($field === 'approval_kind') {
                $added_approval_kind = true;
            }
        }
    }
    // Backfill somente quando a coluna acabou de ser criada: nunca reseta
    // dados em atualizações posteriores.
    if ($added_is_deleted) {
        $DB->update(
            'glpi_plugin_tralla_cards',
            ['is_deleted' => 0],
            ['id' => ['>', 0]]
        );
    }
    if ($added_approval_kind) {
        $DB->update(
            'glpi_plugin_tralla_cards',
            ['approval_kind' => 'maintenance'],
            ['id' => ['>', 0]]
        );
    }
    // Famílias: todo card stage 1 é raiz da própria família; stage 2 herda do pai.
    // Idempotente: só toca linhas ainda não preenchidas.
    $DB->doQuery("
        UPDATE `glpi_plugin_tralla_cards`
        SET `family_cards_id` = `id`, `family_seq` = 1
        WHERE `stage` = 1 AND (`family_cards_id` = 0 OR `family_seq` = 0)
    ") or die($DB->error());
    $DB->doQuery("
        UPDATE `glpi_plugin_tralla_cards` AS c2
        INNER JOIN `glpi_plugin_tralla_cards` AS c1 ON c1.id = c2.parent_cards_id
        SET c2.family_cards_id = c1.family_cards_id, c2.family_seq = c1.family_seq
        WHERE c2.stage = 2 AND (c2.family_cards_id = 0 OR c2.family_seq = 0)
    ") or die($DB->error());
    $DB->doQuery("
        UPDATE `glpi_plugin_tralla_cards`
        SET `family_cards_id` = `parent_cards_id`, `family_seq` = 1
        WHERE `stage` = 2 AND `parent_cards_id` > 0 AND (`family_cards_id` = 0 OR `family_seq` = 0)
    ") or die($DB->error());

    // A retirada usa family_cards_id; a numeração também inclui cards pendentes
    // separados que continuam o código visual da origem. Reconstitui a ordem de
    // criação, incluindo cards arquivados. Aprovações não consomem número (28/2 é
    // o primeiro separado): mostram o código do card de origem.
    $visualRoots = [];
    $visualNumbers = [];
    $codeFixes = [];
    foreach ($DB->request([
        'SELECT' => ['id', 'stage', 'parent_cards_id', 'split_from_cards_id', 'family_cards_id', 'code_root_cards_id', 'family_seq'],
        'FROM'   => 'glpi_plugin_tralla_cards',
        'ORDER'  => 'id ASC',
    ]) as $codeCard) {
        $cardId = (int) $codeCard['id'];
        $sourceId = (int) $codeCard['stage'] === 2
            ? (int) $codeCard['parent_cards_id']
            : (int) $codeCard['split_from_cards_id'];
        // Numeração já gravada não é refeita: o card pausado que saiu da família guarda
        // split_from_cards_id, mas tem número próprio.
        if ((int) $codeCard['code_root_cards_id'] > 0) {
            $root = (int) $codeCard['code_root_cards_id'];
            $visualRoots[$cardId] = $root;
            if ((int) $codeCard['stage'] !== 2) {
                $visualNumbers[$root] = max($visualNumbers[$root] ?? 0, (int) $codeCard['family_seq']);
            }
            continue;
        }
        $root = $sourceId > 0 && isset($visualRoots[$sourceId]) ? $visualRoots[$sourceId] : 0;
        if ($root <= 0) {
            $root = (int) $codeCard['family_cards_id'] ?: $cardId;
        }
        $visualRoots[$cardId] = $root;
        $visualSeq = (int) $codeCard['family_seq'];
        if ((int) $codeCard['stage'] !== 2) {
            $visualNumbers[$root] = ($visualNumbers[$root] ?? 0) + 1;
            $visualSeq = $visualNumbers[$root];
        }
        if ((int) $codeCard['code_root_cards_id'] !== $root
            || (int) $codeCard['family_seq'] !== $visualSeq) {
            $codeFixes[$cardId] = [
                'code_root_cards_id' => $root,
                'family_seq' => $visualSeq,
            ];
        }
    }
    if ($codeFixes !== []) {
        $DB->beginTransaction();
        try {
            foreach ($codeFixes as $cardId => $codeFields) {
                if ($DB->update('glpi_plugin_tralla_cards', $codeFields, ['id' => $cardId]) === false) {
                    throw new RuntimeException('Falha ao corrigir a numeração visual dos cards.');
                }
            }
            $DB->commit();
        } catch (Throwable $e) {
            $DB->rollBack();
            throw $e;
        }
    }

    // Número visual sequencial por quadro (1, 2, 3...) para cada card raiz, independente
    // do id interno, que também é consumido por cards de aprovação. Idempotente.
    $nextNumber = [];
    foreach ($DB->request([
        'SELECT' => ['plugin_tralla_boards_id', 'MAX' => 'code_number AS max_number'],
        'FROM'   => 'glpi_plugin_tralla_cards',
        'GROUPBY' => 'plugin_tralla_boards_id',
    ]) as $row) {
        $nextNumber[(int) $row['plugin_tralla_boards_id']] = (int) $row['max_number'];
    }
    foreach ($DB->request([
        'SELECT' => ['id', 'plugin_tralla_boards_id', 'code_root_cards_id', 'family_cards_id'],
        'FROM'   => 'glpi_plugin_tralla_cards',
        'WHERE'  => ['stage' => 1, 'code_number' => 0],
        'ORDER'  => 'id ASC',
    ]) as $row) {
        $cardId = (int) $row['id'];
        $root = (int) $row['code_root_cards_id'] ?: (int) $row['family_cards_id'] ?: $cardId;
        if ($root !== $cardId) {
            continue;
        }
        $boardId = (int) $row['plugin_tralla_boards_id'];
        $nextNumber[$boardId] = ($nextNumber[$boardId] ?? 0) + 1;
        $DB->update('glpi_plugin_tralla_cards', ['code_number' => $nextNumber[$boardId]], ['id' => $cardId]);
    }

    if ($cards_table_existed) {
        $DB->doQuery("
            ALTER TABLE `glpi_plugin_tralla_cards`
            MODIFY `status` VARCHAR(30) NOT NULL DEFAULT '' COMMENT 'normal,pending,in_progress,waiting_approval,withdrawal,done,approved,rejected,deletion_pending,deleted'
        ") or die($DB->error());
        $DB->doQuery("
            ALTER TABLE `glpi_plugin_tralla_cards`
            MODIFY `approval_kind` VARCHAR(20) NOT NULL DEFAULT 'maintenance' COMMENT 'maintenance|deletion|edit|split|call_release'
        ") or die($DB->error());
    }

    if (!$DB->tableExists('glpi_plugin_tralla_machine_models')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_machine_models` (
                `id`           INT {$sign} NOT NULL AUTO_INCREMENT,
                `name`         VARCHAR(255) NOT NULL DEFAULT '',
                `entities_id`  INT {$sign} NOT NULL DEFAULT '0',
                `is_recursive` TINYINT(1)   NOT NULL DEFAULT '0',
                `comment`      TEXT         DEFAULT NULL,
                `is_archived`  TINYINT(1)   NOT NULL DEFAULT '0',
                `users_id`     INT {$sign} NOT NULL DEFAULT '0',
                `date_creation` DATETIME    DEFAULT NULL,
                `date_mod`      DATETIME    DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `entities_id` (`entities_id`),
                KEY `name` (`name`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    if (!$DB->tableExists('glpi_plugin_tralla_machines')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_machines` (
                `id`                            INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id`        INT {$sign} NOT NULL DEFAULT '0',
                `plugin_tralla_machine_models_id` INT {$sign} NOT NULL DEFAULT '0',
                `machine_number`                INT {$sign} NOT NULL DEFAULT '0' COMMENT 'número fixo da máquina na família do card',
                `label`                         VARCHAR(255) NOT NULL DEFAULT '',
                `serial`                        VARCHAR(255) NOT NULL DEFAULT '',
                `report`                        LONGTEXT     DEFAULT NULL,
                `status`                        VARCHAR(30)  NOT NULL DEFAULT '' COMMENT 'pending,in_progress,done,not_repairable,warranty,damaged',
                `service_done`                  TINYINT(1)   NOT NULL DEFAULT '0',
                `needs_inventory`               TINYINT(1)   NOT NULL DEFAULT '0',
                `needs_backup`                  TINYINT(1)   NOT NULL DEFAULT '0',
                `backup_extracted_at`           DATETIME     DEFAULT NULL,
                `backup_extracted_by`           INT {$sign} NOT NULL DEFAULT '0',
                `backup_done_at`                DATETIME     DEFAULT NULL,
                `backup_done_by`                INT {$sign} NOT NULL DEFAULT '0',
                `inventory_items_id`            INT {$sign} NOT NULL DEFAULT '0',
                `rank`                          DOUBLE       NOT NULL DEFAULT '0',
                `report_saved_at`               DATETIME     DEFAULT NULL,
                `date_creation`                 DATETIME     DEFAULT NULL,
                `date_mod`                      DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`),
                KEY `plugin_tralla_machine_models_id` (`plugin_tralla_machine_models_id`),
                KEY `status` (`status`),
                KEY `rank` (`rank`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    if (!$DB->tableExists('glpi_plugin_tralla_history')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_history` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `users_id`               INT {$sign} NOT NULL DEFAULT '0',
                `action`                 VARCHAR(60)  NOT NULL DEFAULT '',
                `details`                TEXT         DEFAULT NULL,
                `ticket_followups_id`    INT {$sign} NOT NULL DEFAULT '0',
                `date_creation`          DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`),
                KEY `date_creation` (`date_creation`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }
    $ticketSyncMigration = false;
    if (!$DB->fieldExists('glpi_plugin_tralla_history', 'ticket_followups_id')) {
        $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_history` ADD COLUMN `ticket_followups_id` INT {$sign} NOT NULL DEFAULT '0'") or die($DB->error());
        $ticketSyncMigration = true;
    }

    if (!$DB->tableExists('glpi_plugin_tralla_configs')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_configs` (
                `id`            INT {$sign} NOT NULL AUTO_INCREMENT,
                `config_key`    VARCHAR(100) NOT NULL DEFAULT '',
                `config_value`  LONGTEXT     DEFAULT NULL,
                `date_creation` DATETIME     DEFAULT NULL,
                `date_mod`      DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uniq_config_key` (`config_key`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }
    if ($ticketSyncMigration) {
        $lastHistory = $DB->request(['SELECT' => ['MAX' => 'id AS last_id'], 'FROM' => 'glpi_plugin_tralla_history'])->current();
        $DB->insert('glpi_plugin_tralla_configs', [
            'config_key' => 'ticket_sync_start_history_id',
            'config_value' => (string) (int) ($lastHistory['last_id'] ?? 0),
            'date_creation' => date('Y-m-d H:i:s'),
            'date_mod' => date('Y-m-d H:i:s'),
        ]);
    }

    if (!$DB->tableExists('glpi_plugin_tralla_notifications')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_notifications` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `type`                   VARCHAR(40)  NOT NULL DEFAULT '',
                `channel`                VARCHAR(20)  NOT NULL DEFAULT 'log',
                `recipient`              VARCHAR(255) NOT NULL DEFAULT '',
                `status`                 VARCHAR(20)  NOT NULL DEFAULT 'sent',
                `message`                TEXT         DEFAULT NULL,
                `date_creation`          DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`),
                KEY `type` (`type`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // Calendário de envios: dias tirados do envio ou forçados (além dos feriados automáticos).
    if (!$DB->tableExists('glpi_plugin_tralla_entity_contacts')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_entity_contacts` (
                `id`            INT {$sign} NOT NULL AUTO_INCREMENT,
                `entities_id`   INT {$sign} NOT NULL DEFAULT '0',
                `type`          VARCHAR(10)  NOT NULL DEFAULT 'email' COMMENT 'email ou whatsapp',
                `value`         VARCHAR(255) NOT NULL DEFAULT '',
                `name`          VARCHAR(255) NOT NULL DEFAULT '',
                `users_id`      INT {$sign} NOT NULL DEFAULT '0',
                `date_creation` DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `entity_contact` (`entities_id`, `type`, `value`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // Cards derivados (separação, pendentes, aprovações) não copiavam a entidade e ficaram na raiz.
    // O nome do card é o nome da escola: só corrige quando ele aponta para uma única entidade.
    $entityByName = [];
    foreach ($DB->request(['SELECT' => ['id', 'name'], 'FROM' => 'glpi_entities', 'WHERE' => ['id' => ['>', 0]]]) as $entityRow) {
        $entityKey = mb_strtolower(trim((string) $entityRow['name']));
        $entityByName[$entityKey] = isset($entityByName[$entityKey]) ? 0 : (int) $entityRow['id'];
    }
    foreach ($DB->request([
        'SELECT' => ['id', 'name'],
        'FROM'   => 'glpi_plugin_tralla_cards',
        'WHERE'  => ['entities_id' => 0],
    ]) as $cardRow) {
        $entityId = $entityByName[mb_strtolower(trim((string) $cardRow['name']))] ?? 0;
        if ($entityId > 0) {
            $DB->update('glpi_plugin_tralla_cards', ['entities_id' => $entityId], ['id' => (int) $cardRow['id']]);
        }
    }

    if (!$DB->tableExists('glpi_plugin_tralla_calendar_days')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_calendar_days` (
                `id`            INT {$sign} NOT NULL AUTO_INCREMENT,
                `day`           DATE         NOT NULL,
                `mode`          VARCHAR(10)  NOT NULL DEFAULT 'skip' COMMENT 'skip=sem envio, force=envio forçado',
                `reason`        VARCHAR(255) NOT NULL DEFAULT '',
                `users_id`      INT {$sign} NOT NULL DEFAULT '0',
                `date_creation` DATETIME     DEFAULT NULL,
                `date_mod`      DATETIME     DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `day` (`day`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
        // Traz as exceções futuras do calendário de lembretes do KanPro, que será desativado.
        if ($DB->tableExists('glpi_plugin_kanpro_lembrete_days')) {
            $DB->doQuery("
                INSERT IGNORE INTO `glpi_plugin_tralla_calendar_days` (`day`, `mode`, `reason`, `users_id`, `date_creation`, `date_mod`)
                SELECT `date`, `mode`, COALESCE(`reason`, ''), `users_id`, NOW(), NOW()
                FROM `glpi_plugin_kanpro_lembrete_days`
                WHERE `mode` IN ('skip', 'force') AND `date` >= CURDATE()
            ") or die($DB->error());
        }
    }

    if (!$DB->tableExists('glpi_plugin_tralla_update_items')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_update_items` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `title`                  VARCHAR(500) NOT NULL DEFAULT '',
                `is_done`                TINYINT(1) NOT NULL DEFAULT '0',
                `rank`                   DOUBLE NOT NULL DEFAULT '0',
                `date_creation`          DATETIME DEFAULT NULL,
                `date_mod`               DATETIME DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    if (!$DB->tableExists('glpi_plugin_tralla_files')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_files` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `plugin_tralla_update_items_id` INT {$sign} NOT NULL DEFAULT '0',
                `original_name`          VARCHAR(255) NOT NULL DEFAULT '',
                `stored_name`            VARCHAR(40) NOT NULL DEFAULT '',
                `file_size`              BIGINT UNSIGNED NOT NULL DEFAULT '0',
                `users_id`               INT {$sign} NOT NULL DEFAULT '0',
                `date_creation`          DATETIME DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`),
                KEY `plugin_tralla_update_items_id` (`plugin_tralla_update_items_id`),
                UNIQUE KEY `stored_name` (`stored_name`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    // 1.10.0: máquina do card vinculada a um ativo do GLPI (histórico de manutenção do ativo).
    if (!$DB->fieldExists('glpi_plugin_tralla_machines', 'asset_itemtype')) {
        $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_machines` ADD COLUMN `asset_itemtype` VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'tipo do ativo vinculado (inventory_items_id = id)'");
    }

    // 1.11.0: avaliação técnica da máquina, espelhada no campo personalizado do ativo vinculado.
    $newRating = !$DB->fieldExists('glpi_plugin_tralla_machines', 'technical_rating');
    if ($newRating) {
        $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_machines` ADD COLUMN `technical_rating` VARCHAR(30) NOT NULL DEFAULT '' AFTER `status`") or die($DB->error());
    }
    require_once __DIR__ . '/inc/helpers.php';
    require_once __DIR__ . '/inc/asset.class.php';
    // A coluna só entra na visão padrão uma vez: quem a remover depois não a vê voltar.
    PluginTrallaAsset::installRatingField($newRating);

    // 1.9.0: quadro Preventiva por mês (cada quadro só recebe as respostas do mês dele).
    if (!$DB->fieldExists('glpi_plugin_tralla_boards', 'period')) {
        $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_boards` ADD COLUMN `period` VARCHAR(7) DEFAULT NULL COMMENT 'Preventiva: mês das respostas (AAAA-MM)'");
        $DB->doQuery("UPDATE `glpi_plugin_tralla_boards` SET `period` = DATE_FORMAT(`date_creation`, '%Y-%m') WHERE `type` = 'preventiva' AND (`period` IS NULL OR `period` = '')");
    }

    // 1.8.0: respostas do formulário de Preventiva, em campos próprios (uma por card).
    if (!$DB->tableExists('glpi_plugin_tralla_preventiva_answers')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_preventiva_answers` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `response_id`            VARCHAR(64) NOT NULL DEFAULT '',
                `answered_at`            DATETIME DEFAULT NULL,
                `has_problems`           TINYINT(1) NOT NULL DEFAULT '0',
                `problems_text`          TEXT DEFAULT NULL,
                `improvements_text`      TEXT DEFAULT NULL,
                `date_creation`          DATETIME DEFAULT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`),
                UNIQUE KEY `response_id` (`response_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
    }

    if (!$DB->tableExists('glpi_plugin_tralla_comments')) {
        $DB->doQuery("
            CREATE TABLE `glpi_plugin_tralla_comments` (
                `id`                     INT {$sign} NOT NULL AUTO_INCREMENT,
                `plugin_tralla_cards_id` INT {$sign} NOT NULL DEFAULT '0',
                `users_id`               INT {$sign} NOT NULL DEFAULT '0',
                `content`                TEXT DEFAULT NULL,
                `date_creation`          DATETIME DEFAULT NULL,
                PRIMARY KEY (`id`),
                KEY `plugin_tralla_cards_id` (`plugin_tralla_cards_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET={$charset} COLLATE={$collation}
        ") or die($DB->error());
        // O antigo campo único de comentários vira a primeira mensagem da conversa,
        // com o autor e a data da última edição registrada no histórico.
        $DB->doQuery("
            INSERT INTO `glpi_plugin_tralla_comments` (`plugin_tralla_cards_id`, `users_id`, `content`, `date_creation`)
            SELECT c.`id`,
                   COALESCE((SELECT h.`users_id` FROM `glpi_plugin_tralla_history` AS h
                             WHERE h.`plugin_tralla_cards_id` = c.`id` AND h.`action` = 'call_comments_updated'
                             ORDER BY h.`id` DESC LIMIT 1), 0),
                   TRIM(c.`call_comments`),
                   COALESCE((SELECT h.`date_creation` FROM `glpi_plugin_tralla_history` AS h
                             WHERE h.`plugin_tralla_cards_id` = c.`id` AND h.`action` = 'call_comments_updated'
                             ORDER BY h.`id` DESC LIMIT 1), c.`date_mod`)
            FROM `glpi_plugin_tralla_cards` AS c
            WHERE c.`call_comments` IS NOT NULL AND TRIM(c.`call_comments`) <> ''
        ") or die($DB->error());
    }

    // Garante que o criador de cada quadro existente seja SuperAdmin.
    require_once __DIR__ . '/inc/boarduser.class.php';
    foreach ($DB->request([
        'SELECT' => ['id', 'users_id'],
        'FROM'   => 'glpi_plugin_tralla_boards',
        'WHERE'  => ['users_id' => ['>', 0]],
    ]) as $board) {
        $memberCount = countElementsInTable('glpi_plugin_tralla_boards_users', [
            'plugin_tralla_boards_id' => (int) $board['id'],
        ]);
        if (!tralla_should_backfill_creator($memberCount, (int) $board['users_id'])) {
            continue;
        }
        PluginTrallaBoardUser::addCreator((int) $board['id'], (int) $board['users_id']);
    }

    // Configurações padrão — nunca sobrescreve ajuste do administrador.
    $now = $_SESSION['glpi_currenttime'] ?? date('Y-m-d H:i:s');
    $defaults = [
        'assignature_url'       => '',
        'assignature_token'     => bin2hex(random_bytes(24)),
        'approval_group'        => '0',
        'notification_enabled'  => '1',
        'notification_emails'   => '',
        'pending_hours'         => '1',
        'withdrawal_hours'      => '24',
    ];
    foreach ($defaults as $key => $value) {
        $exists = $DB->request([
            'SELECT' => ['id'],
            'FROM'   => 'glpi_plugin_tralla_configs',
            'WHERE'  => ['config_key' => $key],
            'LIMIT'  => 1,
        ])->current();
        if (!$exists) {
            $DB->insert('glpi_plugin_tralla_configs', [
                'config_key'    => $key,
                'config_value'  => $value,
                'date_creation' => $now,
                'date_mod'      => $now,
            ]);
        }
    }

    // 1.6.0: máquinas sem status passam a "Em andamento" (opção "Não preenchido" removida).
    if ($DB->tableExists('glpi_plugin_tralla_machines')) {
        $DB->update('glpi_plugin_tralla_machines', ['status' => 'in_progress'], ['status' => '']);
        $DB->update('glpi_plugin_tralla_machines', ['service_done' => 0], ['status' => 'in_progress', 'service_done' => 1]);
    }

    // 1.7.16: máquina marcada como "precisa de backup" na liberação.
    if ($DB->tableExists('glpi_plugin_tralla_machines')
        && !$DB->fieldExists('glpi_plugin_tralla_machines', 'needs_backup')) {
        $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_machines` ADD COLUMN `needs_backup` TINYINT(1) NOT NULL DEFAULT '0' AFTER `needs_inventory`") or die($DB->error());
    }
    if ($DB->tableExists('glpi_plugin_tralla_machines')) {
        foreach ([
            'backup_extracted_at' => 'DATETIME DEFAULT NULL',
            'backup_extracted_by' => "INT {$sign} NOT NULL DEFAULT '0'",
            'backup_done_at'      => 'DATETIME DEFAULT NULL',
            'backup_done_by'      => "INT {$sign} NOT NULL DEFAULT '0'",
        ] as $field => $definition) {
            if (!$DB->fieldExists('glpi_plugin_tralla_machines', $field)) {
                $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_machines` ADD COLUMN `{$field}` {$definition}") or die($DB->error());
            }
        }
    }

    // 1.7.11: número fixo da máquina (Tablet Positivo #5 continua #5 depois de separar o card).
    // Máquinas antigas seguem a ordem de cadastro dentro da família; já numeradas não mudam.
    if ($DB->tableExists('glpi_plugin_tralla_machines')) {
        if (!$DB->fieldExists('glpi_plugin_tralla_machines', 'machine_number')) {
            $DB->doQuery("ALTER TABLE `glpi_plugin_tralla_machines` ADD COLUMN `machine_number` INT {$sign} NOT NULL DEFAULT '0' AFTER `plugin_tralla_machine_models_id`") or die($DB->error());
        }
        $machineRows = [];
        $lastNumbers = [];
        foreach ($DB->request([
            'SELECT'     => ['m.id AS machine_id', 'm.machine_number AS machine_number', 'c.id AS card_id', 'c.code_root_cards_id AS code_root'],
            'FROM'       => 'glpi_plugin_tralla_machines AS m',
            'INNER JOIN' => ['glpi_plugin_tralla_cards AS c' => ['ON' => ['m' => 'plugin_tralla_cards_id', 'c' => 'id']]],
            'ORDER'      => 'm.id ASC',
        ]) as $machineRow) {
            $machineRoot = (int) $machineRow['code_root'] ?: (int) $machineRow['card_id'];
            $machineRows[] = [(int) $machineRow['machine_id'], (int) $machineRow['machine_number'], $machineRoot];
            $lastNumbers[$machineRoot] = max($lastNumbers[$machineRoot] ?? 0, (int) $machineRow['machine_number']);
        }
        foreach ($machineRows as [$machineId, $machineNumber, $machineRoot]) {
            if ($machineNumber <= 0) {
                $lastNumbers[$machineRoot]++;
                $DB->update('glpi_plugin_tralla_machines', ['machine_number' => $lastNumbers[$machineRoot]], ['id' => $machineId]);
            }
        }
    }

    // 1.6.0: em quadros de manutenção, "Manutenção Aprovação" fica à esquerda
    // de "Manutenção Pendente". Roda uma única vez (marcador em configs).
    $reorderFlag = $DB->request([
        'SELECT' => ['id'],
        'FROM'   => 'glpi_plugin_tralla_configs',
        'WHERE'  => ['config_key' => 'lists_order_approval_first'],
        'LIMIT'  => 1,
    ])->current();
    if (!$reorderFlag) {
        foreach ($DB->request([
            'SELECT' => ['id'],
            'FROM'   => 'glpi_plugin_tralla_boards',
            'WHERE'  => ['type' => 'maintenance'],
        ]) as $maintenanceBoard) {
            $boardLists = [];
            foreach ($DB->request([
                'SELECT' => ['id', 'category', 'rank'],
                'FROM'   => 'glpi_plugin_tralla_lists',
                'WHERE'  => [
                    'plugin_tralla_boards_id' => (int) $maintenanceBoard['id'],
                    'category' => ['maintenance_pending', 'maintenance_approval'],
                ],
            ]) as $boardList) {
                $boardLists[(string) $boardList['category']] = $boardList;
            }
            if (isset($boardLists['maintenance_pending'], $boardLists['maintenance_approval'])
                && (float) $boardLists['maintenance_approval']['rank'] > (float) $boardLists['maintenance_pending']['rank']) {
                $DB->update('glpi_plugin_tralla_lists', [
                    'rank' => (float) $boardLists['maintenance_pending']['rank'] - 0.5,
                ], ['id' => (int) $boardLists['maintenance_approval']['id']]);
            }
        }
        $DB->insert('glpi_plugin_tralla_configs', [
            'config_key'    => 'lists_order_approval_first',
            'config_value'  => '1',
            'date_creation' => $now,
            'date_mod'      => $now,
        ]);
    }

    require_once __DIR__ . '/inc/profile.class.php';
    PluginTrallaProfile::install();

    require_once __DIR__ . '/inc/cron.class.php';
    if (class_exists('CronTask')) {
        CronTask::register(
            'PluginTrallaCron',
            'notify',
            MINUTE_TIMESTAMP,
            [
                'state'        => CronTask::STATE_WAITING,
                'mode'         => CronTask::MODE_EXTERNAL,
                'comment'      => 'Tralla: notificações de cards pendentes e retiradas',
                'logs_lifetime' => 30,
            ]
        );
        // Lembretes de Pendente a cada 5 minutos (P1) exigem a tarefa rodando a cada minuto.
        $DB->update('glpi_crontasks', ['frequency' => MINUTE_TIMESTAMP], [
            'itemtype' => 'PluginTrallaCron',
            'name'     => 'notify',
        ]);
    }

    return true;
}

/**
 * Atualização: schema é idempotente.
 */
function plugin_tralla_update(): bool
{
    return plugin_tralla_install();
}

/**
 * Desinstalação completa.
 */
function plugin_tralla_uninstall(): bool
{
    global $DB;

    require_once __DIR__ . '/inc/profile.class.php';
    PluginTrallaProfile::uninstall();

    if (class_exists('CronTask')) {
        CronTask::unregister('PluginTrallaCron', 'notify');
    }

    $tables = [
        'glpi_plugin_tralla_entity_contacts',
        'glpi_plugin_tralla_calendar_days',
        'glpi_plugin_tralla_files',
        'glpi_plugin_tralla_comments',
        'glpi_plugin_tralla_preventiva_answers',
        'glpi_plugin_tralla_update_items',
        'glpi_plugin_tralla_notifications',
        'glpi_plugin_tralla_history',
        'glpi_plugin_tralla_machines',
        'glpi_plugin_tralla_machine_models',
        'glpi_plugin_tralla_cards',
        'glpi_plugin_tralla_boards_users',
        'glpi_plugin_tralla_lists',
        'glpi_plugin_tralla_boards',
        'glpi_plugin_tralla_configs',
    ];

    foreach ($tables as $table) {
        if ($DB->tableExists($table)) {
            $DB->doQuery("DROP TABLE `{$table}`");
        }
    }

    return true;
}
