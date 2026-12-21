<?php

/**
 * Ligação do Tralla com a Central de Avisos (plugin notificagl).
 * Se a central não estiver instalada e ativa, tudo aqui libera o envio e o Tralla segue como sempre.
 */

/** Avisos que o Tralla manda, para a central listar. */
function tralla_notificagl_avisos(): array
{
    return [
        [
            'aviso'     => 'pending_priority',
            'nome'      => 'Card pendente por prioridade',
            'descricao' => 'Lembra que um card liberado está no Pendente esperando técnico, no intervalo da prioridade (P1 a P5).',
            'quando'    => 'Tarefa automática, das 8h às 17h',
            'para'      => 'Membros do quadro (ou o grupo 🔴 Pendentes)',
            'canais'    => ['grupo', 'whatsapp', 'email'],
            // A pausa que existia no código do Tralla passa a ser o padrão da central.
            'pausa_padrao' => ['grupo' => '2027-01-01', 'whatsapp' => '2027-01-01'],
        ],
        [
            'aviso'     => 'sla_alert',
            'nome'      => 'SLA perto de estourar',
            'descricao' => 'Avisa quando falta pouco para o prazo de SLA de um card.',
            'quando'    => 'Tarefa automática, a 4 horas ou menos do prazo',
            'para'      => 'Responsáveis pelo card (ou o grupo ⏰ SLA)',
            'canais'    => ['grupo', 'whatsapp', 'email'],
        ],
        [
            'aviso'     => 'withdrawal_reminder',
            'nome'      => 'Aguardando retirada',
            'descricao' => 'Lembra dos cards prontos que a escola ainda não retirou.',
            'quando'    => 'Tarefa automática',
            'para'      => 'Grupo 📦 Retiradas e e-mails de notificação do Tralla',
            'canais'    => ['grupo', 'email'],
        ],
        [
            'aviso'     => 'pending_1h',
            'nome'      => 'Card pendente há mais de 1 hora',
            'descricao' => 'Aviso por e-mail de card parado no Pendente.',
            'quando'    => 'Tarefa automática',
            'para'      => 'E-mails de notificação do Tralla',
            'canais'    => ['email'],
        ],
    ];
}

function tralla_notificagl_ativa(): bool
{
    static $ativa = null;
    if ($ativa === null) {
        $ativa = class_exists('Plugin') && Plugin::isPluginActive('notificagl')
            && class_exists(\GlpiPlugin\Notificagl\Central::class);
    }
    return $ativa;
}

/** Pode mandar? Se não puder, anota o bloqueio no histórico da central. */
function tralla_aviso_ok(string $aviso, string $canal, string $destino = '', string $texto = '', bool $ignorarPausa = false): bool
{
    if (!tralla_notificagl_ativa()) {
        return true;
    }
    $ok = \GlpiPlugin\Notificagl\Central::permitido('tralla', $aviso, $canal, $ignorarPausa);
    if (!$ok) {
        \GlpiPlugin\Notificagl\Central::registrar('tralla', $aviso, $canal, $destino, $texto, 'bloqueado');
    }
    return $ok;
}

/** Conta à central o que foi mandado. $status no formato do Tralla: sent | queued | failed. */
function tralla_aviso_log(string $aviso, string $canal, string $destino, string $texto, string $status): void
{
    if (!tralla_notificagl_ativa() || $canal === 'log') {
        return;
    }
    if ($canal === 'whatsapp' && str_starts_with($destino, 'grupo:')) {
        $canal = 'grupo';
    }
    $st = ['sent' => 'enviado', 'queued' => 'na_fila', 'failed' => 'falhou'][$status] ?? 'enviado';
    \GlpiPlugin\Notificagl\Central::registrar('tralla', $aviso, $canal, $destino, $texto, $st);
}
