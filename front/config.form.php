<?php
include('../../../inc/includes.php');

require_once GLPI_ROOT . '/plugins/tralla/inc/compat.php';
require_once GLPI_ROOT . '/plugins/tralla/inc/helpers.php';

global $CFG_GLPI, $DB;

Session::checkRight('plugin_tralla', UPDATE);
tralla_check_csrf($_POST);

$pluginUrl = (string) $CFG_GLPI['root_doc'] . '/plugins/tralla';

if (isset($_POST['save'])) {
    $url = trim(tralla_post_string('assignature_url'));
    if ($url !== '' && !filter_var($url, FILTER_VALIDATE_URL)) {
        Session::addMessageAfterRedirect('A URL do assignat-ure é inválida.', false, ERROR);
        Html::back();
    }

    $emails = [];
    foreach (preg_split('/[\s,;]+/', tralla_post_string('notification_emails')) ?: [] as $email) {
        $email = trim($email);
        if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $emails[] = $email;
        }
    }

    PluginTrallaConfig::set('assignature_url', $url);
    PluginTrallaConfig::set('notification_enabled', !empty($_POST['notification_enabled']) ? '1' : '0');
    PluginTrallaConfig::set('notification_emails', implode(', ', array_unique($emails)));
    PluginTrallaConfig::set('pending_hours', (string) max(1, tralla_post_int('pending_hours', 1)));
    PluginTrallaConfig::set('withdrawal_hours', (string) max(1, tralla_post_int('withdrawal_hours', 24)));
    PluginTrallaConfig::set('ticket_sync_enabled', !empty($_POST['ticket_sync_enabled']) ? '1' : '0');
    $sheetBoardId = max(0, tralla_post_int('sheet_board_id'));
    if ($sheetBoardId > 0) {
        $sheetBoard = new PluginTrallaBoard();
        if (!$sheetBoard->getFromDB($sheetBoardId) || (string) $sheetBoard->fields['type'] !== 'maintenance') {
            Session::addMessageAfterRedirect('Selecione um quadro de manutenção válido para a planilha.', false, ERROR);
            Html::back();
        }
    }
    PluginTrallaConfig::set('sheet_sync_enabled', !empty($_POST['sheet_sync_enabled']) ? '1' : '0');
    PluginTrallaConfig::set('sheet_board_id', (string) $sheetBoardId);
    PluginTrallaConfig::set('sheet_tab', trim(tralla_post_string('sheet_tab', 'Página1')));
    PluginTrallaConfig::set('sheet_first_row', (string) max(2, tralla_post_int('sheet_first_row', 463)));
    PluginTrallaConfig::set('sheet_credentials_path', trim(tralla_post_string('sheet_credentials_path')));
    require_once GLPI_ROOT . '/plugins/tralla/inc/preventiva.class.php';
    try {
        PluginTrallaPreventiva::saveConfig(
            tralla_post_string('preventiva_url'),
            tralla_post_string('preventiva_secret'),
            !empty($_POST['preventiva_secret_remove'])
        );
        if (isset($_POST['preventiva_exclude'])) {
            PluginTrallaPreventiva::saveExcluded(tralla_post_string('preventiva_exclude'));
        }
    } catch (Throwable $e) {
        Session::addMessageAfterRedirect($e->getMessage() . ' (Preventiva não foi salva.)', false, ERROR);
    }
    try {
        PluginTrallaConfig::saveGroupWebhook(
            tralla_post_string('group_webhook_url'),
            tralla_post_string('group_webhook_secret'),
            !empty($_POST['group_webhook_secret_remove'])
        );
    } catch (Throwable $e) {
        Session::addMessageAfterRedirect($e->getMessage() . ' (Avisos em grupos não foram salvos.)', false, ERROR);
    }
    require_once GLPI_ROOT . '/plugins/tralla/inc/reportai.class.php';
    if (!empty($_POST['groq_key_remove'])) {
        PluginTrallaReportAi::removeKey();
    } elseif (trim(tralla_post_string('groq_key')) !== '') {
        PluginTrallaReportAi::saveKey(tralla_post_string('groq_key'));
    }
    $groqModel = trim(tralla_post_string('groq_model'));
    if ($groqModel === '' || preg_match('~^[A-Za-z0-9._:/-]{1,100}$~D', $groqModel) !== 1) {
        Session::addMessageAfterRedirect('O modelo do Groq é inválido; o anterior foi mantido.', false, ERROR);
    } else {
        PluginTrallaConfig::set('groq_model', $groqModel);
    }
    foreach (array_keys(tralla_priorities()) as $priority) {
        foreach (['tto' => SLM::TTO, 'ttr' => SLM::TTR] as $kind => $type) {
            $slaId = max(0, (int) ($_POST['ticket_sla_' . $kind . '_' . $priority] ?? 0));
            $sla = new SLA();
            if ($slaId > 0 && (!$sla->getFromDB($slaId) || (int) $sla->fields['type'] !== $type)) {
                Session::addMessageAfterRedirect('O SLA selecionado para ' . $priority . ' é inválido.', false, ERROR);
                Html::back();
            }
            PluginTrallaConfig::set('ticket_sla_' . $kind . '_' . $priority, (string) $slaId);
        }
    }
    if (isset($_POST['p5_from']) && is_array($_POST['p5_from'])) {
        // Períodos de inventário (P5): cada linha com início e fim; linhas vazias ou marcadas para remover saem.
        $p5Periods = [];
        foreach ($_POST['p5_from'] as $index => $from) {
            $from = trim((string) $from);
            $until = trim((string) ($_POST['p5_until'][$index] ?? ''));
            if (!empty($_POST['p5_remove'][$index]) || ($from === '' && $until === '')) {
                continue;
            }
            $valid = static fn (string $day): bool => preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) === 1
                && checkdate((int) substr($day, 5, 2), (int) substr($day, 8, 2), (int) substr($day, 0, 4));
            if (!$valid($from) || !$valid($until) || $from > $until) {
                Session::addMessageAfterRedirect('Período de inventário inválido: informe o início e o fim, com o fim depois do início. Os períodos não foram salvos.', false, ERROR);
                $p5Periods = null;
                break;
            }
            $p5Periods[] = ['from' => $from, 'until' => $until];
        }
        if ($p5Periods !== null) {
            usort($p5Periods, static fn (array $a, array $b): int => strcmp($a['from'], $b['from']));
            for ($i = 1, $n = count($p5Periods); $i < $n; $i++) {
                if ($p5Periods[$i]['from'] <= $p5Periods[$i - 1]['until']) {
                    Session::addMessageAfterRedirect('Os períodos de inventário não podem se sobrepor. Os períodos não foram salvos.', false, ERROR);
                    $p5Periods = null;
                    break;
                }
            }
        }
        if ($p5Periods !== null) {
            PluginTrallaConfig::set('p5_periods', (string) json_encode($p5Periods));
        }
    }
    PluginTrallaConfig::clearCache();

    Session::addMessageAfterRedirect('Configurações salvas.', true);
    Html::back();
}

if (isset($_POST['preventiva_sync_now'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/preventiva.class.php';
    try {
        PluginTrallaPreventiva::saveConfig(
            tralla_post_string('preventiva_url'),
            tralla_post_string('preventiva_secret'),
            !empty($_POST['preventiva_secret_remove'])
        );
        if (isset($_POST['preventiva_exclude'])) {
            PluginTrallaPreventiva::saveExcluded(tralla_post_string('preventiva_exclude'));
        }
        $total = PluginTrallaPreventiva::sendSchools();
        Session::addMessageAfterRedirect($total . ' escola(s) enviada(s) para o formulário de Preventiva.', true);
    } catch (Throwable $e) {
        PluginTrallaConfig::set('preventiva_last_error', mb_substr($e->getMessage(), 0, 500));
        Session::addMessageAfterRedirect($e->getMessage(), false, ERROR);
    }
    Html::back();
}

if (isset($_POST['preventiva_import_now'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/preventiva.class.php';
    try {
        $created = PluginTrallaPreventiva::importResponses();
        Session::addMessageAfterRedirect($created . ' card(s) criado(s) com as respostas do formulário de Preventiva.', true);
    } catch (Throwable $e) {
        PluginTrallaConfig::set('preventiva_last_error', mb_substr($e->getMessage(), 0, 500));
        Session::addMessageAfterRedirect($e->getMessage(), false, ERROR);
    }
    Html::back();
}

if (isset($_POST['groq_test'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/reportai.class.php';
    try {
        PluginTrallaReportAi::test();
        Session::addMessageAfterRedirect('O Groq respondeu: a chave e o modelo estão funcionando.', true);
    } catch (Throwable $e) {
        Session::addMessageAfterRedirect($e->getMessage(), false, ERROR);
    }
    Html::back();
}

if (isset($_POST['regenerate_token'])) {
    PluginTrallaConfig::set('assignature_token', bin2hex(random_bytes(24)));
    PluginTrallaConfig::clearCache();
    Session::addMessageAfterRedirect('Novo token gerado. Atualize o assignat-ure com o novo valor.', true);
    Html::back();
}

if (isset($_POST['ticket_sync_existing'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/ticket.class.php';
    PluginTrallaConfig::set('ticket_sync_enabled', '1');
    PluginTrallaConfig::set('ticket_sync_start_history_id', '0');
    foreach (array_keys(tralla_priorities()) as $priority) {
        foreach (['tto' => SLM::TTO, 'ttr' => SLM::TTR] as $kind => $type) {
            $slaId = max(0, (int) ($_POST['ticket_sla_' . $kind . '_' . $priority] ?? 0));
            $sla = new SLA();
            if ($slaId > 0 && (!$sla->getFromDB($slaId) || (int) $sla->fields['type'] !== $type)) {
                Session::addMessageAfterRedirect('O SLA selecionado para ' . $priority . ' é inválido.', false, ERROR);
                Html::back();
            }
            PluginTrallaConfig::set('ticket_sla_' . $kind . '_' . $priority, (string) $slaId);
        }
    }
    PluginTrallaConfig::clearCache();
    $synced = PluginTrallaTicketSync::syncPending(200);
    $reconciled = PluginTrallaTicketSync::reconcileLinked();
    Session::addMessageAfterRedirect($synced . ' movimentações sincronizadas; ' . $reconciled
        . ' chamados existentes atualizados. Eventos restantes serão processados pelo cron do GLPI.', true);
    Html::back();
}

if (isset($_POST['categories_save'])) {
    $result = tralla_normalize_call_categories(array_values((array) ($_POST['categories'] ?? [])));
    if ($result['error'] !== '') {
        Session::addMessageAfterRedirect($result['error'] . ' Nada foi salvo.', false, ERROR);
    } else {
        PluginTrallaConfig::set('call_categories', json_encode($result['categories'], JSON_UNESCAPED_UNICODE));
        PluginTrallaConfig::clearCache();
        Session::addMessageAfterRedirect('Categorias salvas.', true);
    }
    Html::back();
}

if (isset($_POST['sheet_sync_now'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/sheet.class.php';
    try {
        $count = PluginTrallaSheetSync::sync();
        Session::addMessageAfterRedirect($count . ' linha(s) atualizada(s) na planilha SEINTEC.', true);
    } catch (Throwable $e) {
        Session::addMessageAfterRedirect('Sincronização da planilha falhou: ' . $e->getMessage(), false, ERROR);
    }
    Html::back();
}

if (isset($_POST['model_add'])) {
    $model = new PluginTrallaMachineModel();
    $newId = $model->add([
        'name'          => tralla_post_string('model_name'),
        'comment'       => tralla_post_string('model_comment'),
        'entities_id'   => (int) ($_SESSION['glpiactive_entity'] ?? 0),
        'is_recursive'  => !empty($_POST['model_is_recursive']) ? 1 : 0,
    ]);
    Session::addMessageAfterRedirect(
        $newId ? 'Modelo de máquina criado.' : 'Informe o nome do modelo.',
        $newId > 0,
        $newId > 0 ? INFO : ERROR
    );
    Html::back();
}

if (isset($_POST['model_archive']) || isset($_POST['model_restore'])) {
    $modelId = (int) ($_POST['model_id'] ?? 0);
    $model = $modelId > 0 ? PluginTrallaMachineModel::getModel($modelId, true) : null;
    if ($model === null) {
        Session::addMessageAfterRedirect('Modelo de máquina não encontrado.', false, ERROR);
        Html::back();
    }
    if (!Session::haveAccessToEntity((int) $model['entities_id'], (bool) $model['is_recursive'])) {
        Session::addMessageAfterRedirect('Sem acesso a este modelo.', false, ERROR);
        Html::back();
    }

    $item = new PluginTrallaMachineModel();
    $item->update([
        'id'          => $modelId,
        'is_archived' => isset($_POST['model_archive']) ? 1 : 0,
        'date_mod'    => tralla_now(),
    ]);
    Session::addMessageAfterRedirect(
        isset($_POST['model_archive']) ? 'Modelo arquivado.' : 'Modelo restaurado.',
        true
    );
    Html::back();
}

if (isset($_POST['calendar_add']) || isset($_POST['calendar_remove'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/calendar.class.php';
    try {
        if (isset($_POST['calendar_remove'])) {
            PluginTrallaCalendar::remove(tralla_post_int('calendar_id'));
            Session::addMessageAfterRedirect('Dia removido do calendário.', true);
        } else {
            PluginTrallaCalendar::save(
                tralla_post_string('calendar_day'),
                tralla_post_string('calendar_mode'),
                tralla_post_string('calendar_reason'),
                (int) Session::getLoginUserID()
            );
            Session::addMessageAfterRedirect('Calendário de envios atualizado.', true);
        }
    } catch (RuntimeException $e) {
        Session::addMessageAfterRedirect($e->getMessage(), false, ERROR);
    }
    Html::redirect($pluginUrl . '/front/config.form.php#tralla-calendar');
}

if (isset($_POST['contact_add']) || isset($_POST['contact_remove'])) {
    require_once GLPI_ROOT . '/plugins/tralla/inc/contact.class.php';
    try {
        if (isset($_POST['contact_remove'])) {
            PluginTrallaContact::remove(tralla_post_int('contact_id'));
            Session::addMessageAfterRedirect('Contato removido.', true);
        } else {
            PluginTrallaContact::add(
                ctype_digit(tralla_post_string('contact_entity')) ? tralla_post_int('contact_entity') : -1,
                tralla_post_string('contact_type'),
                tralla_post_string('contact_value'),
                tralla_post_string('contact_name'),
                (int) Session::getLoginUserID()
            );
            Session::addMessageAfterRedirect('Contato adicionado.', true);
        }
    } catch (RuntimeException $e) {
        Session::addMessageAfterRedirect($e->getMessage(), false, ERROR);
    }
    Html::redirect($pluginUrl . '/front/config.form.php#tralla-contacts');
}

if (isset($_POST['group_test'])) {
    if (!PluginTrallaConfig::groupNotifyEnabled()) {
        Session::addMessageAfterRedirect('Salve a URL e o segredo do n8n antes de testar.', false, ERROR);
    } else {
        $ok = tralla_group_notify('teste', "🧪 Teste do Tralla: avisos em grupos funcionando.\nEnviado por " . tralla_user_name((int) Session::getLoginUserID()) . '.');
        Session::addMessageAfterRedirect(
            $ok ? 'Teste enviado ao grupo de testes pelo n8n.' : 'O n8n não confirmou o envio. Veja o log tralla do GLPI.',
            $ok,
            $ok ? INFO : ERROR
        );
    }
    Html::back();
}

if (isset($_POST['test_email'])) {
    $userId = (int) Session::getLoginUserID();
    $email = '';
    $row = $DB->request([
        'SELECT' => ['email'],
        'FROM'   => 'glpi_useremails',
        'WHERE'  => ['users_id' => $userId, 'is_default' => 1],
        'LIMIT'  => 1,
    ])->current();
    if ($row) {
        $email = (string) $row['email'];
    }
    if ($email === '') {
        $row = $DB->request([
            'SELECT' => ['email'],
            'FROM'   => 'glpi_useremails',
            'WHERE'  => ['users_id' => $userId],
            'LIMIT'  => 1,
        ])->current();
        $email = $row ? (string) $row['email'] : '';
    }

    if ($email === '') {
        Session::addMessageAfterRedirect('Seu usuário não possui e-mail cadastrado.', false, ERROR);
    } else {
        $ok = tralla_queue_email(
            $email,
            '[URE] Tralla — teste de notificação',
            '<p>Este é um e-mail de teste do plugin <strong>[URE] Tralla</strong>.</p>'
            . '<p>Se você recebeu esta mensagem, a fila de notificações do GLPI está operacional.</p>',
            (int) ($_SESSION['glpiactive_entity'] ?? 0)
        );
        Session::addMessageAfterRedirect(
            $ok ? 'E-mail de teste enfileirado para ' . $email . '.' : 'Não foi possível enfileirar o e-mail de teste.',
            $ok,
            $ok ? INFO : ERROR
        );
    }
    Html::back();
}

$config = PluginTrallaConfig::getAll();
$token = PluginTrallaConfig::assignatureToken();
$notifications = PluginTrallaConfig::notificationEmails();
$ticketSlas = ['tto' => [], 'ttr' => []];
$maintenanceBoards = [];
foreach ($DB->request(['SELECT' => ['id', 'name'], 'FROM' => 'glpi_plugin_tralla_boards',
    'WHERE' => ['type' => 'maintenance', 'is_archived' => 0], 'ORDER' => 'name ASC']) as $sheetBoard) {
    $maintenanceBoards[(int) $sheetBoard['id']] = (string) $sheetBoard['name'];
}
foreach ($DB->request(['SELECT' => ['id', 'name', 'type'], 'FROM' => 'glpi_slas', 'ORDER' => 'name ASC']) as $slaRow) {
    $kind = (int) $slaRow['type'] === SLM::TTO ? 'tto' : 'ttr';
    $ticketSlas[$kind][(int) $slaRow['id']] = (string) $slaRow['name'];
}

Html::header('Tralla', $_SERVER['PHP_SELF'], 'tools', 'PluginTrallaBoard');
echo "<script>document.title = 'Tralla';</script>";
?>
<div class="tralla-page tralla-config-page">
    <header class="tralla-page-head">
        <div class="tralla-brand">
            <img class="tralla-brand-logo" src="<?= tralla_h($pluginUrl) ?>/logo.png?v=<?= (int) @filemtime(GLPI_ROOT . '/plugins/tralla/public/logo.png') ?>" alt="">
            <div>
                <h1>Configurações</h1>
                <p>Integração com chamados GLPI, assignat-ure, aprovações e notificações.</p>
            </div>
        </div>
        <div class="tralla-head-actions">
            <a class="tralla-btn tralla-btn-ghost" href="<?= tralla_h($pluginUrl) ?>/front/board.php">
                <i class="ti ti-arrow-left"></i> Voltar aos quadros
            </a>
        </div>
    </header>

    <?php
    // Aviso: a ação automática do Tralla (busca da Preventiva, lembretes) precisa rodar a cada minuto.
    $cronRow = $DB->request([
        'FROM'  => 'glpi_crontasks',
        'WHERE' => ['itemtype' => 'PluginTrallaCron', 'name' => 'notify'],
        'LIMIT' => 1,
    ])->current();
    $cronProblem = '';
    if (!$cronRow) {
        $cronProblem = 'A ação automática do Tralla (notify) não está registrada.';
    } else {
        $cronState = (int) $cronRow['state'];
        $cronLast = !empty($cronRow['lastrun']) ? strtotime((string) $cronRow['lastrun']) : 0;
        $cronAge = $cronLast > 0 ? time() - $cronLast : PHP_INT_MAX;
        if ($cronState === 0) {
            $cronProblem = 'A ação automática do Tralla (notify) está desabilitada: a busca de respostas da Preventiva e os lembretes de cards não estão rodando.';
        } elseif ($cronAge > 600) {
            $cronProblem = 'A ação automática do Tralla (notify) não roda há ' . ($cronLast > 0 ? (int) floor($cronAge / 60) . ' minutos' : 'muito tempo')
                . ($cronState === 2 ? ' e está marcada como "Executando" (travada)' : '')
                . '. A busca de respostas da Preventiva e os lembretes podem estar parados.';
        }
    }
    if ($cronProblem !== '') : ?>
        <div role="alert" style="align-items:center;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;color:#991b1b;display:flex;flex-wrap:wrap;gap:10px;margin:0 0 14px;padding:10px 14px;">
            <i class="ti ti-alert-triangle" aria-hidden="true"></i>
            <span><?= tralla_h($cronProblem) ?></span>
            <a href="<?= tralla_h((string) $CFG_GLPI['root_doc']) ?>/front/crontask.form.php?id=<?= (int) ($cronRow['id'] ?? 0) ?>" style="font-weight:700;margin-left:auto;">Abrir a ação automática</a>
        </div>
    <?php endif; ?>

    <nav class="tralla-config-tabs" role="tablist" aria-label="Guias das configurações" data-config-tabs hidden>
        <?php foreach ([
            'assignature'   => ['ti-link', 'assignat-ure'],
            'chamados'      => ['ti-ticket', 'Chamados do GLPI'],
            'planilha'      => ['ti-table', 'Planilha SEINTEC'],
            'notificacoes'  => ['ti-mail', 'Notificações'],
            'contatos'      => ['ti-address-book', 'Contatos'],
            'ia'            => ['ti-sparkles', 'Inteligência artificial'],
            'categorias'    => ['ti-category', 'Categorias'],
            'preventiva'    => ['ti-clipboard-check', 'Preventiva'],
            'inventario'    => ['ti-calendar-event', 'Inventário P5'],
            'modelos'       => ['ti-device-laptop', 'Modelos de máquina'],
        ] as $tabKey => [$tabIcon, $tabLabel]): ?>
            <button type="button" role="tab" class="tralla-config-tab" data-config-tab-button="<?= $tabKey ?>">
                <i class="ti <?= $tabIcon ?>" aria-hidden="true"></i> <?= tralla_h($tabLabel) ?>
            </button>
        <?php endforeach; ?>
    </nav>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" class="tralla-config-grid">
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>

        <section class="tralla-card tralla-config-card" data-config-tab="assignature">
            <header>
                <h2><i class="ti ti-link"></i> assignat-ure</h2>
                <p>Vincule o Tralla ao Assignat-ure para coletar a assinatura e concluir a retirada automaticamente.</p>
            </header>
            <div class="tralla-field">
                <label for="tralla-assignature-url">URL do assignat-ure</label>
                <input id="tralla-assignature-url" type="url" name="assignature_url" maxlength="255"
                       placeholder="https://SEU-GLPI/plugins/assignature/front/request.php"
                       value="<?= tralla_h($config['assignature_url']) ?>">
                <small>O Tralla envia <code>?card={id}</code> para esta URL.</small>
            </div>
            <div class="tralla-field">
                <label for="tralla-assignature-token">Token de acesso</label>
                <div class="tralla-input-group">
                    <input id="tralla-assignature-token" type="text" readonly value="<?= tralla_h($token) ?>">
                    <button type="submit" name="regenerate_token" value="1" class="tralla-btn tralla-btn-ghost"
                            data-tralla-confirm="Gerar um novo token? O valor antigo deixará de funcionar."
                            data-tralla-confirm-title="Gerar novo token"
                            data-tralla-confirm-label="Gerar token"
                            data-tralla-confirm-icon="ti-refresh"
                            data-tralla-confirm-tone="primary">
                        <i class="ti ti-refresh"></i> Gerar novo
                    </button>
                </div>
                <small>Copie este token para a configuração do assignat-ure. Ele não é exibido em nenhuma outra tela.</small>
            </div>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="chamados">
            <header>
                <h2><i class="ti ti-ticket"></i> Chamados do GLPI</h2>
                <p>Um chamado por card principal de manutenção ou chamado. Movimentações e alterações entram como acompanhamentos no mesmo chamado.</p>
            </header>
            <label class="tralla-check"><input type="checkbox" name="ticket_sync_enabled" value="1" <?= ($config['ticket_sync_enabled'] ?? '1') === '1' ? 'checked' : '' ?>> Criar e atualizar chamados automaticamente</label>
            <p class="tralla-hint">Vincule as prioridades do Tralla aos SLAs nativos já cadastrados no GLPI. Sem associação, valem as regras de SLA do próprio GLPI.</p>
            <?php foreach (tralla_priorities() as $priority => $spec): ?>
                <div class="tralla-form-row">
                    <div class="tralla-field">
                        <label for="tralla-sla-tto-<?= tralla_h($priority) ?>"><?= tralla_h($spec['label']) ?> · SLA de 1º atendimento</label>
                        <select id="tralla-sla-tto-<?= tralla_h($priority) ?>" name="ticket_sla_tto_<?= tralla_h($priority) ?>">
                            <option value="0">Usar regras do GLPI</option>
                            <?php foreach ($ticketSlas['tto'] as $slaId => $slaName): ?><option value="<?= $slaId ?>" <?= (int) ($config['ticket_sla_tto_' . $priority] ?? 0) === $slaId ? 'selected' : '' ?>><?= tralla_h($slaName) ?></option><?php endforeach; ?>
                        </select>
                    </div>
                    <div class="tralla-field">
                        <label for="tralla-sla-ttr-<?= tralla_h($priority) ?>"><?= tralla_h($spec['label']) ?> · SLA de solução</label>
                        <select id="tralla-sla-ttr-<?= tralla_h($priority) ?>" name="ticket_sla_ttr_<?= tralla_h($priority) ?>">
                            <option value="0">Usar regras do GLPI</option>
                            <?php foreach ($ticketSlas['ttr'] as $slaId => $slaName): ?><option value="<?= $slaId ?>" <?= (int) ($config['ticket_sla_ttr_' . $priority] ?? 0) === $slaId ? 'selected' : '' ?>><?= tralla_h($slaName) ?></option><?php endforeach; ?>
                        </select>
                    </div>
                </div>
            <?php endforeach; ?>
            <button type="submit" name="ticket_sync_existing" value="1" class="tralla-btn tralla-btn-ghost"
                    data-tralla-confirm="Criar chamados GLPI para os cards de manutenção existentes e registrar seu histórico?"
                    data-tralla-confirm-title="Sincronizar cards existentes"
                    data-tralla-confirm-label="Sincronizar">
                <i class="ti ti-refresh"></i> Sincronizar cards existentes
            </button>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="planilha">
            <header>
                <h2><i class="ti ti-table"></i> Planilha SEINTEC</h2>
                <p>Atualiza a aba do Google Sheets a cada 30 minutos, uma linha por card principal. Cards de aprovação não são exportados.</p>
            </header>
            <a href="https://docs.google.com/spreadsheets/d/1FOViixQ3jH2QwTOzzJglUDaWXf1cxfjvxxbvYI7UMMU/edit?gid=0" target="_blank" rel="noopener noreferrer">Abrir planilha SEINTEC</a>
            <label class="tralla-check"><input type="checkbox" name="sheet_sync_enabled" value="1" <?= ($config['sheet_sync_enabled'] ?? '0') === '1' ? 'checked' : '' ?>> Ativar sincronização</label>
            <div class="tralla-field">
                <label for="tralla-sheet-board">Quadro de manutenção</label>
                <select id="tralla-sheet-board" name="sheet_board_id">
                    <option value="0">Selecione o quadro...</option>
                    <?php foreach ($maintenanceBoards as $boardId => $boardName): ?>
                        <option value="<?= $boardId ?>" <?= (int) ($config['sheet_board_id'] ?? 0) === $boardId ? 'selected' : '' ?>><?= tralla_h($boardName) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
            <div class="tralla-field">
                <label for="tralla-sheet-tab">Nome da aba</label>
                <input id="tralla-sheet-tab" type="text" name="sheet_tab" maxlength="100" value="<?= tralla_h($config['sheet_tab'] ?? 'Página1') ?>">
            </div>
            <div class="tralla-field">
                <label for="tralla-sheet-first-row">Primeira linha dos cards</label>
                <input id="tralla-sheet-first-row" type="number" name="sheet_first_row" min="2" step="1" value="<?= (int) ($config['sheet_first_row'] ?? 463) ?>">
                <small>As linhas acima desta não são lidas nem alteradas. As novas seguem a formatação das duas linhas anteriores a ela.</small>
            </div>
            <div class="tralla-field">
                <label for="tralla-sheet-key">Caminho do JSON da conta de serviço no servidor</label>
                <input id="tralla-sheet-key" type="text" name="sheet_credentials_path" maxlength="500"
                       placeholder="/etc/glpi/tralla-google-service-account.json"
                       value="<?= tralla_h($config['sheet_credentials_path'] ?? '') ?>">
                <small>Crie uma conta de serviço com a API Google Sheets ativa, compartilhe a planilha com o e-mail dela como Editor e coloque o JSON fora da pasta pública do GLPI, legível pelo www-data.</small>
            </div>
            <small>Colunas: Código Card, Data Inclusão (Pegar), Data Finalização (Finalizar), Tipo, Situação, Descrição, Escola e Observação.</small>
            <?php if ((int) ($config['sheet_last_success'] ?? 0) > 0): ?>
                <p class="tralla-hint">Última sincronização: <?= tralla_h(date('d/m/Y H:i', (int) $config['sheet_last_success'])) ?></p>
            <?php endif; ?>
            <?php if (($config['sheet_last_error'] ?? '') !== ''): ?>
                <p class="tralla-hint">Último erro: <?= tralla_h($config['sheet_last_error']) ?></p>
            <?php endif; ?>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="notificacoes">
            <header>
                <h2><i class="ti ti-mail"></i> Notificações</h2>
                <p>Lembretes automáticos de cards pendentes e retiradas aguardando confirmação.</p>
            </header>
            <label class="tralla-check">
                <input type="checkbox" name="notification_enabled" value="1" <?= $config['notification_enabled'] === '1' ? 'checked' : '' ?>>
                Ativar notificações por e-mail
            </label>
            <div class="tralla-field">
                <label for="tralla-notification-emails">Destinatários adicionais</label>
                <textarea id="tralla-notification-emails" name="notification_emails" rows="2"
                          placeholder="ti@empresa.com, gestor@empresa.com"><?= tralla_h(implode(', ', $notifications)) ?></textarea>
                <small>Separe os e-mails por vírgula, ponto e vírgula ou espaço.</small>
            </div>
            <div class="tralla-form-row">
                <div class="tralla-field">
                    <label for="tralla-pending-hours">Avisar após (horas pendente)</label>
                    <input id="tralla-pending-hours" type="number" min="1" max="720" name="pending_hours"
                           value="<?= (int) $config['pending_hours'] ?>">
                </div>
                <div class="tralla-field">
                    <label for="tralla-withdrawal-hours">Lembrar retirada após (horas)</label>
                    <input id="tralla-withdrawal-hours" type="number" min="1" max="720" name="withdrawal_hours"
                           value="<?= (int) $config['withdrawal_hours'] ?>">
                </div>
            </div>
            <button type="submit" name="test_email" value="1" class="tralla-btn tralla-btn-ghost">
                <i class="ti ti-send"></i> Enviar e-mail de teste para mim
            </button>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="notificacoes">
            <header>
                <h2><i class="ti ti-brand-whatsapp"></i> Avisos em grupos do WhatsApp (n8n)</h2>
                <p>Com a URL e o segredo preenchidos, os avisos de WhatsApp dos quadros (pendentes e SLA) e o lembrete de retirada vão para os grupos da comunidade, um grupo por tipo, e não mais para cada pessoa. O e-mail continua igual. Em branco, volta a mandar para cada pessoa.</p>
            </header>
            <div class="tralla-field">
                <label for="tralla-group-webhook-url">URL do webhook do n8n</label>
                <input id="tralla-group-webhook-url" type="url" name="group_webhook_url" maxlength="255"
                       placeholder="http://servidor:5678/webhook/glpi-aviso"
                       value="<?= tralla_h($config['group_webhook_url'] ?? '') ?>">
            </div>
            <div class="tralla-field">
                <label for="tralla-group-webhook-secret">Segredo do webhook</label>
                <input id="tralla-group-webhook-secret" type="password" name="group_webhook_secret" maxlength="128" autocomplete="new-password"
                       placeholder="<?= ($config['group_webhook_secret_encrypted'] ?? '') !== '' ? 'Segredo salvo — deixe em branco para manter' : 'Cole o segredo do n8n' ?>">
                <small>Fica criptografado com a chave do GLPI.</small>
            </div>
            <?php if (($config['group_webhook_secret_encrypted'] ?? '') !== ''): ?>
                <label class="tralla-check"><input type="checkbox" name="group_webhook_secret_remove" value="1"> Remover o segredo (volta a mandar para cada pessoa)</label>
            <?php endif; ?>
            <button type="submit" name="group_test" value="1" class="tralla-btn tralla-btn-ghost">
                <i class="ti ti-send"></i> Enviar teste ao grupo de testes
            </button>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="ia">
            <header>
                <h2><i class="ti ti-sparkles"></i> Inteligência artificial</h2>
                <p>O botão Formalizar resume a conversa do WhatsApp no relatório do chamado usando o Groq. CPF, RG, telefone e e-mail são retirados antes do envio; os demais textos da conversa, como nomes, saem do servidor.</p>
            </header>
            <div class="tralla-field">
                <label for="tralla-groq-key">Chave da API do Groq</label>
                <input id="tralla-groq-key" type="password" name="groq_key" maxlength="255" autocomplete="new-password"
                       placeholder="<?= ($config['groq_api_key_encrypted'] ?? '') !== '' ? 'Chave cadastrada. Preencha só para trocar.' : 'Cole aqui a chave criada em console.groq.com' ?>">
                <small>Fica criptografada e não é exibida de novo.</small>
            </div>
            <?php if (($config['groq_api_key_encrypted'] ?? '') !== ''): ?>
                <label class="tralla-check"><input type="checkbox" name="groq_key_remove" value="1"> Remover a chave e esconder o botão Formalizar</label>
            <?php endif; ?>
            <div class="tralla-field">
                <label for="tralla-groq-model">Modelo</label>
                <input id="tralla-groq-model" type="text" name="groq_model" maxlength="100" value="<?= tralla_h($config['groq_model'] ?? 'openai/gpt-oss-20b') ?>">
                <small>Os modelos do Groq mudam com o tempo. Se o teste disser que este não existe mais, escolha outro em console.groq.com/docs/models.</small>
            </div>
            <?php if (($config['groq_api_key_encrypted'] ?? '') !== ''): ?>
                <button type="submit" name="groq_test" value="1" class="tralla-btn tralla-btn-ghost">
                    <i class="ti ti-plug-connected"></i> Testar chave e modelo
                </button>
            <?php endif; ?>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="inventario">
            <header>
                <h2><i class="ti ti-calendar-event"></i> Inventário P5</h2>
                <p>A prioridade P5 só pode ser escolhida dentro de um destes períodos, e os prazos dos cards vencem no último dia do período.
                    Fora deles a P5 some das contagens. Cada período tem a sua contagem: ela recomeça do zero quando o próximo começa.</p>
            </header>
            <?php
            $p5Current = tralla_p5_period_at();
            $p5Rows = tralla_p5_periods();
            $p5Rows[] = ['from' => '', 'until' => ''];
            ?>
            <p class="tralla-hint"><?= $p5Current !== null
                ? 'Período aberto agora: ' . tralla_h(date('d/m/Y', (int) strtotime($p5Current['from']))) . ' a ' . tralla_h(date('d/m/Y', (int) strtotime($p5Current['until']))) . '.'
                : 'Nenhum período aberto hoje: a P5 não aparece.' ?></p>
            <?php foreach ($p5Rows as $p5Index => $p5Row): ?>
                <?php
                $p5Count = 0;
                if ($p5Row['from'] !== '') {
                    $p5Count = (int) ($DB->doQuery(
                        "SELECT COUNT(*) AS `total` FROM `glpi_plugin_tralla_cards` AS c
                         WHERE c.`priority` = 'P5' AND c.`stage` = 1 AND c.`is_deleted` = 0 AND c.`is_draft` = 0
                           AND COALESCE(c.`date_sla_start`, c.`date_creation`) BETWEEN '{$p5Row['from']} 00:00:00' AND '{$p5Row['until']} 23:59:59'"
                    )->fetch_assoc()['total'] ?? 0);
                }
                ?>
                <?php if ($p5Row['from'] !== ''): ?>
                    <p style="align-items:center;display:flex;flex-wrap:wrap;gap:12px;margin:10px 0 0;">
                        <strong><?= tralla_h(date('d/m/Y', (int) strtotime($p5Row['from']))) ?> a <?= tralla_h(date('d/m/Y', (int) strtotime($p5Row['until']))) ?></strong>
                        <span class="tralla-card-badge tralla-priority-badge is-p5">P5</span> <?= $p5Count ?> chamado<?= $p5Count === 1 ? '' : 's' ?>
                        <label class="tralla-check" style="margin:0 0 0 auto;"><input type="checkbox" name="p5_remove[<?= (int) $p5Index ?>]" value="1"> Remover período</label>
                    </p>
                <?php endif; ?>
                <div class="tralla-form-row">
                    <div class="tralla-field">
                        <label for="tralla-p5-from-<?= (int) $p5Index ?>"><?= $p5Row['from'] === '' ? 'Novo período · início' : 'Início' ?></label>
                        <input id="tralla-p5-from-<?= (int) $p5Index ?>" type="date" name="p5_from[<?= (int) $p5Index ?>]" value="<?= tralla_h($p5Row['from']) ?>">
                    </div>
                    <div class="tralla-field">
                        <label for="tralla-p5-until-<?= (int) $p5Index ?>">Fim (último dia)</label>
                        <input id="tralla-p5-until-<?= (int) $p5Index ?>" type="date" name="p5_until[<?= (int) $p5Index ?>]" value="<?= tralla_h($p5Row['until']) ?>">
                    </div>
                </div>
            <?php endforeach; ?>
            <small class="tralla-hint">Para lançar outro período, preencha a última linha e salve.</small>
        </section>

        <section class="tralla-card tralla-config-card" data-config-tab="preventiva">
            <header>
                <h2><i class="ti ti-clipboard-check"></i> Formulário de Preventiva</h2>
                <p>O Tralla envia as escolas (entidades do GLPI sem entidades abaixo delas) para o formulário, uma vez por dia e pelo botão abaixo.</p>
            </header>
            <div class="tralla-field">
                <label for="tralla-preventiva-url">URL do App da Web (Apps Script)</label>
                <input id="tralla-preventiva-url" type="url" name="preventiva_url" maxlength="255"
                       placeholder="https://script.google.com/macros/s/.../exec"
                       value="<?= tralla_h($config['preventiva_url'] ?? '') ?>">
            </div>
            <div class="tralla-field">
                <label for="tralla-preventiva-secret">Segredo do formulário</label>
                <input id="tralla-preventiva-secret" type="password" name="preventiva_secret" maxlength="128" autocomplete="new-password"
                       placeholder="<?= ($config['preventiva_secret_encrypted'] ?? '') !== '' ? 'Segredo salvo — deixe em branco para manter' : 'Cole o segredo mostrado pela função configurar' ?>">
                <small>Fica criptografado com a chave do GLPI.</small>
            </div>
            <?php if (($config['preventiva_secret_encrypted'] ?? '') !== ''): ?>
                <label class="tralla-check"><input type="checkbox" name="preventiva_secret_remove" value="1"> Remover o segredo salvo</label>
            <?php endif; ?>
            <div class="tralla-field">
                <label for="tralla-preventiva-exclude">Entidades que não aparecem no formulário (IDs)</label>
                <input id="tralla-preventiva-exclude" type="text" name="preventiva_exclude" maxlength="500"
                       placeholder="Ex.: 9, 25" value="<?= tralla_h($config['preventiva_exclude'] ?? '9, 25') ?>">
                <small>IDs das entidades do GLPI separados por vírgula. Vale no próximo envio.</small>
            </div>
            <?php
            $prevLast = (int) ($config['preventiva_last_sync'] ?? 0);
            $prevError = (string) ($config['preventiva_last_error'] ?? '');
            ?>
            <p class="tralla-config-hint">
                <?= $prevLast > 0 ? 'Último envio: ' . tralla_h(date('d/m/Y H:i', $prevLast)) . '.' : 'Ainda não enviado.' ?>
                <?php if ($prevError !== ''): ?><br><strong>Último erro:</strong> <?= tralla_h($prevError) ?><?php endif; ?>
            </p>
            <?php $prevImport = (int) ($config['preventiva_last_import'] ?? 0); ?>
            <p class="tralla-config-hint">
                As respostas viram cards no primeiro quadro do tipo <strong>Preventiva</strong> (busca a cada 5 minutos).
                <?= $prevImport > 0 ? 'Última busca: ' . tralla_h(date('d/m/Y H:i', $prevImport)) . '.' : '' ?>
            </p>
            <div class="tralla-input-group">
                <button type="submit" name="preventiva_sync_now" value="1" class="tralla-btn tralla-btn-ghost">
                    <i class="ti ti-send"></i> Salvar e enviar escolas agora
                </button>
                <button type="submit" name="preventiva_import_now" value="1" class="tralla-btn tralla-btn-ghost">
                    <i class="ti ti-download"></i> Buscar respostas agora
                </button>
            </div>
        </section>

        <footer class="tralla-config-actions">
            <button type="submit" name="save" value="1" class="tralla-btn tralla-btn-primary">
                <i class="ti ti-device-floppy"></i> Salvar configurações
            </button>
        </footer>
    </form>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" class="tralla-config-sheet-sync" data-config-tab="planilha">
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
        <button type="submit" name="sheet_sync_now" value="1" class="tralla-btn tralla-btn-ghost">
            <i class="ti ti-refresh"></i> Sincronizar planilha agora
        </button>
    </form>

<?php
require_once GLPI_ROOT . '/plugins/tralla/inc/calendar.class.php';
$calendarDays = PluginTrallaCalendar::upcoming(date('Y-m-d'));
$holidays = tralla_holiday_map((int) date('Y')) + tralla_holiday_map((int) date('Y') + 1);
ksort($holidays);
$holidays = array_filter($holidays, static fn (string $name, string $day): bool => $day >= date('Y-m-d'), ARRAY_FILTER_USE_BOTH);
?>
<section class="tralla-card tralla-config-card tralla-models-card" id="tralla-calendar" data-config-tab="notificacoes">
    <header>
        <h2><i class="ti ti-calendar-off"></i> Calendário de envios</h2>
        <p>Lembretes e avisos automáticos não saem em fim de semana nem nos feriados automáticos abaixo. Cadastre aqui dias extras sem envio (ponto facultativo, recesso) ou force o envio num dia que seria feriado.</p>
    </header>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" class="tralla-model-add-form">
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
        <div class="tralla-form-row">
            <div class="tralla-field">
                <label for="tralla-calendar-day">Data *</label>
                <input id="tralla-calendar-day" type="date" name="calendar_day" required min="<?= tralla_h(date('Y-m-d')) ?>">
            </div>
            <div class="tralla-field">
                <label for="tralla-calendar-mode">Envio neste dia</label>
                <select id="tralla-calendar-mode" name="calendar_mode">
                    <option value="skip">Sem envio</option>
                    <option value="force">Forçar envio</option>
                </select>
            </div>
            <div class="tralla-field">
                <label for="tralla-calendar-reason">Motivo</label>
                <input id="tralla-calendar-reason" type="text" name="calendar_reason" maxlength="255" placeholder="Ex.: ponto facultativo">
            </div>
        </div>
        <button type="submit" name="calendar_add" value="1" class="tralla-btn tralla-btn-primary">
            <i class="ti ti-calendar-plus"></i> Salvar dia
        </button>
    </form>

    <?php if ($calendarDays === []): ?>
        <p class="tralla-empty-mini">Nenhum dia extra cadastrado.</p>
    <?php else: ?>
        <div class="tralla-table-scroll">
            <table class="tralla-data-table">
                <thead><tr><th>Data</th><th>Envio</th><th>Motivo</th><th>Cadastrado por</th><th></th></tr></thead>
                <tbody>
                <?php foreach ($calendarDays as $calendarDay): ?>
                    <tr>
                        <td><?= tralla_h(date('d/m/Y', (int) strtotime((string) $calendarDay['day']))) ?></td>
                        <td><?= (string) $calendarDay['mode'] === 'force' ? 'Forçado' : 'Sem envio' ?></td>
                        <td><?= tralla_h((string) $calendarDay['reason']) ?: '—' ?></td>
                        <td><?= tralla_h((string) $calendarDay['user_name']) ?: '—' ?></td>
                        <td>
                            <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php">
                                <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
                                <?= Html::hidden('calendar_id', ['value' => (int) $calendarDay['id']]) ?>
                                <button type="submit" name="calendar_remove" value="1" class="tralla-btn tralla-btn-ghost">
                                    <i class="ti ti-trash"></i> Remover
                                </button>
                            </form>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
        </div>
    <?php endif; ?>

    <details>
        <summary>Próximos feriados automáticos</summary>
        <ul>
            <?php foreach ($holidays as $holidayDay => $holidayName): ?>
                <li><?= tralla_h(date('d/m/Y', (int) strtotime($holidayDay))) ?> — <?= tralla_h($holidayName) ?></li>
            <?php endforeach; ?>
        </ul>
    </details>
</section>

<?php
require_once GLPI_ROOT . '/plugins/tralla/inc/contact.class.php';
$contacts = PluginTrallaContact::all();
?>
<section class="tralla-card tralla-config-card tralla-models-card" id="tralla-contacts" data-config-tab="contatos">
    <header>
        <h2><i class="ti ti-address-book"></i> Contatos das entidades</h2>
        <p>WhatsApp e e-mail de cada entidade do GLPI. O Assignat-ure oferece os e-mails daqui na assinatura por e-mail dos cards do Tralla.</p>
    </header>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" class="tralla-model-add-form" data-contact-form>
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
        <div class="tralla-form-row">
            <div class="tralla-field">
                <label for="tralla-contact-entity">Escola *</label>
                <select id="tralla-contact-entity" name="contact_entity" required>
                    <option value="">Selecione a escola...</option>
                    <?php foreach (tralla_all_entity_options() as $contactEntity): ?>
                        <option value="<?= (int) $contactEntity['id'] ?>"><?= tralla_h((string) $contactEntity['name']) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
            <div class="tralla-field">
                <label for="tralla-contact-type">Tipo *</label>
                <select id="tralla-contact-type" name="contact_type" data-contact-type>
                    <?php foreach (tralla_contact_types() as $contactType => $contactTypeLabel): ?>
                        <option value="<?= tralla_h($contactType) ?>"><?= tralla_h($contactTypeLabel) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
        </div>
        <div class="tralla-form-row">
            <div class="tralla-field">
                <label for="tralla-contact-value">Contato *</label>
                <input id="tralla-contact-value" type="text" name="contact_value" maxlength="255" required autocomplete="off"
                       placeholder="nome@exemplo.gov.br" data-contact-value>
            </div>
            <div class="tralla-field">
                <label for="tralla-contact-name">Nome ou setor</label>
                <input id="tralla-contact-name" type="text" name="contact_name" maxlength="255" placeholder="Ex.: Secretaria">
            </div>
        </div>
        <button type="submit" name="contact_add" value="1" class="tralla-btn tralla-btn-primary">
            <i class="ti ti-plus"></i> Adicionar contato
        </button>
    </form>

    <?php if ($contacts === []): ?>
        <p class="tralla-empty-mini">Nenhum contato cadastrado.</p>
    <?php else: ?>
        <div class="tralla-field">
            <label for="tralla-contact-filter">Buscar nos contatos</label>
            <input id="tralla-contact-filter" type="search" placeholder="Escola, contato ou nome" data-contact-filter>
        </div>
        <div class="tralla-table-scroll">
            <table class="tralla-data-table">
                <thead><tr><th>Escola</th><th>Tipo</th><th>Contato</th><th>Nome ou setor</th><th></th></tr></thead>
                <tbody>
                <?php foreach ($contacts as $contact): ?>
                    <tr data-contact-row>
                        <td><?= tralla_h((string) $contact['entity_name']) ?></td>
                        <td><?= tralla_h(tralla_contact_types()[(string) $contact['type']] ?? (string) $contact['type']) ?></td>
                        <td><?= tralla_h(tralla_format_contact((string) $contact['type'], (string) $contact['value'])) ?></td>
                        <td><?= tralla_h((string) $contact['name']) ?: '—' ?></td>
                        <td>
                            <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php">
                                <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
                                <?= Html::hidden('contact_id', ['value' => (int) $contact['id']]) ?>
                                <button type="submit" name="contact_remove" value="1" class="tralla-btn tralla-btn-ghost"
                                        data-tralla-confirm="Remover este contato da escola?"
                                        data-tralla-confirm-title="Remover contato"
                                        data-tralla-confirm-label="Remover"
                                        data-tralla-confirm-icon="ti-trash">
                                    <i class="ti ti-trash"></i> Remover
                                </button>
                            </form>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
        </div>
    <?php endif; ?>
</section>

<?php $models = PluginTrallaMachineModel::getModels(true); ?>
<section class="tralla-card tralla-config-card tralla-models-card" id="tralla-categories" data-config-tab="categorias">
    <header>
        <h2><i class="ti ti-category"></i> Categorias dos chamados</h2>
        <p>Categorias e subcategorias disponíveis ao criar cards do tipo Chamado. Cards já criados mantêm a categoria que têm hoje, mesmo que ela seja renomeada ou removida aqui.</p>
    </header>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" data-category-editor>
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
        <div class="tralla-category-grid" data-category-list>
            <?php $categoryIndex = 0; foreach (tralla_call_categories() as $categoryName => $subcategories): ?>
                <div class="tralla-category-block" data-category-block data-category-index="<?= $categoryIndex ?>">
                    <div class="tralla-category-head">
                        <input type="text" name="categories[<?= $categoryIndex ?>][name]" maxlength="100" required
                               value="<?= tralla_h((string) $categoryName) ?>" placeholder="Nome da categoria" aria-label="Nome da categoria">
                        <button type="button" class="tralla-icon-btn" data-category-remove title="Remover categoria" aria-label="Remover categoria"><i class="ti ti-trash"></i></button>
                    </div>
                    <div class="tralla-category-subs" data-category-subs>
                        <?php foreach ((array) $subcategories as $subcategory): ?>
                            <div class="tralla-category-sub" data-category-sub>
                                <input type="text" name="categories[<?= $categoryIndex ?>][subs][]" maxlength="150"
                                       value="<?= tralla_h((string) $subcategory) ?>" placeholder="Subcategoria" aria-label="Subcategoria">
                                <button type="button" class="tralla-icon-btn" data-category-sub-remove title="Remover subcategoria" aria-label="Remover subcategoria"><i class="ti ti-x"></i></button>
                            </div>
                        <?php endforeach; ?>
                    </div>
                    <button type="button" class="tralla-btn tralla-btn-ghost tralla-category-sub-add" data-category-sub-add><i class="ti ti-plus"></i> Adicionar subcategoria</button>
                </div>
            <?php $categoryIndex++; endforeach; ?>
        </div>
        <div class="tralla-category-actions">
            <button type="button" class="tralla-btn tralla-btn-ghost" data-category-add><i class="ti ti-plus"></i> Adicionar categoria</button>
            <button type="submit" name="categories_save" value="1" class="tralla-btn tralla-btn-primary"><i class="ti ti-device-floppy"></i> Salvar categorias</button>
        </div>
    </form>
</section>

<section class="tralla-card tralla-config-card tralla-models-card" data-config-tab="modelos">
    <header>
        <h2><i class="ti ti-device-laptop"></i> Modelos de máquina</h2>
        <p>Modelos disponíveis ao criar cards de manutenção. Arquive modelos que não devem mais ser usados.</p>
    </header>

    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php" class="tralla-model-add-form">
        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
        <div class="tralla-form-row">
            <div class="tralla-field">
                <label for="tralla-model-name">Nome do modelo *</label>
                <input id="tralla-model-name" type="text" name="model_name" maxlength="255" required
                       placeholder="Ex.: Notebook Dell Latitude 5420">
            </div>
            <div class="tralla-field">
                <label for="tralla-model-comment">Observação</label>
                <input id="tralla-model-comment" type="text" name="model_comment" maxlength="255">
            </div>
        </div>
        <label class="tralla-check">
            <input type="checkbox" name="model_is_recursive" value="1">
            Disponível para subentidades
        </label>
        <button type="submit" name="model_add" value="1" class="tralla-btn tralla-btn-primary">
            <i class="ti ti-plus"></i> Adicionar modelo
        </button>
    </form>

    <?php if ($models === []): ?>
        <p class="tralla-empty-mini">Nenhum modelo cadastrado. Cadastre ao menos um para criar cards de manutenção.</p>
    <?php else: ?>
        <div class="tralla-model-list">
            <?php foreach ($models as $model): ?>
                <?php $archived = (int) $model['is_archived'] === 1; ?>
                <div class="tralla-model-row<?= $archived ? ' is-archived' : '' ?>">
                    <div class="tralla-model-info">
                        <strong><?= tralla_h((string) $model['name']) ?></strong>
                        <small>
                            <?= $archived ? 'Arquivado' : 'Ativo' ?>
                            <?php if ((string) $model['comment'] !== ''): ?>
                                · <?= tralla_h((string) $model['comment']) ?>
                            <?php endif; ?>
                        </small>
                    </div>
                    <form method="post" action="<?= tralla_h($pluginUrl) ?>/front/config.form.php">
                        <?= Html::hidden('_glpi_csrf_token', ['value' => tralla_csrf_token()]) ?>
                        <input type="hidden" name="model_id" value="<?= (int) $model['id'] ?>">
                        <?php if ($archived): ?>
                            <button type="submit" name="model_restore" value="1" class="tralla-btn tralla-btn-ghost">
                                <i class="ti ti-arrow-back-up"></i> Restaurar
                            </button>
                        <?php else: ?>
                            <button type="submit" name="model_archive" value="1" class="tralla-btn tralla-btn-ghost">
                                <i class="ti ti-archive"></i> Arquivar
                            </button>
                        <?php endif; ?>
                    </form>
                </div>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
</section>
</div>
<?php
Html::footer();
