<?php
if (!defined('GLPI_ROOT')) {
    die("Sorry. You can't access this file directly");
}

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/boarduser.class.php';
require_once __DIR__ . '/file.class.php';

/**
 * Quadro do Tralla.
 */
class PluginTrallaBoard extends CommonDBTM
{
    public static string $rightname = 'plugin_tralla';

    public static function getTypeName($nb = 0)
    {
        return _n('Quadro', 'Quadros', $nb, 'tralla');
    }

    public static function getMenuName()
    {
        return 'Tralla';
    }

    public static function getMenuContent()
    {
        $menu = parent::getMenuContent();
        $menu['icon'] = 'ti ti-layout-kanban';
        $menu['title'] = 'Tralla';
        $menu['page'] = tralla_web_dir() . '/front/board.php';

        return $menu;
    }

    public static function canView(): bool
    {
        return Session::haveRight(self::$rightname, READ);
    }

    public static function canCreate(): bool
    {
        return Session::haveRight(self::$rightname, CREATE);
    }

    public function canViewItem(): bool
    {
        return self::canViewBoard((int) $this->getID());
    }

    public function canCreateItem(): bool
    {
        return self::canCreate();
    }

    public function canUpdateItem(): bool
    {
        return Session::haveRight(self::$rightname, UPDATE) && self::canAdminBoard((int) $this->getID());
    }

    public function canDeleteItem(): bool
    {
        return Session::haveRight(self::$rightname, DELETE) && self::canGovernBoard((int) $this->getID());
    }

    public function canPurgeItem(): bool
    {
        return Session::haveRight(self::$rightname, PURGE) && self::canGovernBoard((int) $this->getID());
    }

    public static function getTypeChoices(): array
    {
        return [
            'normal'      => 'Normal (listas e cards livres)',
            'maintenance' => 'Manutenção (fluxo controlado)',
            'updates'     => 'Atualizações (tarefas e checklist)',
            'preventiva'  => 'Preventiva (respostas do formulário das escolas)',
        ];
    }

    public static function getDefaultLists(string $type): array
    {
        if ($type === 'maintenance') {
            return [
                ['name' => 'Manutenção Aprovação', 'category' => 'maintenance_approval', 'color' => tralla_category_color('maintenance_approval')],
                ['name' => 'Manutenção Pendente', 'category' => 'maintenance_pending', 'color' => tralla_category_color('maintenance_pending')],
                ['name' => 'Manutenção Em Andamento', 'category' => 'maintenance_in_progress', 'color' => tralla_category_color('maintenance_in_progress')],
                ['name' => 'Manutenção Retirada', 'category' => 'maintenance_withdrawal', 'color' => tralla_category_color('maintenance_withdrawal')],
                ['name' => 'Manutenção Concluído', 'category' => 'maintenance_done', 'color' => tralla_category_color('maintenance_done')],
                ['name' => 'Manutenção Pausados', 'category' => 'maintenance_paused', 'color' => tralla_category_color('maintenance_paused')],
            ];
        }

        if ($type === 'preventiva') {
            // A 1ª lista recebe as respostas com problemas; "Sem problemas relatados" recebe as demais.
            return [
                ['name' => 'Respostas recebidas', 'category' => '', 'color' => '#6e5dc6'],
                ['name' => 'Em análise', 'category' => '', 'color' => '#0079bf'],
                ['name' => 'Visita agendada', 'category' => '', 'color' => '#f2a000'],
                ['name' => 'Concluído', 'category' => '', 'color' => '#61bd4f'],
                ['name' => 'Sem problemas relatados', 'category' => '', 'color' => '#97a0af'],
            ];
        }

        if ($type === 'updates') {
            return array_map(static function (string $category): array {
                return [
                    'name' => tralla_category_label($category),
                    'category' => $category,
                    'color' => tralla_category_color($category),
                ];
            }, tralla_update_categories());
        }

        return [
            ['name' => 'A Fazer', 'category' => '', 'color' => '#97a0af'],
            ['name' => 'Em Progresso', 'category' => '', 'color' => '#0079bf'],
            ['name' => 'Concluído', 'category' => '', 'color' => '#61bd4f'],
        ];
    }

    public function prepareInputForAdd($input)
    {
        $input['name'] = tralla_normalize_label($input['name'] ?? '');
        if ($input['name'] === '') {
            Session::addMessageAfterRedirect('Informe o nome do quadro.', false, ERROR);
            return false;
        }

        $type = (string) ($input['type'] ?? 'normal');
        $input['type'] = array_key_exists($type, self::getTypeChoices()) ? $type : 'normal';
        $input['background'] = tralla_valid_background((string) ($input['background'] ?? 'ocean'));
        $input['color'] = tralla_background_color($input['background']);
        $input['comment'] = trim(strip_tags((string) ($input['comment'] ?? '')));
        if ($input['type'] === 'preventiva') {
            require_once GLPI_ROOT . '/plugins/tralla/inc/preventiva.class.php';
            PluginTrallaPreventiva::ensurePeriodColumn();
            $input['period'] = PluginTrallaPreventiva::normalizePeriod((string) ($input['period'] ?? ''));
            if ($input['period'] === '') {
                Session::addMessageAfterRedirect('Informe o mês das respostas do quadro Preventiva.', false, ERROR);
                return false;
            }
        } else {
            unset($input['period']);
        }
        $input['is_archived'] = !empty($input['is_archived']) ? 1 : 0;
        $input['is_recursive'] = !empty($input['is_recursive']) ? 1 : 0;
        $input['users_id'] = (int) Session::getLoginUserID();

        $entitiesId = (int) ($input['entities_id'] ?? ($_SESSION['glpiactive_entity'] ?? 0));
        if (!Session::haveAccessToEntity($entitiesId, (bool) $input['is_recursive'])) {
            $entitiesId = (int) ($_SESSION['glpiactive_entity'] ?? 0);
        }
        $input['entities_id'] = $entitiesId;

        $input['date_creation'] = tralla_now();
        $input['date_mod'] = $input['date_creation'];

        return $input;
    }

    public function prepareInputForUpdate($input)
    {
        if (array_key_exists('name', $input)) {
            $input['name'] = tralla_normalize_label($input['name']);
            if ($input['name'] === '') {
                unset($input['name']);
            }
        }

        if (array_key_exists('background', $input)) {
            $input['background'] = tralla_valid_background((string) $input['background']);
            $input['color'] = tralla_background_color($input['background']);
        } else {
            unset($input['color']);
        }
        if (array_key_exists('comment', $input)) {
            $input['comment'] = trim(strip_tags((string) $input['comment']));
        }
        if (array_key_exists('is_archived', $input)) {
            $input['is_archived'] = !empty($input['is_archived']) ? 1 : 0;
        }
        if (array_key_exists('period', $input)) {
            require_once GLPI_ROOT . '/plugins/tralla/inc/preventiva.class.php';
            PluginTrallaPreventiva::ensurePeriodColumn();
            $input['period'] = PluginTrallaPreventiva::normalizePeriod((string) $input['period']);
            if ($input['period'] === '' || (string) ($this->fields['type'] ?? '') !== 'preventiva') {
                unset($input['period']);
            }
        }
        foreach (['notify_email', 'notify_whatsapp'] as $field) {
            if (array_key_exists($field, $input)) {
                $input[$field] = !empty($input[$field]) ? 1 : 0;
            }
        }

        // Tipo e entidade definem o schema de listas e a visibilidade: não mudam.
        unset($input['type'], $input['entities_id'], $input['users_id']);

        $input['date_mod'] = tralla_now();

        return $input;
    }

    public function post_addItem()
    {
        $boardId = (int) $this->getID();
        $type = (string) ($this->fields['type'] ?? 'normal');
        $rank = 1000.0;

        // O criador precisa ser membro antes da validação de acesso das listas padrão.
        PluginTrallaBoardUser::addCreator($boardId, (int) Session::getLoginUserID());

        foreach (self::getDefaultLists($type) as $list) {
            $item = new PluginTrallaList();
            $item->add([
                'plugin_tralla_boards_id' => $boardId,
                'name'                    => $list['name'],
                'category'                => $list['category'],
                'color'                   => $list['color'],
                'rank'                    => $rank,
                'users_id'                => (int) Session::getLoginUserID(),
                'date_creation'           => tralla_now(),
                'date_mod'                => tralla_now(),
            ]);
            $rank += 1000.0;
        }

    }

    public function cleanDBonPurge()
    {
        global $DB;

        $boardId = (int) $this->getID();
        if ($boardId <= 0) {
            return;
        }

        $cardIds = [];
        foreach ($DB->request([
            'SELECT' => ['id'],
            'FROM'   => 'glpi_plugin_tralla_cards',
            'WHERE'  => ['plugin_tralla_boards_id' => $boardId],
        ]) as $row) {
            $cardIds[] = (int) $row['id'];
        }

        if ($cardIds !== []) {
            PluginTrallaFile::purgeForCards($cardIds);
            $DB->delete('glpi_plugin_tralla_machines', ['plugin_tralla_cards_id' => $cardIds]);
            $DB->delete('glpi_plugin_tralla_history', ['plugin_tralla_cards_id' => $cardIds]);
            $DB->delete('glpi_plugin_tralla_notifications', ['plugin_tralla_cards_id' => $cardIds]);
            $DB->delete('glpi_plugin_tralla_cards', ['id' => $cardIds]);
        }

        $DB->delete('glpi_plugin_tralla_boards_users', ['plugin_tralla_boards_id' => $boardId]);
        $DB->delete('glpi_plugin_tralla_lists', ['plugin_tralla_boards_id' => $boardId]);
    }

    public static function isMaintenance(int $boards_id): bool
    {
        $board = new self();
        if (!$board->getFromDB($boards_id)) {
            return false;
        }

        return ($board->fields['type'] ?? '') === 'maintenance';
    }

    public static function roleFor(int $boardId, int $userId = 0): string
    {
        $userId = $userId > 0 ? $userId : (int) Session::getLoginUserID();

        $board = new self();
        if ($boardId <= 0 || !$board->getFromDB($boardId)) {
            return '';
        }

        if (!Session::haveAccessToEntity(
            (int) $board->fields['entities_id'],
            (bool) $board->fields['is_recursive']
        )) {
            return '';
        }

        return PluginTrallaBoardUser::getRole($boardId, $userId);
    }

    public static function canViewBoard(int $boards_id): bool
    {
        if (!self::canView() || $boards_id <= 0) {
            return false;
        }

        $board = new self();
        if (!$board->getFromDB($boards_id)) {
            return false;
        }

        $role = self::roleFor($boards_id);
        $hasEntity = Session::haveAccessToEntity(
            (int) $board->fields['entities_id'],
            (bool) $board->fields['is_recursive']
        );

        return tralla_role_can_view(
            $role !== '',
            $hasEntity,
            Session::haveRight(self::$rightname, READ)
        );
    }

    public static function canOperateBoard(int $boardId, int $userId = 0): bool
    {
        if (!self::canViewBoard($boardId)) {
            return false;
        }

        // O Tablet só visualiza o quadro e edita cards; não opera o quadro.
        return !in_array(self::roleFor($boardId, $userId), ['', 'tablet'], true);
    }

    public static function canAdminBoard(int $boardId, int $userId = 0): bool
    {
        if (!self::canOperateBoard($boardId, $userId)) {
            return false;
        }

        return tralla_role_at_least(self::roleFor($boardId, $userId), 'admin');
    }

    public static function canGovernBoard(int $boardId, int $userId = 0): bool
    {
        if (!self::canOperateBoard($boardId, $userId)) {
            return false;
        }

        return self::roleFor($boardId, $userId) === 'superadmin';
    }

    /**
     * Quadros visíveis para a sessão, ordenados por modificação.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getVisibleBoards(bool $includeArchived = false): array
    {
        global $DB;

        $where = [];
        if (!$includeArchived) {
            $where['is_archived'] = 0;
        }

        $membershipIds = [];
        foreach ($DB->request([
            'SELECT' => ['plugin_tralla_boards_id'],
            'FROM'   => 'glpi_plugin_tralla_boards_users',
            'WHERE'  => ['users_id' => (int) Session::getLoginUserID()],
        ]) as $membership) {
            $membershipIds[] = (int) $membership['plugin_tralla_boards_id'];
        }

        if ($membershipIds === []) {
            return [];
        }

        $where['id'] = $membershipIds;

        $boards = [];
        foreach ($DB->request([
            'FROM'  => 'glpi_plugin_tralla_boards',
            'WHERE' => $where,
            'ORDER' => 'date_mod DESC, name ASC',
        ]) as $row) {
            if (Session::haveAccessToEntity((int) $row['entities_id'], (bool) $row['is_recursive'])) {
                $boards[] = $row;
            }
        }

        return $boards;
    }

    public static function findListByCategory(int $boards_id, string $category): ?array
    {
        global $DB;

        $row = $DB->request([
            'FROM'  => 'glpi_plugin_tralla_lists',
            'WHERE' => [
                'plugin_tralla_boards_id' => $boards_id,
                'category'                => $category,
                'is_archived'             => 0,
            ],
            'ORDER' => 'rank ASC, id ASC',
            'LIMIT' => 1,
        ])->current();

        return is_array($row) ? $row : null;
    }

    /** Mantém Pausados como a última lista dos quadros de manutenção existentes. */
    public static function ensurePausedList(int $boardId): ?array
    {
        global $DB;

        $existing = self::findListByCategory($boardId, 'maintenance_paused');
        $last = $DB->request([
            'SELECT' => ['id', 'rank'],
            'FROM' => 'glpi_plugin_tralla_lists',
            'WHERE' => ['plugin_tralla_boards_id' => $boardId, 'is_archived' => 0],
            'ORDER' => 'rank DESC, id DESC',
            'LIMIT' => 1,
        ])->current();
        if ($existing !== null) {
            if (is_array($last) && (int) $last['id'] !== (int) $existing['id']) {
                $rank = (float) $last['rank'] + 1000.0;
                $DB->update('glpi_plugin_tralla_lists', [
                    'rank' => $rank,
                    'date_mod' => tralla_now(),
                ], ['id' => (int) $existing['id']]);
                $existing['rank'] = $rank;
            }
            return $existing;
        }
        $board = new self();
        if (!$board->getFromDB($boardId) || (string) $board->fields['type'] !== 'maintenance') {
            return null;
        }
        $rank = is_array($last) ? (float) $last['rank'] + 1000.0 : 1000.0;
        $now = tralla_now();
        $DB->insert('glpi_plugin_tralla_lists', [
            'plugin_tralla_boards_id' => $boardId,
            'name' => 'Manutenção Pausados',
            'rank' => $rank,
            'category' => 'maintenance_paused',
            'color' => tralla_category_color('maintenance_paused'),
            'is_archived' => 0,
            'users_id' => (int) ($board->fields['users_id'] ?? 0),
            'date_creation' => $now,
            'date_mod' => $now,
        ]);
        $pausedList = self::findListByCategory($boardId, 'maintenance_paused');
        if ($pausedList !== null) {
            // Cards pausados antes da criação desta lista passam a aparecer nela.
            $DB->update('glpi_plugin_tralla_cards', [
                'plugin_tralla_lists_id' => (int) $pausedList['id'],
                'date_mod' => $now,
            ], [
                'plugin_tralla_boards_id' => $boardId,
                'stage' => 1,
                'is_paused' => 1,
                'is_archived' => 0,
                'is_deleted' => 0,
            ]);
        }
        return $pausedList;
    }

    /** E-mails dos técnicos exibidos no painel de contagem (na ordem). */
    public const DASHBOARD_EMAILS = [
        'marco.masson@apoiofde.sp.gov.br',
        'aryan.ferrari@apoiofde.sp.gov.br',
        'gabriel.nsiqueira@apoiofde.sp.gov.br',
    ];

    /** Valor do seletor de mês que soma todos os meses. */
    public const DASHBOARD_ALL = 'todos';

    /**
     * Meses pedidos no painel: 'AAAA-MM', vários separados por vírgula ou DASHBOARD_ALL.
     * Devolve sem repetição, do mais novo ao mais antigo; nada válido vira o mês atual.
     */
    public static function dashboardMonth(string $month): string
    {
        $current = substr(tralla_now(), 0, 7);
        if ($month === self::DASHBOARD_ALL) {
            return $month;
        }

        $months = array_unique(array_filter(explode(',', $month), static fn (string $one): bool =>
            preg_match('/^20\d{2}-(0[1-9]|1[0-2])$/D', $one) === 1 && $one <= $current));
        rsort($months);

        return $months === [] ? $current : implode(',', array_slice($months, 0, 60));
    }

    /** 'dezembro de 2026', 'junho e dezembro de 2026' ou 'todos os meses'. */
    public static function dashboardMonthLabel(string $month): string
    {
        if ($month === self::DASHBOARD_ALL) {
            return 'todos os meses';
        }
        $names = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
            'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

        // Do mais antigo ao mais novo; o ano só aparece quando muda.
        $months = array_reverse(explode(',', $month));
        $labels = [];
        foreach ($months as $i => $one) {
            $year = substr($one, 0, 4);
            $labels[] = $names[(int) substr($one, 5, 2) - 1]
                . (substr($months[$i + 1] ?? '', 0, 4) === $year ? '' : ' de ' . $year);
        }
        $last = (string) array_pop($labels);

        return $labels === [] ? $last : implode(', ', $labels) . ' e ' . $last;
    }

    /**
     * Pendente, em andamento e retirada são a situação de agora: contam no mês atual e na soma de todos,
     * nunca num mês que já fechou. $month null = contagem geral, sem mês.
     */
    private static function monthHasOpenCards(?string $month): bool
    {
        return $month === null || $month === self::DASHBOARD_ALL
            || in_array(substr(tralla_now(), 0, 7), explode(',', $month), true);
    }

    /** Quando o card (apelido c) entrou em Concluído. */
    private const DONE_DATE = 'COALESCE(c.`date_withdrawn`, c.`date_approved`, c.`date_finalized`, c.`date_mod`)';

    /** Quando a pausa (apelido a) foi aprovada; o date_mod muda se os códigos forem corrigidos depois. */
    private const PAUSE_DATE = "COALESCE((SELECT MIN(h.`date_creation`) FROM `glpi_plugin_tralla_history` AS h
        WHERE h.`plugin_tralla_cards_id` = a.`id` AND h.`action` = 'approval_approved'), a.`date_mod`)";

    /** " AND <data> dentro de um dos meses"; vazio quando a contagem é de todos. */
    private static function monthCondition(string $dateSql, ?string $month): string
    {
        if ($month === null || $month === self::DASHBOARD_ALL) {
            return '';
        }
        // dashboardMonth() só deixa passar AAAA-MM.
        return " AND DATE_FORMAT({$dateSql}, '%Y-%m') IN ('" . implode("', '", explode(',', self::dashboardMonth($month))) . "')";
    }

    /** Meses com algo concluído pelos técnicos, do mais novo ao mais antigo; o atual sempre entra. @return string[] */
    private static function getDashboardMonths(array $technicianIds, array $boardIds): array
    {
        global $DB;

        $months = [substr(tralla_now(), 0, 7) => true];
        if ($technicianIds !== [] && $boardIds !== []) {
            $technicians = implode(',', array_map('intval', $technicianIds));
            $boards = implode(',', array_map('intval', $boardIds));
            $rows = $DB->doQuery(
                "SELECT DISTINCT DATE_FORMAT(" . self::DONE_DATE . ", '%Y-%m') AS `month`
                 FROM `glpi_plugin_tralla_cards` AS c
                 WHERE c.`plugin_tralla_boards_id` IN ({$boards}) AND c.`stage` = 1 AND c.`is_deleted` = 0
                   AND c.`status` = 'done' AND c.`technician_id` IN ({$technicians})
                 UNION
                 SELECT DISTINCT DATE_FORMAT(" . self::PAUSE_DATE . ", '%Y-%m') AS `month`
                 FROM `glpi_plugin_tralla_cards` AS a
                 INNER JOIN `glpi_plugin_tralla_cards` AS p ON p.`id` = a.`parent_cards_id`
                 WHERE a.`plugin_tralla_boards_id` IN ({$boards}) AND a.`stage` = 2 AND a.`approval_kind` = 'pause'
                   AND a.`status` = 'approved' AND a.`technician_id` IN ({$technicians}) AND p.`is_deleted` = 0"
            );
            while ($row = $rows->fetch_assoc()) {
                if ((string) $row['month'] !== '') {
                    $months[(string) $row['month']] = true;
                }
            }
        }
        krsort($months);

        return array_map('strval', array_keys($months));
    }

    /**
     * Painel de técnicos (Pendente / Em andamento / Retirada / Concluído) nos quadros de manutenção visíveis.
     * O concluído conta no mês em que o card foi concluído; vazio = mês atual.
     */
    public static function getTechnicianDashboard(string $month = ''): array
    {
        $month = self::dashboardMonth($month);
        $maintenanceBoardIds = [];
        foreach (self::getVisibleBoards(true) as $visibleBoard) {
            if ((string) $visibleBoard['type'] === 'maintenance') {
                $maintenanceBoardIds[] = (int) $visibleBoard['id'];
            }
        }

        $people = self::getUserMaintenanceSummary(self::DASHBOARD_EMAILS, $maintenanceBoardIds, $month);
        $technicianIds = array_filter(array_column($people, 'users_id'));

        // Prioridades por técnico: mesma consulta do total global, filtrada por um técnico.
        foreach ($people as $i => $person) {
            $people[$i]['priorities'] = (int) $person['users_id'] > 0
                ? self::getDashboardPriorityTotals([(int) $person['users_id']], $maintenanceBoardIds, $month)
                : array_fill_keys(array_keys(tralla_priorities()), 0);
            $people[$i]['p5_calls'] = self::getP5Calls((int) $person['users_id'], $maintenanceBoardIds);
        }

        // Prazo e tempo médio só para quem aprova: a página dos quadros é vista por todos.
        foreach ($maintenanceBoardIds as $boardId) {
            if (PluginTrallaCard::userIsApprover(0, $boardId)) {
                foreach ($people as $i => $person) {
                    $people[$i]['performance'] = self::getUserPerformance((int) $person['users_id'], $maintenanceBoardIds, $month);
                }
                break;
            }
        }

        $hasOpen = self::monthHasOpenCards($month);
        $stalled = $hasOpen ? self::getStalledHighPriority($technicianIds, $maintenanceBoardIds) : [];
        foreach ($people as $i => $person) {
            $people[$i]['stalled'] = $stalled[(int) $person['users_id']] ?? ['count' => 0, 'days' => 0];
        }

        // A P5 aparece no período de inventário ou quando o mês visto tem algum card dela.
        $priorities = self::getDashboardPriorityTotals($technicianIds, $maintenanceBoardIds, $month);
        if (tralla_p5_period_at() === null && (int) ($priorities['P5'] ?? 0) === 0) {
            unset($priorities['P5']);
        }

        return [
            'people' => $people,
            'priorities' => $priorities,
            'month' => $month,
            'months' => self::getDashboardMonths($technicianIds, $maintenanceBoardIds),
            'has_open' => $hasOpen,
        ];
    }

    /** Dias sem movimentação para um card P1/P2 ser considerado parado. */
    public const STALLED_DAYS = 3;

    /**
     * Cards P1/P2 pendentes ou em andamento, sem alteração há STALLED_DAYS ou mais, por técnico.
     * @return array<int, array{count:int, days:int}> users_id => quantidade e maior tempo parado (dias)
     */
    public static function getStalledHighPriority(array $technicianIds, array $boardIds): array
    {
        global $DB;

        if ($technicianIds === [] || $boardIds === []) {
            return [];
        }
        $technicians = implode(',', array_map('intval', $technicianIds));
        $boards = implode(',', array_map('intval', $boardIds));
        $limit = (int) self::STALLED_DAYS;
        $rows = $DB->doQuery(
            "SELECT IF(c.`status` = 'pending', c.`users_id`, c.`technician_id`) AS `owner`,
                    COUNT(*) AS `total`, MAX(DATEDIFF(NOW(), c.`date_mod`)) AS `days`
             FROM `glpi_plugin_tralla_cards` AS c
             WHERE c.`plugin_tralla_boards_id` IN ({$boards})
               AND c.`stage` = 1 AND c.`is_deleted` = 0 AND c.`is_draft` = 0 AND c.`is_archived` = 0
               AND c.`priority` IN ('P1', 'P2')
               AND c.`date_mod` <= DATE_SUB(NOW(), INTERVAL {$limit} DAY)
               AND (
                   (c.`status` = 'pending' AND c.`technician_id` = 0 AND c.`users_id` IN ({$technicians}))
                   OR (c.`status` = 'in_progress' AND c.`is_paused` = 0 AND c.`technician_id` IN ({$technicians}))
               )
             GROUP BY `owner`"
        );
        $result = [];
        while ($row = $rows->fetch_assoc()) {
            $result[(int) $row['owner']] = ['count' => (int) $row['total'], 'days' => (int) $row['days']];
        }

        return $result;
    }

    /** Conta os cards do painel por prioridade, incluindo os que geraram créditos de pausa. */
    /** Prioridades (P1..P4) dos cards de um usuário nos quadros de manutenção (perfil do técnico). */
    public static function getUserPriorityTotals(int $usersId, array $boardIds, ?string $month = null): array
    {
        $totals = self::getDashboardPriorityTotals([$usersId], $boardIds, $month);
        if (tralla_p5_period_at() === null && (int) ($totals['P5'] ?? 0) === 0) {
            unset($totals['P5']);
        }

        return $totals;
    }

    /** Com $month a P5 segue o mês, como as outras; sem ele, só a do período de inventário aberto. */
    private static function getDashboardPriorityTotals(array $technicianIds, array $boardIds, ?string $month = null): array
    {
        global $DB;

        $keys = $month === null ? tralla_dashboard_priorities() : array_keys(tralla_priorities());
        $totals = array_fill_keys($keys, 0);
        if ($technicianIds === [] || $boardIds === []) {
            return $totals;
        }

        $inList = "'" . implode("', '", array_filter($keys, static fn (string $key): bool => $key !== 'P5')) . "'";
        $p5 = $month === null ? self::p5PeriodCondition() : '1 = 1';
        $rows = $DB->doQuery(
            "SELECT c.`priority`, COUNT(*) AS `total`
             FROM `glpi_plugin_tralla_cards` AS c
             WHERE (c.`priority` IN ({$inList})" . ($p5 !== '' ? " OR (c.`priority` = 'P5' AND {$p5})" : '') . ")
               AND " . self::dashboardCardCondition($technicianIds, $boardIds, $month) . "
             GROUP BY c.`priority`"
        );
        while ($row = $rows->fetch_assoc()) {
            $totals[strtoupper((string) $row['priority'])] = (int) $row['total'];
        }

        return $totals;
    }

    /**
     * Cards P5 (inventário) de um técnico, os mesmos contados no painel, para a mensagem do grupo.
     * @return list<array{crm:string, school:string}>
     */
    public static function getP5Calls(int $usersId, array $boardIds): array
    {
        global $DB;

        $p5 = self::p5PeriodCondition();
        if ($usersId <= 0 || $boardIds === [] || $p5 === '') {
            return [];
        }
        $rows = $DB->doQuery(
            "SELECT c.`id`, c.`name`, c.`edit_payload`
             FROM `glpi_plugin_tralla_cards` AS c
             WHERE c.`priority` = 'P5' AND {$p5}
               AND " . self::dashboardCardCondition([$usersId], $boardIds) . "
             ORDER BY c.`id`"
        );
        $calls = [];
        while ($row = $rows->fetch_assoc()) {
            // 'EE "Prof. Fulano"' vira 'Prof. Fulano'.
            $school = trim(preg_replace(['/^EE\s+/iu', '/\s+/u'], ['', ' '], trim((string) $row['name'])), " \t\"“”");
            $calls[] = ['crm' => PluginTrallaCard::currentCrm($row), 'school' => $school];
        }

        return $calls;
    }

    /**
     * Só os P5 liberados no período de inventário aberto: cada período tem a sua contagem.
     * Vazio fora de qualquer período (a P5 não aparece).
     */
    private static function p5PeriodCondition(): string
    {
        $period = tralla_p5_period_at();
        if ($period === null) {
            return '';
        }

        // As datas já vêm validadas (Y-m-d) de tralla_p5_periods().
        return "COALESCE(c.`date_sla_start`, c.`date_creation`) BETWEEN '{$period['from']}' AND '{$period['until']}'";
    }

    /** Cards que contam para os técnicos no painel (pendente, em andamento, retirada, concluído e pausas aprovadas). */
    private static function dashboardCardCondition(array $technicianIds, array $boardIds, ?string $month = null): string
    {
        $open = self::monthHasOpenCards($month) ? '1 = 1' : '1 = 0';
        $doneInMonth = self::monthCondition(self::DONE_DATE, $month);
        $pausedInMonth = self::monthCondition(self::PAUSE_DATE, $month);
        $technicians = implode(',', array_map('intval', $technicianIds));
        $boards = implode(',', array_map('intval', $boardIds));

        return "c.`plugin_tralla_boards_id` IN ({$boards})
               AND c.`stage` = 1 AND c.`is_deleted` = 0 AND c.`is_draft` = 0
               AND (
                   ({$open} AND c.`status` = 'pending' AND c.`is_archived` = 0
                    AND c.`technician_id` = 0 AND c.`users_id` IN ({$technicians}))
                   OR ({$open} AND c.`status` IN ('in_progress', 'withdrawal') AND c.`is_archived` = 0
                       AND c.`is_paused` = 0 AND c.`technician_id` IN ({$technicians}))
                   OR (c.`status` = 'done' AND c.`technician_id` IN ({$technicians}){$doneInMonth})
                   OR EXISTS (
                       SELECT 1 FROM `glpi_plugin_tralla_cards` AS a
                       WHERE a.`parent_cards_id` = c.`id`
                         AND a.`stage` = 2 AND a.`approval_kind` = 'pause' AND a.`status` = 'approved'
                         AND a.`technician_id` IN ({$technicians})
                         AND a.`plugin_tralla_boards_id` IN ({$boards}){$pausedInMonth}
                   )
               )";
    }

    /**
     * HTML do painel de técnicos. Sem $ajaxUrl o perfil usa a configuração do quadro aberto.
     */
    public static function renderUserDashboard(array $dashboard, string $ajaxUrl = '', string $csrf = ''): string
    {
        if ($dashboard['people'] === []) {
            return '';
        }
        $month = (string) $dashboard['month'];
        $monthLabel = self::dashboardMonthLabel($month);
        $hasOpen = !empty($dashboard['has_open']);
        $selected = $month === self::DASHBOARD_ALL ? [] : explode(',', $month);
        $dashboard['months'] = array_values(array_unique(array_merge($dashboard['months'], $selected)));
        rsort($dashboard['months']);
        // As setas andam de um mês para o outro; com vários marcados elas ficam desligadas.
        $position = count($selected) === 1 ? array_search($month, $dashboard['months'], true) : false;
        // Calendário: um quadro por ano, do primeiro ano com contagem até o atual, aberto no ano que está na tela.
        $currentMonth = substr(tralla_now(), 0, 7);
        $years = range((int) substr((string) min($dashboard['months']), 0, 4), (int) substr($currentMonth, 0, 4));
        $shownYear = (int) substr($selected[0] ?? $currentMonth, 0, 4);
        $capitalize = static fn (string $text): string => mb_strtoupper(mb_substr($text, 0, 1)) . mb_substr($text, 1);
        $older = $position === false ? '' : (string) ($dashboard['months'][$position + 1] ?? '');
        $newer = $position === false ? '' : (string) ($dashboard['months'][$position - 1] ?? '');
        $team = ['pending' => 0, 'in_progress' => 0, 'withdrawal' => 0, 'done' => 0];
        foreach ($dashboard['people'] as $person) {
            foreach ($team as $stage => $sum) {
                $team[$stage] = $sum + (int) $person[$stage];
            }
        }
        $teamPerformance = ['on_time' => 0, 'measured' => 0, 'seconds' => 0, 'timed' => 0];
        foreach ($dashboard['people'] as $person) {
            foreach ($teamPerformance as $key => $sum) {
                $teamPerformance[$key] = $sum + (int) ($person['performance'][$key] ?? 0);
            }
        }
        $percent = static fn (array $performance): int => (int) round(100 * $performance['on_time'] / max(1, $performance['measured']));
        ob_start();
        ?>
    <div class="tralla-dash-period">
        <div class="tralla-dash-period-pick">
            <button type="button" class="tralla-icon-btn" data-dash-go="<?= tralla_h($older) ?>" title="Mês anterior" aria-label="Mês anterior" <?= $older === '' ? 'disabled' : '' ?>><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
            <details class="tralla-dash-months" data-dash-months>
                <summary title="<?= tralla_h($capitalize($monthLabel)) ?>"><span><?= tralla_h($capitalize($monthLabel)) ?></span><i class="ti ti-chevron-down" aria-hidden="true"></i></summary>
                <div class="tralla-dash-months-menu">
                    <?php foreach ($years as $year): ?>
                    <div data-dash-year="<?= $year ?>" <?= $year === $shownYear ? '' : 'hidden' ?>>
                        <div class="tralla-dash-months-year">
                            <button type="button" class="tralla-icon-btn" data-dash-year-go="<?= $year - 1 ?>" aria-label="Ano anterior" <?= in_array($year - 1, $years, true) ? '' : 'disabled' ?>><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
                            <strong><?= $year ?></strong>
                            <button type="button" class="tralla-icon-btn" data-dash-year-go="<?= $year + 1 ?>" aria-label="Próximo ano" <?= in_array($year + 1, $years, true) ? '' : 'disabled' ?>><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
                        </div>
                        <div class="tralla-dash-months-grid">
                            <?php foreach (['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'] as $i => $short): ?>
                                <?php $option = sprintf('%04d-%02d', $year, $i + 1); ?>
                                <label title="<?= tralla_h($capitalize(self::dashboardMonthLabel($option))) ?>"><input type="checkbox" value="<?= $option ?>" aria-label="<?= tralla_h($capitalize(self::dashboardMonthLabel($option))) ?>" <?= in_array($option, $selected, true) ? 'checked' : '' ?> <?= $option > $currentMonth ? 'disabled' : '' ?>><span<?= in_array($option, $dashboard['months'], true) ? '' : ' class="is-empty"' ?>><?= $short ?></span></label>
                            <?php endforeach; ?>
                        </div>
                    </div>
                    <?php endforeach; ?>
                    <div class="tralla-dash-months-actions">
                        <button type="button" class="tralla-btn tralla-btn-ghost" data-dash-clear <?= $selected === [] ? 'disabled' : '' ?>>Limpar</button>
                        <button type="button" class="tralla-btn tralla-btn-ghost" data-dash-go="<?= tralla_h(self::DASHBOARD_ALL) ?>">Todos os meses</button>
                        <button type="button" class="tralla-btn tralla-btn-primary" data-dash-apply <?= $selected === [] ? 'disabled' : '' ?>>Ver</button>
                    </div>
                </div>
            </details>
            <button type="button" class="tralla-icon-btn" data-dash-go="<?= tralla_h($newer) ?>" title="Próximo mês" aria-label="Próximo mês" <?= $newer === '' ? 'disabled' : '' ?>><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
        </div>
        <div class="tralla-dash-team" aria-label="Soma de todos os técnicos em <?= tralla_h($monthLabel) ?>">
            <strong>Todos os técnicos</strong>
            <?php if ($hasOpen): ?>
                <span class="is-pending">Pendente <b><?= $team['pending'] ?></b></span>
                <span class="is-progress">Em andamento <b><?= $team['in_progress'] ?></b></span>
                <span class="is-withdrawal">Retirada <b><?= $team['withdrawal'] ?></b></span>
            <?php endif; ?>
            <span class="is-done">Concluído <b><?= $team['done'] ?></b></span>
            <?php if ($hasOpen): ?><span class="is-total">Total <b><?= array_sum($team) ?></b></span><?php endif; ?>
            <?php if ($teamPerformance['measured'] > 0): ?><span title="<?= $teamPerformance['on_time'] ?> de <?= $teamPerformance['measured'] ?> concluídos dentro do prazo">No prazo <b><?= $percent($teamPerformance) ?>%</b></span><?php endif; ?>
        </div>
    </div>
        <?php
        // Mensagem do grupo com os chamados P5 (inventário) de cada técnico; só o painel dos técnicos traz a lista.
        $p5Report = [];
        foreach ($dashboard['people'] as $person) {
            if ((int) $person['users_id'] > 0 && isset($person['p5_calls'])) {
                $nameParts = preg_split('/\s+/u', trim((string) $person['name'])) ?: [''];
                $surname = (string) end($nameParts);
                // Apelidos usados no grupo.
                $surname = ['Siqueira' => 'Masterbeef'][$surname] ?? $surname;
                $p5Report[] = ['name' => $surname, 'calls' => $person['p5_calls']];
            }
        }
        ?>
    <section class="tralla-user-dash" aria-label="Manutenções por usuário" data-dash-current="<?= tralla_h($month) ?>" data-dash-label="<?= tralla_h($monthLabel) ?>"<?php if ($p5Report !== []): ?>
             data-p5-report="<?= tralla_h((string) json_encode($p5Report, JSON_UNESCAPED_UNICODE)) ?>"<?php endif; ?><?php if ($ajaxUrl !== ''): ?>
             data-user-profile-ajax="<?= tralla_h($ajaxUrl) ?>"
             data-user-profile-csrf="<?= tralla_h($csrf) ?>"<?php endif; ?>>
        <?php foreach ($dashboard['people'] as $person): ?>
            <article class="tralla-user-dash-card">
                <header>
                    <?php $personPicture = (int) $person['users_id'] > 0 ? tralla_user_picture_url((int) $person['users_id']) : ''; ?>
                    <button type="button" class="tralla-user-dash-person" data-user-profile="<?= (int) $person['users_id'] ?>"
                            aria-label="Ver informações de <?= tralla_h($person['name']) ?>" <?= (int) $person['users_id'] === 0 ? 'disabled' : '' ?>>
                        <?php if ($personPicture !== ''): ?>
                            <img class="tralla-user-dash-avatar" src="<?= tralla_h($personPicture) ?>" alt="" loading="lazy">
                        <?php else: ?>
                            <i class="ti ti-user-circle" aria-hidden="true"></i>
                        <?php endif; ?>
                        <span><strong><?= tralla_h($person['name']) ?></strong><small><?= tralla_h($person['email']) ?></small></span>
                    </button>
                    <?php if ((int) $person['users_id'] > 0): ?>
                        <span class="tralla-user-dash-total" title="Pendente + Em andamento + Retirada + Concluído">
                            Total <b><?= (int) $person['pending'] + (int) $person['in_progress'] + (int) $person['withdrawal'] + (int) $person['done'] ?></b>
                        </span>
                    <?php endif; ?>
                </header>
                <?php if ((int) $person['users_id'] === 0): ?>
                    <p class="tralla-user-dash-missing">Usuário não encontrado no GLPI.</p>
                <?php else: ?>
                    <dl<?= $hasOpen ? '' : ' class="is-closed-month"' ?>>
                        <?php if ($hasOpen): ?>
                        <div class="is-pending"><dt><button type="button" data-user-profile="<?= (int) $person['users_id'] ?>" data-user-stage="pending">Pendente <b><?= (int) $person['pending'] ?></b></button></dt></div>
                        <div class="is-progress"><dt><button type="button" data-user-profile="<?= (int) $person['users_id'] ?>" data-user-stage="in_progress">Em andamento <b><?= (int) $person['in_progress'] ?></b></button></dt></div>
                        <div class="is-withdrawal"><dt><button type="button" data-user-profile="<?= (int) $person['users_id'] ?>" data-user-stage="withdrawal">Retirada <b><?= (int) $person['withdrawal'] ?></b></button></dt></div>
                        <?php endif; ?>
                        <div class="is-done"><dt><button type="button" data-user-profile="<?= (int) $person['users_id'] ?>" data-user-stage="done">Concluído <b><?= (int) $person['done'] ?></b></button></dt></div>
                    </dl>
                    <?php if ((int) ($person['stalled']['count'] ?? 0) > 0): ?>
                        <p class="tralla-user-dash-stalled" title="P1/P2 pendentes ou em andamento sem alteração há <?= (int) self::STALLED_DAYS ?> dias ou mais">
                            <i class="ti ti-alert-triangle" aria-hidden="true"></i>
                            <?= (int) $person['stalled']['count'] ?> P1/P2 parado<?= (int) $person['stalled']['count'] > 1 ? 's' : '' ?>
                            · há até <?= (int) $person['stalled']['days'] ?> dias
                        </p>
                    <?php endif; ?>
                    <?php if (isset($person['performance'])): ?>
                        <?php $performance = $person['performance']; ?>
                        <div class="tralla-user-dash-perf">
                            <span title="Concluídos em que o serviço terminou até o prazo da solução. A espera pela aprovação e pela retirada não conta; pausas e cards sem prioridade ficam de fora.">
                                No prazo <b><?= $performance['measured'] > 0 ? $percent($performance) . '%' : '—' ?></b>
                                <?php if ($performance['measured'] > 0): ?><small><?= $performance['on_time'] ?> de <?= $performance['measured'] ?></small><?php endif; ?>
                            </span>
                            <span title="Média entre pegar o card e terminar o serviço, sem sábados e domingos.">
                                Tempo médio <b><?= $performance['timed'] > 0 ? tralla_h(self::weekdayDurationLabel((int) round($performance['seconds'] / $performance['timed']))) : '—' ?></b>
                            </span>
                        </div>
                    <?php endif; ?>
                    <div class="tralla-user-dash-prio" aria-label="Chamados por prioridade">
                        <?php foreach (array_keys($dashboard['priorities']) as $priority): ?>
                            <?php if ($priority === 'P5' && $p5Report !== []): ?>
                            <span title="Copiar a mensagem dos chamados de inventário (P5)" role="button" tabindex="0" data-p5-copy style="cursor:pointer">
                            <?php else: ?>
                            <span title="<?= tralla_h($priority) ?>">
                            <?php endif; ?>
                                <span class="tralla-card-badge tralla-priority-badge is-<?= tralla_h(strtolower($priority)) ?>"><?= tralla_h($priority) ?></span>
                                <b><?= (int) ($person['priorities'][$priority] ?? 0) ?></b>
                            </span>
                        <?php endforeach; ?>
                    </div>
                <?php endif; ?>
            </article>
        <?php endforeach; ?>
        <section id="tralla-priority-box" class="tralla-user-dash-card tralla-user-dash-priorities" aria-labelledby="tralla-priority-totals" hidden>
            <h3 id="tralla-priority-totals">Total de chamados por prioridade</h3>
            <dl>
                <?php foreach ($dashboard['priorities'] as $priority => $total): ?>
                    <div>
                        <dt><span class="tralla-card-badge tralla-priority-badge is-<?= tralla_h(strtolower($priority)) ?>"><?= tralla_h($priority) ?></span></dt>
                        <dd><?= (int) $total ?></dd>
                    </div>
                <?php endforeach; ?>
            </dl>
        </section>
    </section>
        <?php
        return (string) ob_get_clean();
    }

    public static function getStats(int $boards_id): array
    {
        global $DB;

        $stats = [
            'cards'       => 0,
            'pending'     => 0,
            'in_progress' => 0,
            'approval'    => 0,
            'withdrawal'  => 0,
            'done'        => 0,
            'lists'       => countElementsInTable('glpi_plugin_tralla_lists', [
                'plugin_tralla_boards_id' => $boards_id,
                'is_archived'             => 0,
            ]),
        ];

        foreach ($DB->request([
            'SELECT' => ['status', 'COUNT' => 'id AS total'],
            'FROM'   => 'glpi_plugin_tralla_cards',
            'WHERE'  => [
                'plugin_tralla_boards_id' => $boards_id,
                'is_archived'             => 0,
                'is_deleted'              => 0,
                'is_draft'                => 0,
            ],
            'GROUPBY' => ['status'],
        ]) as $row) {
            $status = (string) $row['status'];
            if ($status === 'deletion_pending') {
                continue;
            }
            $total = (int) $row['total'];
            $stats['cards'] += $total;
            if (array_key_exists($status, $stats)) {
                $stats[$status] += $total;
            }
        }

        return $stats;
    }

    /**
     * Resumo de cards de manutenção por usuário (painel do topo da lista de quadros).
     *
     * Pendente  = cards ainda não assumidos, contados para quem os criou;
     * demais    = cards contados para o técnico que assumiu a manutenção.
     *
     * @param string[] $emails   E-mails dos usuários a exibir (na ordem desejada).
     * @param int[]    $boardIds Quadros de manutenção visíveis ao usuário logado.
     * @return array<int, array{email:string, users_id:int, name:string, pending:int, in_progress:int, withdrawal:int, done:int}>
     */
    public static function getUserMaintenanceSummary(array $emails, array $boardIds, ?string $month = null): array
    {
        global $DB;

        $summary = [];
        foreach ($emails as $email) {
            $email = strtolower(trim((string) $email));
            if ($email === '' || isset($summary[$email])) {
                continue;
            }

            $usersId = 0;
            foreach ($DB->request([
                'SELECT' => ['users_id'],
                'FROM'   => 'glpi_useremails',
                'WHERE'  => ['email' => $email],
                'LIMIT'  => 1,
            ]) as $row) {
                $usersId = (int) $row['users_id'];
            }
            if ($usersId === 0) {
                foreach ($DB->request([
                    'SELECT' => ['id'],
                    'FROM'   => 'glpi_users',
                    'WHERE'  => ['name' => $email],
                    'LIMIT'  => 1,
                ]) as $row) {
                    $usersId = (int) $row['id'];
                }
            }

            $item = [
                'email'       => $email,
                'users_id'    => $usersId,
                'name'        => $usersId > 0 ? tralla_user_name($usersId) : $email,
                'pending'     => 0,
                'in_progress' => 0,
                'withdrawal'  => 0,
                'done'        => 0,
            ];

            $item = array_merge($item, self::getUserMaintenanceStats($usersId, $boardIds, $month));

            $summary[$email] = $item;
        }

        return array_values($summary);
    }

    /**
     * Sem $month conta tudo; com um mês, o concluído é só o daquele mês.
     * @param int[] $boardIds
     */
    public static function getUserMaintenanceStats(int $usersId, array $boardIds, ?string $month = null): array
    {
        global $DB;

        $stats = ['pending' => 0, 'in_progress' => 0, 'withdrawal' => 0, 'done' => 0];
        if ($usersId <= 0 || $boardIds === []) {
            return $stats;
        }

        $base = [
            'plugin_tralla_boards_id' => array_values(array_map('intval', $boardIds)),
            'stage'                   => 1,
            'is_deleted'              => 0,
        ];
        if (self::monthHasOpenCards($month)) {
            $stats['pending'] = countElementsInTable('glpi_plugin_tralla_cards', $base + [
                'status' => 'pending', 'is_archived' => 0, 'is_draft' => 0, 'technician_id' => 0, 'users_id' => $usersId,
            ]);
            // Card pausado não está mais "em andamento" para o técnico: a pausa já conta como concluído.
            foreach (['in_progress', 'withdrawal'] as $status) {
                $stats[$status] = countElementsInTable('glpi_plugin_tralla_cards', $base + [
                    'status' => $status, 'is_archived' => 0, 'is_paused' => 0, 'technician_id' => $usersId,
                ]);
            }
        }
        $boards = implode(',', array_map('intval', $boardIds));
        $row = $DB->doQuery(
            "SELECT COUNT(*) AS `total` FROM `glpi_plugin_tralla_cards` AS c
             WHERE c.`plugin_tralla_boards_id` IN ({$boards}) AND c.`stage` = 1 AND c.`is_deleted` = 0
               AND c.`status` = 'done' AND c.`technician_id` = " . (int) $usersId
            . self::monthCondition(self::DONE_DATE, $month)
        )->fetch_assoc();
        $stats['done'] = (int) ($row['total'] ?? 0) + self::countPauseCredits($usersId, $boardIds, $month);

        return $stats;
    }

    /**
     * Os mesmos cards contados em getUserMaintenanceStats(), por etapa. Em Concluído, cada pausa
     * aprovada é uma linha própria (is_pause), igual à contagem.
     *
     * @param int[] $boardIds
     * @return array<int, array<string, mixed>> linhas do card, com event_date (quando entrou na conta)
     */
    private static function getUserStageCards(int $usersId, array $boardIds, string $stage, ?string $month = null): array
    {
        global $DB;

        $boards = implode(',', array_map('intval', $boardIds));
        if ($usersId <= 0 || $boards === '' || ($stage !== 'done' && !self::monthHasOpenCards($month))) {
            return [];
        }
        $base = "c.`plugin_tralla_boards_id` IN ({$boards}) AND c.`stage` = 1 AND c.`is_deleted` = 0";
        $queries = [
            'pending' => "SELECT c.*, 0 AS `is_pause`, COALESCE(c.`date_sla_start`, c.`date_creation`) AS `event_date`
                FROM `glpi_plugin_tralla_cards` AS c WHERE {$base} AND c.`status` = 'pending' AND c.`is_archived` = 0
                AND c.`is_draft` = 0 AND c.`technician_id` = 0 AND c.`users_id` = {$usersId}",
            'in_progress' => "SELECT c.*, 0 AS `is_pause`, c.`date_taken` AS `event_date`
                FROM `glpi_plugin_tralla_cards` AS c WHERE {$base} AND c.`status` = 'in_progress' AND c.`is_archived` = 0
                AND c.`is_paused` = 0 AND c.`technician_id` = {$usersId}",
            'withdrawal' => "SELECT c.*, 0 AS `is_pause`, COALESCE(c.`date_approved`, c.`date_finalized`) AS `event_date`
                FROM `glpi_plugin_tralla_cards` AS c WHERE {$base} AND c.`status` = 'withdrawal' AND c.`is_archived` = 0
                AND c.`is_paused` = 0 AND c.`technician_id` = {$usersId}",
            'done' => "SELECT c.*, 0 AS `is_pause`, " . self::DONE_DATE . " AS `event_date`
                FROM `glpi_plugin_tralla_cards` AS c WHERE {$base} AND c.`status` = 'done'
                AND c.`technician_id` = {$usersId}" . self::monthCondition(self::DONE_DATE, $month) . "
                UNION ALL
                SELECT p.*, 1 AS `is_pause`, " . self::PAUSE_DATE . " AS `event_date`
                FROM `glpi_plugin_tralla_cards` AS a
                INNER JOIN `glpi_plugin_tralla_cards` AS p ON p.`id` = a.`parent_cards_id`
                WHERE a.`stage` = 2 AND a.`approval_kind` = 'pause' AND a.`status` = 'approved'
                AND a.`technician_id` = {$usersId} AND a.`plugin_tralla_boards_id` IN ({$boards})
                AND p.`is_deleted` = 0" . self::monthCondition(self::PAUSE_DATE, $month),
        ];
        if (!isset($queries[$stage])) {
            return [];
        }
        $cards = [];
        $rows = $DB->doQuery($queries[$stage] . ' ORDER BY `event_date` DESC, `id` DESC');
        while ($row = $rows->fetch_assoc()) {
            $cards[] = $row;
        }

        return $cards;
    }

    /**
     * Prazo e tempo de um card concluído. Vale o momento em que o técnico terminou o serviço
     * (date_finalized): a espera pela aprovação e pela retirada não entra, nem pausas, fins de semana
     * no tempo gasto e cards sem prioridade.
     *
     * @return array{deadline:string, finished:string, on_time:?bool, seconds:?int}
     */
    private static function doneCardTiming(array $card): array
    {
        $timing = ['deadline' => '', 'finished' => '', 'on_time' => null, 'seconds' => null];
        if (!empty($card['is_pause'])) {
            return $timing;
        }
        $timing['finished'] = (string) ($card['date_finalized'] ?: $card['date_approved'] ?: '');
        $sla = tralla_card_sla($card);
        $timing['deadline'] = (string) ($sla['steps'][2]['deadline'] ?? '');
        if ($timing['finished'] === '') {
            return $timing;
        }
        if ($timing['deadline'] !== '') {
            $timing['on_time'] = strtotime($timing['finished']) <= strtotime($timing['deadline']);
        }
        $taken = (string) ($card['date_taken'] ?? '');
        if ($taken !== '' && $taken <= $timing['finished']) {
            $timing['seconds'] = self::weekdaySeconds($taken, $timing['finished']);
        }

        return $timing;
    }

    /** Segundos entre duas datas sem contar sábados e domingos. */
    private static function weekdaySeconds(string $from, string $until): int
    {
        $cursor = new DateTimeImmutable($from);
        $end = new DateTimeImmutable($until);
        $seconds = 0;
        while ($cursor < $end) {
            $next = min($cursor->modify('tomorrow'), $end);
            if ((int) $cursor->format('N') <= 5) {
                $seconds += $next->getTimestamp() - $cursor->getTimestamp();
            }
            $cursor = $next;
        }

        return $seconds;
    }

    /** '40 min', '5 h' ou '1,5 dia útil' (dia de 24 horas, de segunda a sexta). */
    private static function weekdayDurationLabel(int $seconds): string
    {
        if ($seconds < 3600) {
            return max(1, (int) round($seconds / 60)) . ' min';
        }
        if ($seconds < 86400) {
            return (int) round($seconds / 3600) . ' h';
        }
        $days = round($seconds / 86400, 1);

        return str_replace('.', ',', (string) $days) . ($days < 2 ? ' dia útil' : ' dias úteis');
    }

    /** 'faltam 5 h', 'falta 1 dia' ou 'há 2 dias' (tempo corrido até o prazo). */
    private static function timeLeftLabel(int $seconds): string
    {
        $size = abs($seconds);
        if ($size < 3600) {
            $amount = max(1, intdiv($size, 60));
            $label = $amount . ' min';
        } elseif ($size < 86400) {
            $amount = intdiv($size, 3600);
            $label = $amount . ' h';
        } else {
            $amount = intdiv($size, 86400);
            $label = $amount . ($amount === 1 ? ' dia' : ' dias');
        }

        return $seconds < 0 ? 'há ' . $label : ($amount === 1 ? 'falta ' : 'faltam ') . $label;
    }

    /** '23/12 07:51'; com o ano só quando não é o atual. */
    private static function shortDate(string $date): string
    {
        $time = strtotime($date);

        return date(date('Y', $time) === date('Y') ? 'd/m H:i' : 'd/m/Y H:i', $time);
    }

    /** @return array{on_time:int, measured:int, seconds:int, timed:int} resultado dos concluídos no período */
    private static function getUserPerformance(int $usersId, array $boardIds, ?string $month): array
    {
        $result = ['on_time' => 0, 'measured' => 0, 'seconds' => 0, 'timed' => 0];
        foreach (self::getUserStageCards($usersId, $boardIds, 'done', $month) as $card) {
            $timing = self::doneCardTiming($card);
            if ($timing['on_time'] !== null) {
                $result['measured']++;
                $result['on_time'] += $timing['on_time'] ? 1 : 0;
            }
            if ($timing['seconds'] !== null) {
                $result['timed']++;
                $result['seconds'] += $timing['seconds'];
            }
        }

        return $result;
    }

    /**
     * Listas do perfil do técnico, prontas para a tela: etapa => cards.
     * @param int[] $boardIds
     * @return array<string, list<array<string, mixed>>>
     */
    public static function getUserCardLists(int $usersId, array $boardIds, ?string $month = null): array
    {
        $lists = [];
        foreach (['pending', 'in_progress', 'withdrawal', 'done'] as $stage) {
            $lists[$stage] = array_map(
                static fn (array $card): array => self::cardListItem($card, $stage),
                self::getUserStageCards($usersId, $boardIds, $stage, $month)
            );
        }

        return $lists;
    }

    /** Um card pronto para as listas do perfil do técnico e do resumo da escola. */
    private static function cardListItem(array $card, string $stage): array
    {
        $item = [
            'id'       => (int) $card['id'],
            'board'    => (int) $card['plugin_tralla_boards_id'],
            'code'     => tralla_display_code($card, 'maintenance'),
            'name'     => (string) $card['name'],
            'priority' => (string) ($card['priority'] ?? ''),
            'about'    => (string) $card['workflow_type'] === 'call'
                ? implode(' · ', array_filter(['Chamado', trim((string) $card['call_category']), trim((string) $card['call_subcategory'])]))
                : 'Manutenção',
            'tag'      => '',
            'late'     => false,
            'time'     => '',
            'dates'    => [],
        ];
        $since = ['open' => 'Aberto', 'paused' => 'Pausado desde', 'pending' => 'Aberto', 'in_progress' => 'Pego', 'withdrawal' => 'Aguardando desde', 'done' => 'Concluído'][$stage];
        $dates = [$since => (string) ($card['event_date'] ?? '')];
        if (!empty($card['is_pause'])) {
            $item['tag'] = 'Pausa';
            $dates = ['Pausa aprovada' => $dates[$since]];
        } elseif ($stage === 'paused') {
            $item['tag'] = 'Pausado';
        } elseif ($stage === 'done' || $stage === 'withdrawal') {
            $timing = self::doneCardTiming($card);
            if ($timing['on_time'] !== null) {
                $item['tag'] = $timing['on_time'] ? 'No prazo' : 'Fora do prazo';
                $item['late'] = !$timing['on_time'];
            }
            if ($timing['seconds'] !== null) {
                $item['time'] = 'levou ' . self::weekdayDurationLabel($timing['seconds']);
            }
            if ($stage === 'done' && substr($timing['finished'], 0, 16) === substr($dates[$since], 0, 16)) {
                $dates = []; // terminado e concluído no mesmo minuto: uma data só
            }
            $dates = ['Terminado' => $timing['finished'], 'Prazo' => $timing['deadline']] + $dates;
        } else {
            $deadline = (string) (tralla_card_sla($card)['steps'][2]['deadline'] ?? '');
            if ($deadline !== '') {
                $left = strtotime($deadline) - strtotime(tralla_now());
                $item['late'] = $left < 0;
                $item['tag'] = $item['late'] ? 'Atrasado' : 'No prazo';
                $item['time'] = self::timeLeftLabel($left);
                $dates['Prazo'] = $deadline;
            }
        }
        foreach ($dates as $label => $date) {
            if ($date !== '') {
                $item['dates'][] = [$label, self::shortDate($date)];
            }
        }

        return $item;
    }

    /** Cards que contam para as escolas: sem rascunhos nem excluídos; arquivado só se foi concluído. */
    private const SCHOOL_CARDS = "c.`stage` = 1 AND c.`is_deleted` = 0 AND c.`is_draft` = 0
        AND c.`status` IN ('pending', 'in_progress', 'withdrawal', 'done') AND (c.`is_archived` = 0 OR c.`status` = 'done')";

    /** Grupo do card no resumo da escola. */
    private static function schoolStage(array $card): string
    {
        if (!empty($card['is_paused']) && (string) $card['status'] !== 'done') {
            return 'paused';
        }

        return in_array((string) $card['status'], ['withdrawal', 'done'], true) ? (string) $card['status'] : 'open';
    }

    /**
     * Escolas com cards nos quadros informados e quantos há em cada situação.
     * @param int[] $boardIds
     * @return list<array{id:int, name:string, open:int, paused:int, withdrawal:int, done:int}>
     */
    public static function getSchools(array $boardIds): array
    {
        global $DB;

        $boards = implode(',', array_map('intval', $boardIds));
        if ($boards === '') {
            return [];
        }
        $schools = [];
        $rows = $DB->doQuery("SELECT c.`entities_id`, e.`name`, c.`status`, c.`is_paused`, COUNT(*) AS `total`
            FROM `glpi_plugin_tralla_cards` AS c
            INNER JOIN `glpi_entities` AS e ON e.`id` = c.`entities_id`
            WHERE c.`plugin_tralla_boards_id` IN ({$boards}) AND " . self::SCHOOL_CARDS . '
            GROUP BY c.`entities_id`, e.`name`, c.`status`, c.`is_paused` ORDER BY e.`name`');
        while ($row = $rows->fetch_assoc()) {
            $id = (int) $row['entities_id'];
            $schools[$id] ??= ['id' => $id, 'name' => (string) $row['name'], 'open' => 0, 'paused' => 0, 'withdrawal' => 0, 'done' => 0];
            $schools[$id][self::schoolStage($row)] += (int) $row['total'];
        }

        return array_values($schools);
    }

    /**
     * Tudo de uma escola: cards por situação, problemas mais comuns e modelos que já passaram pela manutenção.
     * @param int[] $boardIds
     */
    public static function getSchoolSummary(int $entitiesId, array $boardIds): array
    {
        global $DB;

        $entity = $DB->request(['SELECT' => ['name'], 'FROM' => 'glpi_entities', 'WHERE' => ['id' => $entitiesId], 'LIMIT' => 1])->current();
        $boards = implode(',', array_map('intval', $boardIds));
        if (!is_array($entity) || $boards === '') {
            throw new RuntimeException('Escola não encontrada.');
        }
        $cards = [];
        $rows = $DB->doQuery("SELECT c.* FROM `glpi_plugin_tralla_cards` AS c
            WHERE c.`entities_id` = " . $entitiesId . " AND c.`plugin_tralla_boards_id` IN ({$boards}) AND " . self::SCHOOL_CARDS);
        while ($row = $rows->fetch_assoc()) {
            $cards[] = $row;
        }
        tralla_code_preload($cards);

        $lists = ['open' => [], 'paused' => [], 'withdrawal' => [], 'done' => []];
        $problems = [];
        foreach ($cards as $card) {
            $stage = self::schoolStage($card);
            $card['event_date'] = match ($stage) {
                'open'       => $card['date_sla_start'] ?: $card['date_creation'],
                'paused'     => $card['paused_at'],
                'withdrawal' => $card['date_approved'] ?: $card['date_finalized'],
                default      => $card['date_withdrawn'] ?: $card['date_approved'] ?: $card['date_finalized'] ?: $card['date_mod'],
            };
            $lists[$stage][] = $card;
            if ((string) $card['workflow_type'] === 'call') {
                $problem = implode(' · ', array_filter([trim((string) $card['call_category']), trim((string) $card['call_subcategory'])]));
                $problems[$problem !== '' ? $problem : 'Sem categoria'] = ($problems[$problem !== '' ? $problem : 'Sem categoria'] ?? 0) + 1;
            }
        }
        foreach ($lists as $stage => $stageCards) {
            // Em aberto e parados: o mais antigo primeiro; concluídos: o mais recente.
            usort($stageCards, static fn (array $a, array $b): int => $stage === 'done'
                ? strcmp((string) $b['event_date'], (string) $a['event_date'])
                : strcmp((string) $a['event_date'], (string) $b['event_date']));
            $lists[$stage] = array_map(static function (array $card) use ($stage): array {
                $item = self::cardListItem($card, $stage);
                $technician = tralla_user_name((int) $card['technician_id']);
                $item['about'] .= $technician !== '' ? ' · ' . $technician : '';

                return $item;
            }, $stageCards);
        }

        $models = [];
        if ($cards !== []) {
            foreach ($DB->request([
                'SELECT'    => ['m.id', 'mm.name'],
                'FROM'      => 'glpi_plugin_tralla_machines AS m',
                'LEFT JOIN' => ['glpi_plugin_tralla_machine_models AS mm' => ['ON' => ['m' => 'plugin_tralla_machine_models_id', 'mm' => 'id']]],
                'WHERE'     => ['m.plugin_tralla_cards_id' => array_map(static fn (array $card): int => (int) $card['id'], $cards)],
            ]) as $machine) {
                $name = trim((string) ($machine['name'] ?? '')) ?: 'Modelo não informado';
                $models[$name] = ($models[$name] ?? 0) + 1;
            }
        }
        $top = static function (array $counts): array {
            arsort($counts);
            $out = [];
            foreach (array_slice($counts, 0, 5, true) as $name => $total) {
                $out[] = [(string) $name, $total];
            }

            return $out;
        };

        return [
            'id'       => $entitiesId,
            'name'     => (string) $entity['name'],
            'cards'    => $lists,
            'problems' => $top($problems),
            'machines' => array_sum($models),
            'models'   => $top($models),
        ];
    }

    /**
     * Cada pausa aprovada vale um "concluído" para o técnico que estava no card naquele momento
     * (gravado no próprio pedido de pausa). Ao despausar o card volta a Pendente e quem pegar
     * de novo ganha a própria contagem; a do técnico anterior continua valendo.
     *
     * @param int[] $boardIds
     */
    private static function countPauseCredits(int $usersId, array $boardIds, ?string $month = null): int
    {
        global $DB;

        $ids = implode(',', array_map('intval', $boardIds));
        if ($usersId <= 0 || $ids === '') {
            return 0;
        }
        $row = $DB->doQuery(
            "SELECT COUNT(*) AS `total`
             FROM `glpi_plugin_tralla_cards` AS a
             INNER JOIN `glpi_plugin_tralla_cards` AS p ON p.`id` = a.`parent_cards_id`
             WHERE a.`stage` = 2 AND a.`approval_kind` = 'pause' AND a.`status` = 'approved'
               AND a.`technician_id` = " . (int) $usersId . "
               AND a.`plugin_tralla_boards_id` IN ({$ids})
               AND p.`is_deleted` = 0" . self::monthCondition(self::PAUSE_DATE, $month)
        )->fetch_assoc();

        return (int) ($row['total'] ?? 0);
    }

    /**
     * Hash leve do estado do quadro para detecção de mudanças (polling).
     */
    public static function getVersion(int $boards_id): string
    {
        global $DB;

        if ($boards_id <= 0) {
            return '';
        }

        $boardId = (int) $boards_id;
        $queries = [
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', id, name, category, color, is_archived, rank, date_mod))), 0) AS s
                FROM `glpi_plugin_tralla_lists`
                WHERE `plugin_tralla_boards_id` = {$boardId}",
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', id, plugin_tralla_lists_id, name, description, call_comments, update_mode, update_solution, update_observation, status, stage, parent_cards_id, approval_cards_id, family_cards_id, code_root_cards_id, family_seq, split_from_cards_id, approval_kind, source, is_locked, is_archived, is_deleted, rank, users_id, technician_id, users_id_approver, machines_total, date_taken, date_finalized, date_approved, date_withdrawn, rejection_reason, date_mod))), 0) AS s
                FROM `glpi_plugin_tralla_cards`
                WHERE `plugin_tralla_boards_id` = {$boardId}",
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', m.id, m.plugin_tralla_cards_id, m.plugin_tralla_machine_models_id, m.label, m.serial, m.report, m.status, m.service_done, m.needs_inventory, m.needs_backup, m.backup_extracted_at, m.backup_done_at, m.inventory_items_id, m.rank, m.report_saved_at, m.date_mod))), 0) AS s
                FROM `glpi_plugin_tralla_machines` AS m
                INNER JOIN `glpi_plugin_tralla_cards` AS c ON c.id = m.plugin_tralla_cards_id
                WHERE c.plugin_tralla_boards_id = {$boardId}",
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', users_id, role, can_approve))), 0) AS s
                FROM `glpi_plugin_tralla_boards_users`
                WHERE `plugin_tralla_boards_id` = {$boardId}",
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', i.id, i.title, i.is_done, i.rank, i.date_mod))), 0) AS s
                FROM `glpi_plugin_tralla_update_items` AS i
                INNER JOIN `glpi_plugin_tralla_cards` AS c ON c.id = i.plugin_tralla_cards_id
                WHERE c.plugin_tralla_boards_id = {$boardId}",
            "SELECT COUNT(*) AS c, COALESCE(SUM(CRC32(CONCAT_WS('|', f.id, f.plugin_tralla_cards_id, f.plugin_tralla_update_items_id, f.original_name, f.file_size))), 0) AS s
                FROM `glpi_plugin_tralla_files` AS f
                INNER JOIN `glpi_plugin_tralla_cards` AS c ON c.id = f.plugin_tralla_cards_id
                WHERE c.plugin_tralla_boards_id = {$boardId}",
        ];

        $parts = [];
        foreach ($queries as $query) {
            try {
                $result = $DB->doQuery($query);
                $row = $result->fetch_assoc();
                $parts[] = (string) ($row['c'] ?? '0') . ':' . (string) ($row['s'] ?? '0');
            } catch (Throwable $e) {
                $parts[] = '0:0';
            }
        }

        return md5(implode('|', $parts));
    }

    public static function countCards(int $boards_id): int
    {
        return countElementsInTable('glpi_plugin_tralla_cards', [
            'plugin_tralla_boards_id' => $boards_id,
            'is_archived'             => 0,
            'is_deleted'              => 0,
        ]);
    }

    public static function countMaintenanceByStatus(int $boards_id, string $status): int
    {
        if ($status === 'deletion_pending') {
            return 0;
        }

        return countElementsInTable('glpi_plugin_tralla_cards', [
            'plugin_tralla_boards_id' => $boards_id,
            'stage'                   => 1,
            'status'                  => $status,
            'is_archived'             => 0,
            'is_deleted'              => 0,
        ]);
    }
}
