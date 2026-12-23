<?php
include('../../../inc/includes.php');

require_once GLPI_ROOT . '/plugins/tralla/inc/compat.php';
require_once GLPI_ROOT . '/plugins/tralla/inc/helpers.php';
require_once GLPI_ROOT . '/plugins/tralla/inc/boardgroup.class.php';

global $CFG_GLPI, $DB;

Session::checkRight('plugin_tralla', READ);
tralla_check_csrf($_POST);

if (!function_exists('tralla_ajax_require')) {
    function tralla_ajax_require(int $right): void
    {
        if (!Session::haveRight('plugin_tralla', $right)) {
            throw new RuntimeException('Sem permissão para esta ação.');
        }
    }
}

if (!function_exists('tralla_ajax_state')) {
    function tralla_ajax_state(int $boards_id): array
    {
        return tralla_board_state(
            $boards_id,
            PluginTrallaCard::userIsApprover((int) Session::getLoginUserID(), $boards_id),
            tralla_post_string('cards_scope')
        );
    }
}

if (!function_exists('tralla_ajax_request_board')) {
    /** Quadro alvo da requisição, pelo quadro, lista, card ou máquina informados. */
    function tralla_ajax_request_board(string $action): int
    {
        global $DB;

        $boardId = tralla_post_int('boards_id');
        if ($boardId > 0) {
            return $boardId;
        }
        $lookup = static function (string $table, int $id, string $field) use ($DB): int {
            if ($id <= 0) {
                return 0;
            }
            $row = $DB->request(['SELECT' => [$field], 'FROM' => $table, 'WHERE' => ['id' => $id], 'LIMIT' => 1])->current();
            return is_array($row) ? (int) $row[$field] : 0;
        };
        $machineCard = $lookup('glpi_plugin_tralla_machines', tralla_post_int('machine_id'), 'plugin_tralla_cards_id');
        if ($machineCard > 0) {
            return $lookup('glpi_plugin_tralla_cards', $machineCard, 'plugin_tralla_boards_id');
        }
        if (str_starts_with($action, 'list_')) {
            return $lookup('glpi_plugin_tralla_lists', tralla_post_int('id'), 'plugin_tralla_boards_id');
        }

        return $lookup('glpi_plugin_tralla_cards', tralla_post_int('id'), 'plugin_tralla_boards_id');
    }
}

$action = tralla_post_string('action', tralla_post_string('action_get', ''));
$userId = (int) Session::getLoginUserID();
$isAdmin = false; // A permissão especial vem do papel no próprio quadro.

try {
    // O papel Tablet só visualiza o quadro e edita cards direto; qualquer outra ação é bloqueada.
    $tabletActions = ['user_profile', 'board_group_create', 'board_group_rename', 'board_group_delete',
        'board_group_shift', 'board_group_move', 'state', 'board_ping', 'board_poll', 'card_get',
        'history', 'model_list', 'tablet_edit'];
    if (!in_array($action, $tabletActions, true)) {
        $requestBoard = tralla_ajax_request_board($action);
        $roles = [];
        foreach ($DB->request([
            'SELECT' => ['role'],
            'FROM'   => 'glpi_plugin_tralla_boards_users',
            'WHERE'  => ['users_id' => $userId] + ($requestBoard > 0 ? ['plugin_tralla_boards_id' => $requestBoard] : []),
        ]) as $membership) {
            $roles[(string) $membership['role']] = true;
        }
        if (isset($roles['tablet']) && count($roles) === 1) {
            throw new RuntimeException('O papel Tablet só pode visualizar e editar cards.');
        }
    }

    switch ($action) {
        case 'user_profile':
            $profileUserId = tralla_post_int('users_id');
            $profile = tralla_user_profile($profileUserId);
            if ($profileUserId <= 0 || $profile['name'] === '') {
                throw new RuntimeException('Usuário não encontrado.');
            }
            $maintenanceBoardIds = [];
            foreach (PluginTrallaBoard::getVisibleBoards(true) as $visibleBoard) {
                if ((string) $visibleBoard['type'] === 'maintenance') {
                    $maintenanceBoardIds[] = (int) $visibleBoard['id'];
                }
            }
            // Só o painel dos técnicos manda o mês; o perfil aberto pelo card mostra a contagem geral.
            $profileMonth = tralla_post_string('month') !== ''
                ? PluginTrallaBoard::dashboardMonth(tralla_post_string('month')) : null;
            $email = '';
            foreach ($DB->request([
                'SELECT' => ['email'], 'FROM' => 'glpi_useremails',
                'WHERE' => ['users_id' => $profileUserId], 'LIMIT' => 1,
            ]) as $userEmail) {
                $email = (string) $userEmail['email'];
            }
            tralla_json(['ok' => true, 'user' => [
                'id' => $profileUserId,
                'name' => $profile['name'],
                'email' => $email,
                'picture_url' => $profile['picture_url'],
                'stats' => PluginTrallaBoard::getUserMaintenanceStats($profileUserId, $maintenanceBoardIds, $profileMonth),
                'priorities' => PluginTrallaBoard::getUserPriorityTotals($profileUserId, $maintenanceBoardIds, $profileMonth),
                'cards' => PluginTrallaBoard::getUserCardLists($profileUserId, $maintenanceBoardIds, $profileMonth),
            ]]);

        case 'schools':
        case 'school_summary':
            $schoolBoardIds = [];
            foreach (PluginTrallaBoard::getVisibleBoards(true) as $visibleBoard) {
                if ((string) $visibleBoard['type'] === 'maintenance') {
                    $schoolBoardIds[] = (int) $visibleBoard['id'];
                }
            }
            tralla_json(['ok' => true, 'data' => $action === 'schools'
                ? PluginTrallaBoard::getSchools($schoolBoardIds)
                : PluginTrallaBoard::getSchoolSummary(tralla_post_int('entities_id', -1), $schoolBoardIds)]);

        case 'technician_dashboard':
            $dashboardBoard = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canViewBoard($dashboardBoard)
                || !PluginTrallaCard::userIsApprover($userId, $dashboardBoard)) {
                throw new RuntimeException('Só aprovadores veem o painel dos técnicos.');
            }
            tralla_json(['ok' => true, 'html' => PluginTrallaBoard::renderUserDashboard(
                PluginTrallaBoard::getTechnicianDashboard(tralla_post_string('month'))
            )]);

        case 'board_group_create':
        case 'board_group_rename':
        case 'board_group_delete':
        case 'board_group_shift':
        case 'board_group_move':
            $accessibleIds = array_map('intval', array_column(PluginTrallaBoard::getVisibleBoards(true), 'id'));
            $groupId = tralla_post_string('group_id');
            if ($action === 'board_group_create') {
                PluginTrallaBoardGroup::create($userId, $accessibleIds, tralla_post_string('name'));
            } elseif ($action === 'board_group_rename') {
                PluginTrallaBoardGroup::rename($userId, $accessibleIds, $groupId, tralla_post_string('name'));
            } elseif ($action === 'board_group_delete') {
                PluginTrallaBoardGroup::delete($userId, $accessibleIds, $groupId);
            } elseif ($action === 'board_group_shift') {
                PluginTrallaBoardGroup::shift($userId, $accessibleIds, $groupId, tralla_post_int('direction'));
            } else {
                PluginTrallaBoardGroup::move($userId, $accessibleIds, tralla_post_int('board_id'), $groupId,
                    tralla_post_int('before_board_id'));
            }
            tralla_json(['ok' => true]);

        case 'state':
            $boards_id = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canViewBoard($boards_id)) {
                throw new RuntimeException('Quadro sem acesso.');
            }
            tralla_json(['ok' => true, 'data' => tralla_ajax_state($boards_id)]);

        case 'board_ping':
            $boards_id = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canViewBoard($boards_id)) {
                throw new RuntimeException('Quadro sem acesso.');
            }
            tralla_json([
                'ok'   => true,
                'data' => [
                    'version' => PluginTrallaBoard::getVersion($boards_id),
                    'cursor'  => PluginTrallaHistory::getLatestIdForBoard($boards_id),
                ],
            ]);

        case 'board_poll':
            $boards_id = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canViewBoard($boards_id)) {
                throw new RuntimeException('Quadro sem acesso.');
            }
            $activity = PluginTrallaHistory::getActivityForBoard(
                $boards_id,
                tralla_post_int('after_id', 0),
                20
            );
            tralla_json([
                'ok'   => true,
                'data' => [
                    'state'    => tralla_ajax_state($boards_id),
                    'activity' => $activity['rows'],
                    'cursor'   => $activity['last_id'],
                    'version'  => PluginTrallaBoard::getVersion($boards_id),
                ],
            ]);

        case 'list_add':
            tralla_ajax_require(CREATE);
            $boards_id = tralla_post_int('boards_id');
            if (PluginTrallaCard::getBoardType($boards_id) === 'updates') {
                throw new RuntimeException('As listas do quadro Atualizações são fixas.');
            }
            if (!PluginTrallaBoard::canViewBoard($boards_id)) {
                throw new RuntimeException('Quadro sem acesso.');
            }
            $category = tralla_post_string('category');
            if ($category !== '' && PluginTrallaList::categoryExists($boards_id, $category)) {
                throw new RuntimeException('Já existe uma lista com esta categoria neste quadro.');
            }
            $list = new PluginTrallaList();
            $list->check(-1, CREATE, $_POST);
            $newId = $list->add([
                'plugin_tralla_boards_id' => $boards_id,
                'name'                    => tralla_post_string('name'),
                'category'                => $category,
                'color'                   => tralla_post_string('color'),
                'rank'                    => (float) tralla_post_string('rank', '0'),
            ]);
            if (!$newId) {
                throw new RuntimeException('Não foi possível criar a lista.');
            }
            tralla_json([
                'ok'   => true,
                'data' => [
                    'state' => tralla_ajax_state($boards_id),
                    'list'  => PluginTrallaList::getList((int) $newId),
                ],
            ]);

        case 'list_update':
            tralla_ajax_require(UPDATE);
            $listId = tralla_post_int('id');
            $list = PluginTrallaList::getList($listId);
            if ($list === null || !PluginTrallaBoard::canViewBoard((int) $list['plugin_tralla_boards_id'])) {
                throw new RuntimeException('Lista não encontrada.');
            }
            $category = tralla_post_string('category', (string) $list['category']);
            if ($category !== '' && PluginTrallaList::categoryExists((int) $list['plugin_tralla_boards_id'], $category, $listId)) {
                throw new RuntimeException('Já existe uma lista com esta categoria neste quadro.');
            }
            $item = new PluginTrallaList();
            $item->check($listId, UPDATE);
            $item->update([
                'id'       => $listId,
                'name'     => tralla_post_string('name', (string) $list['name']),
                'category' => $category,
                'color'    => tralla_post_string('color', (string) ($list['color'] ?? '')),
            ]);
            tralla_json(['ok' => true, 'data' => ['state' => tralla_ajax_state((int) $list['plugin_tralla_boards_id'])]]);

        case 'list_delete':
            tralla_ajax_require(DELETE);
            $listId = tralla_post_int('id');
            $list = PluginTrallaList::getList($listId);
            if ($list === null || !PluginTrallaBoard::canViewBoard((int) $list['plugin_tralla_boards_id'])) {
                throw new RuntimeException('Lista não encontrada.');
            }
            if ((string) $list['category'] !== '') {
                throw new RuntimeException('Listas de fluxo não podem ser excluídas.');
            }
            $cardCount = countElementsInTable('glpi_plugin_tralla_cards', [
                'plugin_tralla_lists_id' => $listId,
            ]);
            if ($cardCount > 0) {
                throw new RuntimeException('Mova ou exclua os cards desta lista antes de removê-la.');
            }
            $item = new PluginTrallaList();
            $item->check($listId, DELETE);
            $item->delete(['id' => $listId], 1);
            tralla_json(['ok' => true, 'data' => ['state' => tralla_ajax_state((int) $list['plugin_tralla_boards_id'])]]);

        case 'list_reorder':
            tralla_ajax_require(UPDATE);
            $boards_id = tralla_post_int('boards_id');
            if (PluginTrallaCard::getBoardType($boards_id) === 'updates') {
                throw new RuntimeException('A ordem das listas de Atualizações é fixa.');
            }
            if (!PluginTrallaBoard::canViewBoard($boards_id)) {
                throw new RuntimeException('Quadro sem acesso.');
            }
            $ids = $_POST['ids'] ?? [];
            if (!is_array($ids)) {
                throw new RuntimeException('Ordem inválida.');
            }
            $rank = 1000.0;
            global $DB;
            foreach ($ids as $id) {
                $id = (int) $id;
                $list = PluginTrallaList::getList($id);
                if ($list === null || (int) $list['plugin_tralla_boards_id'] !== $boards_id) {
                    continue;
                }
                $DB->update('glpi_plugin_tralla_lists', [
                    'rank'      => $rank,
                    'date_mod'  => tralla_now(),
                ], ['id' => $id]);
                $rank += 1000.0;
            }
            tralla_json(['ok' => true, 'data' => ['state' => tralla_ajax_state($boards_id)]]);

        case 'card_add':
            tralla_ajax_require(CREATE);
            $boards_id = tralla_post_int('boards_id');
            $machines = $_POST['machines'] ?? [];
            if (is_string($machines)) {
                $machines = json_decode($machines, true) ?: [];
            }
            if (!is_array($machines)) {
                $machines = [];
            }
            $card = PluginTrallaCard::create([
                'boards_id'   => $boards_id,
                'list_id'     => tralla_post_int('list_id'),
                'name'        => tralla_post_string('name'),
                'entity_id'   => tralla_post_string('entity_id'),
                'description' => tralla_post_string('description'),
                'call_category' => tralla_post_string('call_category'),
                'call_subcategory' => tralla_post_string('call_subcategory'),
                'source'      => tralla_post_string('source', 'manual'),
                'workflow_type' => tralla_post_string('workflow_type', 'maintenance'),
                'release_mode' => tralla_post_string('release_mode', 'later'),
                'confirm_p1'  => tralla_post_int('confirm_p1', 0),
                'is_draft'    => tralla_post_int('is_draft', 0),
                'machines'    => $machines,
            ], $userId);
            tralla_json([
                'ok'   => true,
                'data' => [
                    'state' => tralla_ajax_state($boards_id),
                    'card'  => $card,
                ],
            ]);

        case 'update_create':
            tralla_ajax_require(CREATE);
            $boards_id = tralla_post_int('boards_id');
            $items = json_decode(tralla_post_string('items', '[]'), true);
            $detail = PluginTrallaUpdate::create(
                $boards_id, tralla_post_int('list_id'), tralla_post_string('name'),
                tralla_post_string('mode'), tralla_post_string('description'),
                is_array($items) ? $items : [], $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail, 'state' => tralla_ajax_state($boards_id),
            ]]);

        case 'update_transition':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaUpdate::transition(tralla_post_int('id'),
                tralla_post_string('transition'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'update_text':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaUpdate::saveText(tralla_post_int('id'),
                tralla_post_string('field'), tralla_post_string('value'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'update_item':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaUpdate::item(tralla_post_int('id'), tralla_post_int('item_id'),
                tralla_post_string('item_action'), tralla_post_string('title'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'card_get':
            $cardId = tralla_post_int('id');
            tralla_json(['ok' => true, 'data' => PluginTrallaCard::getCardDetail(
                $cardId, $userId, tralla_post_int('split_view') === 1
            )]);

        case 'card_update':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::updateCard($cardId, [
                'name'        => tralla_post_string('name'),
                'description' => tralla_post_string('description'),
            ], $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'card_description_update':
            $detail = PluginTrallaCard::updateDescription(
                tralla_post_int('id'), tralla_post_string('description'), $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'card_comment_add':
            $detail = PluginTrallaCard::addComment(
                tralla_post_int('id'), tralla_post_string('content'), $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'card_comment_delete':
            $detail = PluginTrallaCard::deleteComment(tralla_post_int('comment_id'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'withdrawal_notice_toggle':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::toggleWithdrawalNotice(tralla_post_int('id'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'call_report_summarize':
            tralla_ajax_require(UPDATE);
            tralla_json(['ok' => true, 'data' => [
                'report' => PluginTrallaCard::summarizeCallReport(tralla_post_int('id'), $userId, $isAdmin),
            ]]);

        case 'call_report_update':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::updateCallReport(tralla_post_int('id'), tralla_post_string('report'), $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'call_file_chunk':
            tralla_ajax_require(UPDATE);
            $result = PluginTrallaFile::uploadChunk(
                tralla_post_int('id'),
                $userId,
                tralla_post_string('upload_id'),
                tralla_post_int('index', -1),
                tralla_post_int('count'),
                tralla_post_int('file_size'),
                tralla_post_string('file_name'),
                (array) ($_FILES['file'] ?? []),
                tralla_post_int('item_id')
            );
            tralla_json(['ok' => true, 'data' => $result]);

        case 'call_file_delete':
            tralla_ajax_require(UPDATE);
            $cardId = PluginTrallaFile::delete(tralla_post_int('file_id'), $userId);
            $detail = PluginTrallaCard::getCardDetail($cardId, $userId);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'card_move':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::move(
                $cardId,
                tralla_post_int('list_id'),
                (float) tralla_post_string('rank', '0'),
                $userId
            );
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'card_request_deletion':
            $cardId = tralla_post_int('id');
            $result = PluginTrallaCard::requestDeletion(
                $cardId,
                tralla_post_string('reason'),
                $userId,
                $isAdmin
            );
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) ($result['card']['plugin_tralla_boards_id'] ?? 0)),
                'card' => $result['card'],
                'approval' => $result['approval'],
            ]]);

        case 'split_card':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $machineIds = json_decode(tralla_post_string('machine_ids', '[]'), true);
            if (!is_array($machineIds)) {
                throw new RuntimeException('Selecione ao menos uma máquina.');
            }
            $result = PluginTrallaCard::split($cardId, $machineIds, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $result['card']['plugin_tralla_boards_id']),
                'card'  => $result['card'],
                'approval' => $result['approval'],
            ]]);

        case 'edit_request':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $machines = json_decode(tralla_post_string('machines', '[]'), true);
            $newMachines = json_decode(tralla_post_string('new_machines', '[]'), true);
            if (!is_array($machines) || !is_array($newMachines)) {
                throw new RuntimeException('Dados da edição inválidos.');
            }
            $result = PluginTrallaCard::requestEdit($cardId, [
                'name'         => tralla_post_string('name'),
                'machines'     => $machines,
                'new_machines' => $newMachines,
            ] + (isset($_POST['description']) ? ['description' => tralla_post_string('description')] : []), $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'state'    => tralla_ajax_state((int) $result['card']['plugin_tralla_boards_id']),
                'card'     => $result['card'],
                'approval' => $result['approval'],
            ]]);

        case 'tablet_edit':
            $cardId = tralla_post_int('id');
            $machines = json_decode(tralla_post_string('machines', '[]'), true);
            $newMachines = json_decode(tralla_post_string('new_machines', '[]'), true);
            if (!is_array($machines) || !is_array($newMachines)) {
                throw new RuntimeException('Dados da edição inválidos.');
            }
            $detail = PluginTrallaCard::tabletEdit($cardId, [
                'name'         => tralla_post_string('name'),
                'machines'     => $machines,
                'new_machines' => $newMachines,
            ] + (isset($_POST['description']) ? ['description' => tralla_post_string('description')] : []), $userId);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
                'card'  => $detail,
            ]]);

        case 'request_pause':
        case 'request_resume':
            tralla_ajax_require(UPDATE);
            $result = PluginTrallaCard::requestPauseChange(
                tralla_post_int('id'),
                $action === 'request_pause' ? 'pause' : 'resume',
                tralla_post_string('reason'),
                $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'state'    => tralla_ajax_state((int) $result['card']['plugin_tralla_boards_id']),
                'card'     => $result['card'],
                'approval' => $result['approval'],
            ]]);

        case 'pause_codes_update':
            tralla_ajax_require(READ);
            $detail = PluginTrallaCard::updatePauseCodes(
                tralla_post_int('id'), tralla_post_string('crm_code'),
                tralla_post_string('external_ticket_code'), $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'card_change_priority':
            tralla_ajax_require(READ);
            $detail = PluginTrallaCard::changePriority(tralla_post_int('id'), tralla_post_string('priority'), $userId);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
                'card'  => $detail,
            ]]);

        case 'card_revert_finalization':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::revertCallFinalization(tralla_post_int('id'), $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
                'card'  => $detail,
            ]]);

        case 'card_draft':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::setDraft(tralla_post_int('id'), tralla_post_int('draft') === 1, $userId);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
                'card'  => $detail,
            ]]);

        case 'transfer_direct':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::transferDirect(
                tralla_post_int('id'),
                tralla_post_string('target'),
                tralla_post_int('users_id'),
                $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
                'card'  => $detail,
            ]]);

        case 'request_transfer':
            tralla_ajax_require(UPDATE);
            $result = PluginTrallaCard::requestTransfer(
                tralla_post_int('id'),
                tralla_post_string('target'),
                tralla_post_int('users_id'),
                $userId
            );
            tralla_json(['ok' => true, 'data' => [
                'state'    => tralla_ajax_state((int) $result['card']['plugin_tralla_boards_id']),
                'card'     => $result['card'],
                'approval' => $result['approval'],
            ]]);

        case 'deleted_cards':            $boards_id = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canAdminBoard($boards_id)) {
                throw new RuntimeException('Você não tem acesso aos cards excluídos deste quadro.');
            }
            tralla_json(['ok' => true, 'data' => ['cards' => PluginTrallaCard::getDeletedForBoard($boards_id)]]);

        case 'restore_card':
            $cardId = tralla_post_int('id');
            $card = PluginTrallaCard::restoreDeleted($cardId, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'state' => tralla_ajax_state((int) ($card['plugin_tralla_boards_id'] ?? 0)),
                'card' => $card,
            ]]);

        case 'board_history':
            $boards_id = tralla_post_int('boards_id');
            if (!PluginTrallaBoard::canViewBoard($boards_id) || PluginTrallaBoard::roleFor($boards_id) === '') {
                throw new RuntimeException('Quadro sem acesso.');
            }
            $filters = [
                'card_id'   => tralla_post_string('card_id'),
                'date_from' => tralla_post_string('date_from'),
                'date_to'   => tralla_post_string('date_to'),
                'users_id'  => tralla_post_string('users_id'),
                'machine_query' => tralla_post_string('machine_query'),
                'model_id'  => tralla_post_string('model_id'),
                'action'    => tralla_post_string('history_action'),
                'page'      => tralla_post_int('page', 1),
            ];
            tralla_json(['ok' => true, 'data' => PluginTrallaHistory::getForBoard($boards_id, $filters)]);

        case 'take_card':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::take($cardId, $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'assign_technician':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::assignTechnician(tralla_post_int('id'), tralla_post_int('technician_id'), $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'machine_update':
            tralla_ajax_require(UPDATE);
            $machineId = tralla_post_int('machine_id');
            $data = [];
            foreach (['report', 'status', 'service_done', 'needs_inventory', 'label', 'serial', 'technical_rating'] as $field) {
                if (array_key_exists($field, $_POST)) {
                    $data[$field] = $_POST[$field];
                }
            }
            $result = PluginTrallaCard::updateMachine($machineId, $data, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => $result]);

        case 'asset_search':
            tralla_ajax_require(READ);
            if (!Session::haveRight('plugin_tralla', UPDATE) && !Session::haveRight('plugin_tralla', CREATE)) {
                throw new RuntimeException('Sem permissão para vincular ativos.');
            }
            tralla_json(['ok' => true, 'data' => PluginTrallaAsset::search(
                tralla_post_string('type'), tralla_post_string('q'), 30, tralla_post_int('model_id'), tralla_post_int('entity_id')
            )]);

        case 'asset_models':
            tralla_ajax_require(READ);
            tralla_json(['ok' => true, 'data' => PluginTrallaAsset::models(tralla_post_string('type'), tralla_post_int('entity_id'))]);

        case 'machine_link_asset':
            tralla_ajax_require(UPDATE);
            $linkMachine = PluginTrallaMachine::getMachine(tralla_post_int('machine_id'));
            if ($linkMachine === null) {
                throw new RuntimeException('Máquina não encontrada.');
            }
            $linkCard = PluginTrallaCard::getCard((int) $linkMachine['plugin_tralla_cards_id']);
            $linkPermissions = $linkCard === null ? [] : PluginTrallaCard::permissionsFor(
                $linkCard, PluginTrallaCard::getBoardType((int) $linkCard['plugin_tralla_boards_id']), $userId, $isAdmin
            );
            if (empty($linkPermissions['edit_machines'])) {
                throw new RuntimeException('Somente o técnico responsável pode vincular ativos às máquinas.');
            }
            PluginTrallaAsset::link(
                (int) $linkMachine['id'], tralla_post_string('itemtype'), tralla_post_int('items_id'), $userId
            );
            tralla_json(['ok' => true, 'data' => ['machines' => PluginTrallaMachine::getMachinesForCard((int) $linkCard['id'])]]);

        case 'machine_bulk_update':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('card_id');
            $machineIds = json_decode((string) ($_POST['machine_ids'] ?? ''), true);
            if (!is_array($machineIds) || !array_is_list($machineIds)) {
                throw new RuntimeException('Seleção de máquinas inválida.');
            }
            $changes = [];
            foreach (['status', 'report', 'service_done', 'needs_inventory', 'technical_rating'] as $field) {
                if (array_key_exists($field, $_POST)) {
                    $changes[$field] = $_POST[$field];
                }
            }
            $detail = PluginTrallaCard::bulkUpdateMachines($cardId, $machineIds, $changes, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => [
                'card' => $detail,
                'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id']),
            ]]);

        case 'machine_add':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('card_id');
            $detail = PluginTrallaCard::addMachine($cardId, [
                'model_id' => tralla_post_int('model_id'),
                'label'    => tralla_post_string('label'),
                'serial'   => tralla_post_string('serial'),
            ], $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => ['card' => $detail]]);

        case 'machine_delete':
            tralla_ajax_require(UPDATE);
            $machineId = tralla_post_int('machine_id');
            $detail = PluginTrallaCard::deleteMachine($machineId, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => ['card' => $detail]]);

        case 'finalize_card':
            tralla_ajax_require(UPDATE);
            $cardId = tralla_post_int('id');
            $result = PluginTrallaCard::finalize($cardId, $userId, $isAdmin);
            tralla_json([
                'ok'   => true,
                'data' => [
                    'card'     => $result['card'],
                    'approval' => $result['approval'],
                    'family_ready' => $result['family_ready'],
                    'pending_card' => $result['pending_card'],
                    'state'    => tralla_ajax_state((int) $result['card']['plugin_tralla_boards_id']),
                ],
            ]);

        case 'approve_card':
            tralla_ajax_require(READ);
            $cardId = tralla_post_int('id');
            $backupRaw = tralla_post_string('backup_ids');
            $backupIds = null;
            if ($backupRaw !== '') {
                $decoded = json_decode($backupRaw, true);
                $backupIds = is_array($decoded) ? array_values(array_filter(array_map('intval', $decoded))) : null;
            }
            $detail = PluginTrallaCard::decide($cardId, true, '', $userId, $isAdmin, tralla_post_string('priority'), tralla_post_string('code'),
                tralla_post_int('seintec') === 1, $backupIds);
            $extra = [];
            $technicianId = tralla_post_int('technician_id');
            if ($technicianId > 0) {
                // Liberação P5 já encaminhada: a liberação vale mesmo se a atribuição falhar.
                try {
                    $detail = PluginTrallaCard::assignTechnician((int) $detail['id'], $technicianId, $userId);
                    $extra['assigned_to'] = tralla_user_name($technicianId);
                } catch (Throwable $e) {
                    $extra['assign_error'] = $e->getMessage();
                }
            }
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])] + $extra]);

        case 'machine_backup':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::setMachineBackup(tralla_post_int('id'), tralla_post_int('machine_id'),
                tralla_post_int('on') === 1, $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'machine_backup_step':
            tralla_ajax_require(UPDATE);
            $detail = PluginTrallaCard::setMachineBackupStep(tralla_post_int('id'), tralla_post_int('machine_id'),
                tralla_post_string('step'), $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'whatsapp_watch_ack':
            tralla_ajax_require(READ);
            $detail = PluginTrallaCard::acknowledgeWhatsappWatch(tralla_post_int('id'), $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'request_call_release':
            tralla_ajax_require(READ);
            $detail = PluginTrallaCard::requestCallRelease(tralla_post_int('id'), $userId);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'reject_card':
            tralla_ajax_require(READ);
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::decide($cardId, false, tralla_post_string('reason'), $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'confirm_withdrawal':
            tralla_ajax_require(READ);
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::confirmWithdrawal($cardId, $userId, $isAdmin);
            tralla_json(['ok' => true, 'data' => ['card' => $detail, 'state' => tralla_ajax_state((int) $detail['plugin_tralla_boards_id'])]]);

        case 'model_add':
            tralla_ajax_require(CREATE);
            $model = new PluginTrallaMachineModel();
            $model->check(-1, CREATE, $_POST);
            $modelId = $model->add([
                'name'         => tralla_post_string('name'),
                'entities_id'  => tralla_post_int('entities_id', (int) ($_SESSION['glpiactive_entity'] ?? 0)),
                'is_recursive' => 0,
                'comment'      => tralla_post_string('comment'),
            ]);
            if (!$modelId) {
                throw new RuntimeException('Não foi possível cadastrar o modelo.');
            }
            $row = PluginTrallaMachineModel::getModel((int) $modelId);
            tralla_json(['ok' => true, 'data' => ['model' => ['id' => (int) $modelId, 'name' => (string) ($row['name'] ?? '')]]]);

        case 'model_list':
            tralla_json(['ok' => true, 'data' => ['models' => array_map(static function (array $row): array {
                return ['id' => (int) $row['id'], 'name' => (string) $row['name']];
            }, PluginTrallaMachineModel::getModels())]]);

        case 'history':
            $cardId = tralla_post_int('id');
            $detail = PluginTrallaCard::getCardDetail($cardId, $userId);
            tralla_json(['ok' => true, 'data' => ['history' => $detail['history']]]);

        default:
            throw new RuntimeException('Ação inválida.');
    }
} catch (Throwable $e) {
    tralla_json([
        'ok'    => false,
        'error' => $e->getMessage(),
    ]);
}
