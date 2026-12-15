<?php
if (!defined('GLPI_ROOT')) {
    die("Sorry. You can't access this file directly");
}

/**
 * Configurações globais do [URE] Tralla.
 */
class PluginTrallaConfig
{
    public const TABLE = 'glpi_plugin_tralla_configs';

    private static ?array $cache = null;

    public static function defaults(): array
    {
        return [
            'assignature_url'      => '',
            'assignature_token'    => '',
            'approval_group'       => '0',
            'notification_enabled' => '1',
            'notification_emails'  => '',
            'pending_hours'        => '1',
            'withdrawal_hours'     => '24',
            'assignature_id_offset' => '0',
            'ticket_sync_enabled' => '1',
            'ticket_sync_start_history_id' => '0',
            'sheet_sync_enabled' => '0',
            'sheet_board_id' => '0',
            'sheet_tab' => 'Página1',
            'sheet_first_row' => '463',
            'sheet_credentials_path' => '',
            'sheet_last_attempt' => '0',
            'sheet_last_success' => '0',
            'sheet_last_error' => '',
            'groq_api_key_encrypted' => '',
            'groq_model' => 'openai/gpt-oss-20b',
            'preventiva_url' => '',
            'preventiva_secret_encrypted' => '',
            'preventiva_last_attempt' => '0',
            'preventiva_last_sync' => '0',
            'preventiva_last_error' => '',
            'preventiva_exclude' => '9, 25',
            'preventiva_last_import' => '0',
            'preventiva_last_import_attempt' => '0',
            // Períodos de inventário (P5), JSON [{from, until}] em Y-m-d.
            // Avisos de WhatsApp em grupos, pelo n8n (webhook que recebe {tipo, texto}).
            'group_webhook_url' => '',
            'group_webhook_secret_encrypted' => '',
            'p5_periods' => '[{"from":"2026-12-01","until":"2027-01-31"}]',
        ];
    }

    public static function getAll(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }

        global $DB;

        $values = self::defaults();
        if ($DB->tableExists(self::TABLE)) {
            foreach ($DB->request(['FROM' => self::TABLE]) as $row) {
                $values[(string) $row['config_key']] = (string) ($row['config_value'] ?? '');
            }
        }

        self::$cache = $values;

        return self::$cache;
    }

    public static function get(string $key, string $default = ''): string
    {
        $values = self::getAll();

        return array_key_exists($key, $values) ? (string) $values[$key] : $default;
    }

    public static function getInt(string $key, int $default = 0): int
    {
        $value = self::get($key, (string) $default);

        return $value === '' ? $default : (int) $value;
    }

    public static function getBool(string $key, bool $default = false): bool
    {
        $value = self::get($key, $default ? '1' : '0');

        return $value === '1' || $value === 'true';
    }

    public static function set(string $key, string $value): void
    {
        global $DB;

        $now = tralla_now();
        $exists = $DB->request([
            'SELECT' => ['id'],
            'FROM'   => self::TABLE,
            'WHERE'  => ['config_key' => $key],
            'LIMIT'  => 1,
        ])->current();

        if ($exists) {
            $DB->update(self::TABLE, [
                'config_value' => $value,
                'date_mod'     => $now,
            ], ['config_key' => $key]);
        } else {
            $DB->insert(self::TABLE, [
                'config_key'    => $key,
                'config_value'  => $value,
                'date_creation' => $now,
                'date_mod'      => $now,
            ]);
        }

        self::$cache = null;
    }

    public static function assignatureUrl(): string
    {
        return trim(self::get('assignature_url'));
    }

    public static function assignatureToken(): string
    {
        return trim(self::get('assignature_token'));
    }

    /** Webhook do n8n que manda os avisos para os grupos; vazio = avisos individuais como antes. */
    public static function groupWebhookUrl(): string
    {
        return trim(self::get('group_webhook_url'));
    }

    public static function groupWebhookSecret(): string
    {
        $encrypted = self::get('group_webhook_secret_encrypted');
        try {
            return $encrypted === '' ? '' : (string) (new GLPIKey())->decrypt($encrypted);
        } catch (Throwable $e) {
            return '';
        }
    }

    /** Avisos de WhatsApp vão para os grupos (n8n) no lugar das mensagens individuais? */
    public static function groupNotifyEnabled(): bool
    {
        return self::groupWebhookUrl() !== '' && self::groupWebhookSecret() !== '';
    }

    public static function saveGroupWebhook(string $url, string $secret, bool $removeSecret): void
    {
        $url = trim($url);
        if ($url !== '' && (!filter_var($url, FILTER_VALIDATE_URL) || !preg_match('~^https?://~i', $url))) {
            throw new RuntimeException('A URL do webhook do n8n é inválida.');
        }
        self::set('group_webhook_url', $url);
        if ($removeSecret) {
            self::set('group_webhook_secret_encrypted', '');
        } elseif (trim($secret) !== '') {
            if (!preg_match('~^[A-Za-z0-9]{20,128}$~D', trim($secret))) {
                throw new RuntimeException('O segredo do webhook do n8n é inválido.');
            }
            self::set('group_webhook_secret_encrypted', (new GLPIKey())->encrypt(trim($secret)));
        }
        self::clearCache();
    }

    public static function notificationsEnabled(): bool
    {
        return self::getBool('notification_enabled', true);
    }

    public static function notificationEmails(): array
    {
        $raw = self::get('notification_emails');
        $emails = [];

        foreach (preg_split('/[\s,;]+/', $raw) ?: [] as $email) {
            $email = trim($email);
            if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $emails[] = $email;
            }
        }

        return array_values(array_unique($emails));
    }

    public static function pendingHours(): int
    {
        return max(1, self::getInt('pending_hours', 1));
    }

    public static function withdrawalHours(): int
    {
        return max(1, self::getInt('withdrawal_hours', 24));
    }

    /**
     * URL do card no assignat-ure. Retorna '' quando não configurado.
     */
    public static function assignatureCardUrl(int $cards_id): string
    {
        $base = self::assignatureUrl();
        if ($base === '') {
            return '';
        }

        $separator = str_contains($base, '?') ? '&' : '?';

        return $base . $separator . 'card=' . self::assignatureExternalId($cards_id);
    }

    public static function assignatureTermUrl(int $cards_id): string
    {
        $base = self::assignatureUrl();
        if ($base === '' || !preg_match('~/front/request\.php(?:\?|$)~', $base)) {
            return '';
        }

        $url = preg_replace('~/front/request\.php(?=\?|$)~', '/front/term.php', $base);
        return $url . (str_contains($url, '?') ? '&' : '?') . 'card=' . self::assignatureExternalId($cards_id);
    }

    public static function assignatureExternalId(int $cards_id): int
    {
        return self::getInt('assignature_id_offset') + $cards_id;
    }

    public static function assignatureInternalId(int $externalId): int
    {
        $offset = self::getInt('assignature_id_offset');
        return $externalId > $offset ? $externalId - $offset : 0;
    }

    public static function clearCache(): void
    {
        self::$cache = null;
    }
}
