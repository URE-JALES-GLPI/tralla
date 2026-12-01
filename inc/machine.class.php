<?php
if (!defined('GLPI_ROOT')) {
    die("Sorry. You can't access this file directly");
}

require_once __DIR__ . '/helpers.php';

/**
 * Máquina vinculada a um card de manutenção.
 */
class PluginTrallaMachine extends CommonDBTM
{
    public static string $rightname = 'plugin_tralla';

    public static function getTypeName($nb = 0)
    {
        return _n('Máquina', 'Máquinas', $nb, 'tralla');
    }

    public static function getMachine(int $id): ?array
    {
        global $DB;

        $row = $DB->request([
            'FROM'  => 'glpi_plugin_tralla_machines',
            'WHERE' => ['id' => $id],
            'LIMIT' => 1,
        ])->current();

        return is_array($row) ? $row : null;
    }

    public static function getMachinesForCard(int $cards_id): array
    {
        global $DB;

        $machines = [];
        $iterator = $DB->request([
            'FROM'  => 'glpi_plugin_tralla_machines',
            'WHERE' => ['plugin_tralla_cards_id' => $cards_id],
            'ORDER' => 'rank ASC, id ASC',
        ]);

        foreach ($iterator as $row) {
            $row['model_name'] = '';
            if ((int) $row['plugin_tralla_machine_models_id'] > 0) {
                $model = PluginTrallaMachineModel::getModel((int) $row['plugin_tralla_machine_models_id'], true);
                if ($model !== null) {
                    $row['model_name'] = (string) $model['name'];
                }
            }
            if ((string) $row['status'] === '') {
                $row['status'] = 'in_progress';
            }
            $row['status_label'] = tralla_machine_status_label((string) $row['status']);
            $row['backup_extracted_by_name'] = (int) ($row['backup_extracted_by'] ?? 0) > 0 ? tralla_user_name((int) $row['backup_extracted_by']) : '';
            $row['backup_done_by_name'] = (int) ($row['backup_done_by'] ?? 0) > 0 ? tralla_user_name((int) $row['backup_done_by']) : '';
            $row['is_filled'] = tralla_machine_is_filled($row);
            $row['asset'] = (int) ($row['inventory_items_id'] ?? 0) > 0 && (string) ($row['asset_itemtype'] ?? '') !== ''
                ? PluginTrallaAsset::describe((string) $row['asset_itemtype'], (int) $row['inventory_items_id']) : null;
            if ($row['asset'] !== null) {
                $row['asset']['inventory'] = PluginTrallaAsset::inventoryInfo((string) $row['asset_itemtype'], (int) $row['inventory_items_id']);
                $row['asset']['previous'] = PluginTrallaAsset::previousCards(
                    (string) $row['asset_itemtype'], (int) $row['inventory_items_id'], (int) $row['id'], $cards_id
                );
            }
            // Sem escolha no card, mostra a que já está no ativo.
            $row['technical_rating'] = (string) ($row['technical_rating'] ?? '') ?: (string) ($row['asset']['technical_rating'] ?? '');
            $machines[] = $row;
        }

        return $machines;
    }

    public static function summarizeModels(array $machines, array $modelNames = []): string
    {
        $counts = [];
        foreach ($machines as $machine) {
            $modelId = (int) ($machine['plugin_tralla_machine_models_id'] ?? 0);
            $name = trim((string) ($modelNames[$modelId] ?? ($machine['model_name'] ?? '')));
            if ($name === '') {
                $name = 'Modelo não informado';
            }
            if (!isset($counts[$name])) {
                $counts[$name] = 0;
            }
            $counts[$name]++;
        }

        $parts = [];
        foreach ($counts as $name => $count) {
            $parts[] = $count . 'x ' . $name;
        }

        return implode(' · ', $parts);
    }

    /** Número fixo da próxima máquina: segue a família do card, então a separação não o altera. */
    private static function nextNumberForCard(int $cards_id): int
    {
        global $DB;

        $card = $DB->request([
            'SELECT' => ['code_root_cards_id'],
            'FROM'   => 'glpi_plugin_tralla_cards',
            'WHERE'  => ['id' => $cards_id],
            'LIMIT'  => 1,
        ])->current();
        $root = (int) ($card['code_root_cards_id'] ?? 0) ?: $cards_id;
        $row = $DB->request([
            'SELECT'     => ['MAX' => 'm.machine_number AS max_number'],
            'FROM'       => 'glpi_plugin_tralla_machines AS m',
            'INNER JOIN' => ['glpi_plugin_tralla_cards AS c' => ['ON' => ['m' => 'plugin_tralla_cards_id', 'c' => 'id']]],
            'WHERE'      => ['OR' => ['c.id' => $root, 'c.code_root_cards_id' => $root]],
        ])->current();

        return (int) ($row['max_number'] ?? 0) + 1;
    }

    public static function insertForCard(int $cards_id, array $data, float $rank = 0): int
    {
        global $DB;

        if ($rank <= 0) {
            $row = $DB->request([
                'SELECT' => ['MAX' => 'rank AS max_rank'],
                'FROM'   => 'glpi_plugin_tralla_machines',
                'WHERE'  => ['plugin_tralla_cards_id' => $cards_id],
            ])->current();
            $rank = (float) ($row['max_rank'] ?? 0) + 1024.0;
        }

        $now = tralla_now();

        $assetType = (string) ($data['asset_itemtype'] ?? '');
        $withAsset = $assetType !== '' && (int) ($data['inventory_items_id'] ?? 0) > 0 && PluginTrallaAsset::canLink();
        $DB->insert('glpi_plugin_tralla_machines', [
            'plugin_tralla_cards_id'          => $cards_id,
            'plugin_tralla_machine_models_id' => (int) ($data['model_id'] ?? 0),
            'machine_number'                  => self::nextNumberForCard($cards_id),
            'label'                           => tralla_normalize_label($data['label'] ?? ''),
            'serial'                          => tralla_normalize_label($data['serial'] ?? ''),
            'report'                          => '',
            'status'                          => array_key_exists((string) ($data['status'] ?? ''), tralla_machine_status_choices())
                ? (string) $data['status'] : 'in_progress',
            'service_done'                    => !empty($data['service_done'])
                && tralla_machine_service_done_allowed((string) ($data['status'] ?? 'in_progress')) ? 1 : 0,
            'needs_inventory'                 => !empty($data['needs_inventory']) ? 1 : 0,
            'inventory_items_id'              => $withAsset ? (int) $data['inventory_items_id'] : 0,
            'rank'                            => $rank,
            'report_saved_at'                 => null,
            'date_creation'                   => $now,
            'date_mod'                        => $now,
        ] + ($withAsset ? ['asset_itemtype' => $assetType] : []));

        return (int) $DB->insertId();
    }

    public static function updateMachine(int $id, array $data): bool
    {
        global $DB;

        $allowed = [];
        if (array_key_exists('report', $data)) {
            $allowed['report'] = tralla_normalize_report($data['report']);
            $allowed['report_saved_at'] = tralla_now();
        }
        if (array_key_exists('status', $data)) {
            $status = (string) $data['status'];
            $allowed['status'] = array_key_exists($status, tralla_machine_status_choices()) ? $status : 'in_progress';
        }
        if (array_key_exists('service_done', $data)) {
            $allowed['service_done'] = !empty($data['service_done']) ? 1 : 0;
        }
        if (array_key_exists('needs_inventory', $data)) {
            $allowed['needs_inventory'] = !empty($data['needs_inventory']) ? 1 : 0;
        }
        if (array_key_exists('needs_backup', $data)) {
            $allowed['needs_backup'] = !empty($data['needs_backup']) ? 1 : 0;
        }
        if (array_key_exists('label', $data)) {
            $allowed['label'] = tralla_normalize_label($data['label']);
        }
        if (array_key_exists('serial', $data)) {
            $allowed['serial'] = tralla_normalize_label($data['serial']);
        }
        if (array_key_exists('model_id', $data)) {
            $allowed['plugin_tralla_machine_models_id'] = (int) $data['model_id'];
        }
        if (array_key_exists('inventory_items_id', $data)) {
            $allowed['inventory_items_id'] = max(0, (int) $data['inventory_items_id']);
        }

        // "Serviço realizado" só vale para Pendente, Concluído, Inservível, Garantia ou Danificado.
        if (array_key_exists('status', $allowed) || array_key_exists('service_done', $allowed)) {
            $finalStatus = $allowed['status'] ?? null;
            if ($finalStatus === null) {
                $current = $DB->request([
                    'SELECT' => ['status'],
                    'FROM'   => 'glpi_plugin_tralla_machines',
                    'WHERE'  => ['id' => $id],
                    'LIMIT'  => 1,
                ])->current();
                $finalStatus = (string) ($current['status'] ?? 'in_progress');
            }
            if (!tralla_machine_service_done_allowed($finalStatus)) {
                $allowed['service_done'] = 0;
            }
        }

        if ($allowed === []) {
            return false;
        }

        $allowed['date_mod'] = tralla_now();
        $before = isset($allowed['status']) ? self::getMachine($id) : null;
        $updated = $DB->update('glpi_plugin_tralla_machines', $allowed, ['id' => $id]) !== false;
        // Só quando passa a Em andamento: salvar outro campo não mexe no ativo.
        if ($updated && ($allowed['status'] ?? '') === 'in_progress'
            && !in_array((string) ($before['status'] ?? ''), ['', 'in_progress'], true)) {
            PluginTrallaAsset::syncWorking($id);
        }
        return $updated;
    }

    /** A coluna é criada em "Atualizar" do plugin. */
    public static function hasTechnicalRating(): bool
    {
        global $DB;

        return $DB->fieldExists('glpi_plugin_tralla_machines', 'technical_rating');
    }

    /**
     * Grava a avaliação técnica na máquina e no ativo vinculado. O ativo só é alterado quando a
     * escolha muda: o salvamento automático de outro campo não sobrescreve o que foi editado no GLPI.
     */
    public static function setTechnicalRating(int $id, $value): bool
    {
        global $DB;

        $rating = tralla_normalize_technical_rating($value);
        $machine = $rating !== '' && self::hasTechnicalRating() ? self::getMachine($id) : null;
        if ($machine === null || (string) $machine['technical_rating'] === $rating) {
            return false;
        }
        $DB->update('glpi_plugin_tralla_machines', [
            'technical_rating' => $rating,
            'date_mod'         => tralla_now(),
        ], ['id' => $id]);
        PluginTrallaAsset::writeRating((string) ($machine['asset_itemtype'] ?? ''), (int) $machine['inventory_items_id'], $rating);

        return true;
    }

    public static function deleteMachine(int $id): bool
    {
        global $DB;

        $DB->delete('glpi_plugin_tralla_machines', ['id' => $id]);

        return true;
    }

    public static function refreshCardTotal(int $cards_id): int
    {
        global $DB;

        $total = countElementsInTable('glpi_plugin_tralla_machines', [
            'plugin_tralla_cards_id' => $cards_id,
        ]);

        $DB->update('glpi_plugin_tralla_cards', [
            'machines_total' => $total,
            'date_mod'       => tralla_now(),
        ], ['id' => $cards_id]);

        return $total;
    }
}
