<?php
require __DIR__ . '/../inc/domain.php';

$failures = 0;
function check(string $name, bool $ok): void {
    global $failures;
    if (!$ok) { $failures++; fwrite(STDERR, "FAIL: {$name}\n"); }
}

check('member is below admin', tralla_role_at_least('member', 'admin') === false);
check('admin reaches member', tralla_role_at_least('admin', 'member') === true);
check('superadmin reaches admin', tralla_role_at_least('superadmin', 'admin') === true);
check('invalid role normalizes empty', tralla_normalize_board_role('owner') === '');
check('role label', tralla_board_role_label('admin') === 'Admin');
check('saturday is not business day', tralla_is_business_day(strtotime('2026-10-31 10:00')) === false);
check('Finados is not business day', tralla_is_business_day(strtotime('2026-11-02 10:00')) === false);
check('regular monday is business day', tralla_is_business_day(strtotime('2026-11-03 10:00')) === true);
check('Good Friday 2026', isset(tralla_holiday_map(2026)['2026-04-03']));
check('Carnival monday 2027', isset(tralla_holiday_map(2027)['2027-02-08']));
check('duration minutes', tralla_duration_label(45 * 60) === '45min');
check('duration hours', tralla_duration_label(3 * 3600 + 600) === '3h10');
check('duration days', tralla_duration_label(2 * 86400 + 4 * 3600) === '2d 4h');
check('pending reminder P1 every 5 min', tralla_pending_reminder_minutes('P1') === 5);
check('pending reminder P4 every hour', tralla_pending_reminder_minutes('P4') === 60);
check('pending reminder needs priority', tralla_pending_reminder_minutes('') === 0);
check('pending reminder not before 8h', tralla_pending_reminder_allowed_at(strtotime('2026-11-03 07:59')) === false);
check('pending reminder from 8h', tralla_pending_reminder_allowed_at(strtotime('2026-11-03 08:00')) === true);
check('pending reminder until 16:59', tralla_pending_reminder_allowed_at(strtotime('2026-11-03 16:59')) === true);
check('pending reminder stops at 17h', tralla_pending_reminder_allowed_at(strtotime('2026-11-03 17:00')) === false);
check('contact email is lowercased', tralla_normalize_contact('email', ' Escola@Exemplo.GOV.br ') === 'escola@exemplo.gov.br');
check('contact email rejects invalid', tralla_normalize_contact('email', 'escola@') === '');
check('contact whatsapp keeps digits', tralla_normalize_contact('whatsapp', '(17) 99123-4567') === '5517991234567');
check('contact whatsapp rejects short', tralla_normalize_contact('whatsapp', '1234') === '');
check('contact type must exist', tralla_normalize_contact('fax', '1733334444') === '');
check('contact whatsapp is formatted', tralla_format_contact('whatsapp', '5517991234567') === '(17) 99123-4567');
check('contact email is shown as is', tralla_format_contact('email', 'a@b.gov.br') === 'a@b.gov.br');
check('redact email', tralla_redact_personal('fale com a@b.gov.br') === 'fale com [e-mail]');
check('redact cpf with mask', tralla_redact_personal('CPF 529.982.247-25.') === 'CPF [CPF].');
check('redact cpf digits', tralla_redact_personal('doc 52998224725') === 'doc [CPF ou telefone]');
check('redact rg', tralla_redact_personal('RG 12.345.678-X') === 'RG [RG]');
check('redact mobile', tralla_redact_personal('liga (17) 99123-4567') === 'liga [telefone]');
check('redact landline', tralla_redact_personal('liga 17 3632-1234') === 'liga [telefone]');
check('redact keeps message time', tralla_redact_personal('[05/11 11:52] ok') === '[05/11 11:52] ok');
check('redact keeps ticket number', tralla_redact_personal('GLPI #2026000304') === 'GLPI #2026000304');
check('summary keeps short text', tralla_transcript_for_summary(' oi ') === 'oi');
check('summary keeps the end of long text', str_ends_with(tralla_transcript_for_summary(str_repeat('a', 500) . 'fim', 100), 'fim'));
check('summary limits long text', mb_strlen(tralla_transcript_for_summary(str_repeat('a', 500), 100)) < 150);
check('whatsapp number gets country code', tralla_whatsapp_number('(17) 99123-4567') === '5517991234567');
check('whatsapp number rejects short', tralla_whatsapp_number('1234') === '');
check('person name is first then last', tralla_person_name('Leonardo', 'Poiatti Facao', 'leo') === 'Leonardo Poiatti Facao');
check('person name falls back to login', tralla_person_name('', '', 'tablet') === 'tablet');
check('tablet role normalizes', tralla_normalize_board_role('Tablet') === 'tablet');
check('tablet is below member', tralla_role_at_least('tablet', 'member') === false);
check('tablet only on maintenance boards', isset(tralla_board_role_labels('maintenance')['tablet'])
    && !isset(tralla_board_role_labels('normal')['tablet']));

check('backfill needs empty board', tralla_should_backfill_creator(0, 5));
check('backfill skips non-empty board', !tralla_should_backfill_creator(1, 5));
check('backfill skips missing creator', !tralla_should_backfill_creator(0, 0));

$f = tralla_parse_history_card_filter('123');
check('plain id', $f['ok'] && $f['type'] === 'all' && $f['id'] === 123);
$f = tralla_parse_history_card_filter('#123');
check('hash id', $f['ok'] && $f['id'] === 123);
$f = tralla_parse_history_card_filter('123/2');
check('stage id', $f['ok'] && $f['type'] === 'stage' && $f['stage'] === 2);
check('bad filter', tralla_parse_history_card_filter('abc')['ok'] === false);
$f = tralla_parse_history_card_filter('123/3');
check('any positive stage parsed', $f['ok'] && $f['type'] === 'stage' && $f['stage'] === 3);

$d = tralla_validate_history_dates('2026-10-01', '2026-10-22');
check('date end inclusive', $d['ok'] && $d['to'] === '2026-10-22 23:59:59');
check('bad date', tralla_validate_history_dates('2026-02-31', '')['ok'] === false);
check('inverted range', tralla_validate_history_dates('2026-10-22', '2026-10-01')['ok'] === false);

check('reason strips tags', tralla_normalize_deletion_reason('  <b>foo</b>  ') === 'foo');
check('reason max 2000', strlen(tralla_normalize_deletion_reason(str_repeat('a', 2001))) === 2000);
check('empty reason invalid', tralla_is_valid_deletion_reason('  ') === false);

$card = ['stage' => 1, 'is_deleted' => 0, 'status' => 'pending', 'is_locked' => 0];
check('member with delete can request', tralla_can_request_deletion($card, true, true, false));
check('member without delete cannot', !tralla_can_request_deletion($card, true, false, false));
check('purge can request', tralla_can_request_deletion($card, false, false, true));
check('stage 2 cannot', !tralla_can_request_deletion(['stage' => 2] + $card, true, true, false));
check('locked cannot', !tralla_can_request_deletion(['is_locked' => 1] + $card, true, true, false));

$lists = [['id' => 7, 'category' => ''], ['id' => 8, 'category' => 'maintenance_pending']];
check('restore previous list', tralla_restore_list_id(['deletion_previous_lists_id' => 7], $lists, 'normal') === 7);
check('restore normal fallback', tralla_restore_list_id(['deletion_previous_lists_id' => 99], $lists, 'normal') === 7);
check('restore maintenance fallback', tralla_restore_list_id(['deletion_previous_lists_id' => 99], $lists, 'maintenance') === 8);
check('restore no list', tralla_restore_list_id(['deletion_previous_lists_id' => 0], [], 'normal') === 0);
check('restore normal status fallback', tralla_restore_status(['deletion_previous_status' => ''], 'normal') === 'normal');
check('restore maintenance status fallback', tralla_restore_status(['deletion_previous_status' => ''], 'maintenance') === 'maintenance_pending');
check('restore previous status', tralla_restore_status(['deletion_previous_status' => 'in_progress'], 'normal') === 'in_progress');

check('member sees board', tralla_role_can_view(true, true, true));
check('GLPI purge without membership cannot see', !tralla_role_can_view(false, true, true));
check('no member cannot see', !tralla_role_can_view(false, true, true));
check('member cannot manage board', !tralla_can_manage_members('member', true));
check('admin cannot manage members', !tralla_can_manage_members('admin', true));
check('superadmin manages members', tralla_can_manage_members('superadmin', true));
check('superadmin can govern', tralla_can_manage_members('superadmin', true));
check('admin cannot govern', !tralla_can_manage_members('admin', true));
check('view requires entity', !tralla_role_can_view(true, false, true));
check('view requires read', !tralla_role_can_view(true, true, false));
check('admin can restore with update', tralla_can_restore('admin', true));
check('admin cannot restore without update', !tralla_can_restore('admin', false));
check('member cannot restore', !tralla_can_restore('member', true));
check('superadmin can restore', tralla_can_restore('superadmin', true));
check('superadmin cannot be removed by pure rule', tralla_role_rank('superadmin') === 3);

$partition = tralla_finalization_partition([
    ['id' => 11, 'status' => 'done'],
    ['id' => 12, 'status' => 'pending'],
    ['id' => 13, 'status' => 'not_repairable'],
    ['id' => 14, 'status' => 'pending'],
]);
check('finalization keeps completed and unserviceable machines', $partition['ready'] === [11, 13]);
check('finalization groups all pending machines', $partition['pending'] === [12, 14]);
check('damaged machine counts as finished', tralla_finalization_partition([
    ['id' => 16, 'status' => 'damaged'],
])['ready'] === [16]);
check('all pending machines cannot finalize', tralla_finalization_partition([
    ['id' => 15, 'status' => 'pending'],
])['ready'] === []);

check('restore lock dropped on status fallback',
    tralla_restore_is_locked(['deletion_previous_status' => '', 'deletion_previous_is_locked' => 1]) === 0);
check('restore lock kept for restorable status',
    tralla_restore_is_locked(['deletion_previous_status' => 'in_progress', 'deletion_previous_is_locked' => 1]) === 1);
check('plain zero rejected', tralla_parse_history_card_filter('0')['ok'] === false);
$f = tralla_parse_history_card_filter('123/1');
check('stage one parsed', $f['ok'] && $f['type'] === 'stage' && $f['stage'] === 1);
$d = tralla_validate_history_dates('', '');
check('empty dates valid', $d['ok'] === true && $d['from'] === '' && $d['to'] === '');

check('filter result keys', array_keys(tralla_parse_history_card_filter('1')) === ['ok', 'type', 'id', 'stage', 'error']);
check('date result keys', array_keys(tralla_validate_history_dates('', '')) === ['ok', 'from', 'to', 'error']);
check('whitespace stage filter', tralla_parse_history_card_filter('  #12/1  ')['ok'] === true);
check('negative id rejected', tralla_parse_history_card_filter('-1')['ok'] === false);
check('zero stage rejected', tralla_parse_history_card_filter('123/0')['ok'] === false);
check('extra slash rejected', tralla_parse_history_card_filter('123/1/2')['ok'] === false);
check('from start of day', tralla_validate_history_dates('2026-10-01', '')['from'] === '2026-10-01 00:00:00');
check('impossible day rejected', tralla_validate_history_dates('', '2026-04-31')['ok'] === false);

check('archived previous list falls back',
    tralla_restore_list_id(
        ['deletion_previous_lists_id' => 7],
        [['id' => 7, 'category' => '', 'is_archived' => 1], ['id' => 8, 'category' => '', 'is_archived' => 0]],
        'normal'
    ) === 8);
check('missing is_archived means active',
    tralla_restore_list_id([], [['id' => 10, 'category' => '']], 'normal') === 10);
check('exact 2000 reason valid', tralla_is_valid_deletion_reason(str_repeat('a', 2000)) === true);
check('deleted cannot request', !tralla_can_request_deletion(
    ['stage' => 1, 'is_deleted' => 1, 'status' => 'deleted', 'is_locked' => 0], true, true, false
));
check('deletion pending cannot request', !tralla_can_request_deletion(
    ['stage' => 1, 'is_deleted' => 0, 'status' => 'deletion_pending', 'is_locked' => 0], true, true, false
));

$categories = tralla_normalize_call_categories([
    ['name' => ' Rede  Interna ', 'subs' => ['Queda', ' queda ', '', '<b>Lenta</b>']],
    ['name' => '', 'subs' => ['']],
]);
check('categories cleaned and deduped', $categories['error'] === ''
    && $categories['categories'] === ['Rede Interna' => ['Queda', 'Lenta']]);
check('category without sub rejected', tralla_normalize_call_categories([['name' => 'A', 'subs' => ['']]])['error'] !== '');
check('sub without category rejected', tralla_normalize_call_categories([['name' => '', 'subs' => ['B']]])['error'] !== '');
check('repeated category rejected', tralla_normalize_call_categories([
    ['name' => 'A', 'subs' => ['x']], ['name' => 'a', 'subs' => ['y']],
])['error'] !== '');
check('empty list rejected', tralla_normalize_call_categories([])['error'] !== '');

$ready = ['id' => 1, 'status' => 'approved'];
$paused = ['id' => 3, 'status' => 'in_progress', 'is_paused' => 1];
check('all ready releases without detaching', tralla_family_paused_to_detach([$ready, ['id' => 2, 'status' => 'withdrawal']]) === []);
check('paused card is detached', tralla_family_paused_to_detach([$ready, ['id' => 2] + $ready, $paused]) === [3]);
check('several paused cards are detached', tralla_family_paused_to_detach([['id' => 4] + $paused, $ready, $paused]) === [4, 3]);
check('running card still blocks', tralla_family_paused_to_detach([$ready, $paused, ['id' => 5, 'status' => 'in_progress', 'is_paused' => 0]]) === null);
check('only paused cards stay together', tralla_family_paused_to_detach([$paused, ['id' => 4] + $paused]) === null);
check('deletion pending still blocks', tralla_family_paused_to_detach([$ready, ['status' => 'deletion_pending'] + $paused]) === null);

check('rating exact', tralla_normalize_technical_rating('Dano fisico') === 'Dano fisico');
check('rating with accent and case', tralla_normalize_technical_rating(' DANO  FÍSICO ') === 'Dano fisico');
check('rating label', tralla_normalize_technical_rating('Sem avaliação') === 'Sem avaliacao');
check('rating unknown or empty', tralla_normalize_technical_rating('Ótimo') === '' && tralla_normalize_technical_rating('') === ''
    && tralla_normalize_technical_rating(['Bom']) === '');

if ($failures > 0) { fwrite(STDERR, "{$failures} failure(s)\n"); exit(1); }
echo "OK\n";
