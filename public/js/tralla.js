/**
 * [URE] Tralla — Kanban e modal de card.
 * Sem dependências externas; usa a API JSON do plugin.
 */
(function () {
    'use strict';

    var bootstrapEl = document.getElementById('tralla-bootstrap');
    var root = document.getElementById('tralla-kanban');
    var boardModal = document.getElementById('tralla-board-create');
    if (boardModal) {
        // Preventiva: o quadro é de um mês específico.
        var periodField = boardModal.querySelector('[data-period-field]');
        var syncPeriod = function () {
            var chosen = boardModal.querySelector('input[name="type"]:checked');
            var show = !!chosen && chosen.value === 'preventiva';
            if (periodField) {
                periodField.hidden = !show;
                periodField.querySelector('input').required = show;
            }
        };
        boardModal.addEventListener('change', function (event) {
            if (event.target && event.target.name === 'type') { syncPeriod(); }
        });
        syncPeriod();
    }
    var organizer = document.querySelector('[data-board-organizer]');
    var categoryEditor = document.querySelector('[data-category-editor]');

    // Contatos das entidades: exemplo do campo conforme o tipo e busca na lista.
    var contactType = document.querySelector('[data-contact-type]');
    if (contactType) {
        var contactValue = document.querySelector('[data-contact-value]');
        contactType.addEventListener('change', function () {
            contactValue.placeholder = contactType.value === 'whatsapp' ? '(17) 99123-4567' : 'nome@exemplo.gov.br';
        });
    }
    var contactFilter = document.querySelector('[data-contact-filter]');
    if (contactFilter) {
        contactFilter.addEventListener('input', function () {
            var term = contactFilter.value.trim().toLowerCase();
            document.querySelectorAll('[data-contact-row]').forEach(function (row) {
                row.hidden = term !== '' && row.textContent.toLowerCase().indexOf(term) === -1;
            });
        });
    }

    // Configurações em guias. O formulário principal continua inteiro: salvar grava todas as guias.
    var configTabs = document.querySelector('[data-config-tabs]');
    if (configTabs) {
        var configPanels = Array.prototype.slice.call(document.querySelectorAll('[data-config-tab]'));
        var configForm = document.querySelector('.tralla-config-grid');
        var configTabButtons = Array.prototype.slice.call(configTabs.querySelectorAll('[data-config-tab-button]'));
        var showConfigTab = function (tab) {
            configPanels.forEach(function (panel) {
                panel.hidden = panel.getAttribute('data-config-tab') !== tab;
            });
            configTabButtons.forEach(function (button) {
                var active = button.getAttribute('data-config-tab-button') === tab;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            // Sem nenhuma seção do formulário nesta guia, o botão Salvar também some.
            configForm.hidden = !configForm.querySelector('[data-config-tab]:not([hidden])');
            try { window.sessionStorage.setItem('tralla-config-tab', tab); } catch (error) { /* só conveniência */ }
        };
        var initialConfigTab = '';
        var configHashTarget = window.location.hash.length > 1 ? document.getElementById(window.location.hash.slice(1)) : null;
        if (configHashTarget && configHashTarget.closest('[data-config-tab]')) {
            initialConfigTab = configHashTarget.closest('[data-config-tab]').getAttribute('data-config-tab');
        } else {
            try { initialConfigTab = window.sessionStorage.getItem('tralla-config-tab') || ''; } catch (error) { initialConfigTab = ''; }
        }
        if (!configTabs.querySelector('[data-config-tab-button="' + initialConfigTab + '"]')) {
            initialConfigTab = configTabButtons[0].getAttribute('data-config-tab-button');
        }
        configTabs.hidden = false;
        document.documentElement.classList.add('tralla-config-tabbed');
        showConfigTab(initialConfigTab);
        configTabs.addEventListener('click', function (event) {
            var button = event.target.closest('[data-config-tab-button]');
            if (button) {
                showConfigTab(button.getAttribute('data-config-tab-button'));
            }
        });
    }

    // Configurações: edição das categorias; só vale depois de "Salvar categorias".
    if (categoryEditor) {
        var nextCategoryIndex = categoryEditor.querySelectorAll('[data-category-block]').length;
        var categorySubRow = function (index) {
            var row = document.createElement('div');
            row.className = 'tralla-category-sub';
            row.setAttribute('data-category-sub', '');
            row.innerHTML = '<input type="text" name="categories[' + index + '][subs][]" maxlength="150" placeholder="Subcategoria" aria-label="Subcategoria">'
                + '<button type="button" class="tralla-icon-btn" data-category-sub-remove title="Remover subcategoria" aria-label="Remover subcategoria"><i class="ti ti-x"></i></button>';
            return row;
        };
        categoryEditor.addEventListener('click', function (event) {
            var button = event.target.closest('button');
            if (!button) {
                return;
            }
            var block = button.closest('[data-category-block]');
            if (button.hasAttribute('data-category-add')) {
                var index = nextCategoryIndex++;
                var created = document.createElement('div');
                created.className = 'tralla-category-block';
                created.setAttribute('data-category-block', '');
                created.setAttribute('data-category-index', String(index));
                created.innerHTML = '<div class="tralla-category-head">'
                    + '<input type="text" name="categories[' + index + '][name]" maxlength="100" required placeholder="Nome da categoria" aria-label="Nome da categoria">'
                    + '<button type="button" class="tralla-icon-btn" data-category-remove title="Remover categoria" aria-label="Remover categoria"><i class="ti ti-trash"></i></button>'
                    + '</div><div class="tralla-category-subs" data-category-subs></div>'
                    + '<button type="button" class="tralla-btn tralla-btn-ghost tralla-category-sub-add" data-category-sub-add><i class="ti ti-plus"></i> Adicionar subcategoria</button>';
                created.querySelector('[data-category-subs]').appendChild(categorySubRow(index));
                categoryEditor.querySelector('[data-category-list]').appendChild(created);
                created.querySelector('input').focus();
            } else if (button.hasAttribute('data-category-remove')) {
                block.remove();
            } else if (button.hasAttribute('data-category-sub-add')) {
                var added = categorySubRow(block.getAttribute('data-category-index'));
                block.querySelector('[data-category-subs]').appendChild(added);
                added.querySelector('input').focus();
            } else if (button.hasAttribute('data-category-sub-remove')) {
                button.closest('[data-category-sub]').remove();
            }
        });
    }

    // Quadro ocupa exatamente o espaço visível: sem barra de rolagem da página (só a do quadro).
    if (root) {
        var fitBoard = function () {
            if (window.innerWidth <= 900) {
                document.documentElement.classList.remove('tralla-board-fit');
                root.style.height = root.style.width = root.style.marginRight = '';
                return;
            }
            document.documentElement.classList.add('tralla-board-fit');
            var rect = root.getBoundingClientRect();
            var top = rect.top + window.scrollY;
            var left = rect.left + window.scrollX;
            root.style.height = Math.max(320, window.innerHeight - top) + 'px';
            root.style.width = Math.max(320, document.documentElement.clientWidth - left) + 'px';
            root.style.marginRight = '0';
        };
        fitBoard();
        window.addEventListener('resize', fitBoard);
        window.addEventListener('load', fitBoard);
    }

    if (organizer) {
        var draggedBoard = null;
        var placeholder = document.createElement('div');
        placeholder.className = 'tralla-board-drop-placeholder';
        placeholder.setAttribute('aria-hidden', 'true');

        function dropzoneFor(target) {
            var group = target.closest('[data-group-id]');
            return group ? group.querySelector('[data-board-dropzone]') : null;
        }

        async function organize(action, data) {
            var body = new FormData();
            body.set('action', 'board_group_' + action);
            body.set('_glpi_csrf_token', organizer.dataset.csrfToken || '');
            Object.keys(data || {}).forEach(function (key) { body.set(key, String(data[key])); });
            var response = await fetch(organizer.dataset.ajaxUrl, {
                method: 'POST', body: body, credentials: 'same-origin',
                headers: { 'X-Requested-With': 'XMLHttpRequest' }
            });
            var result;
            try { result = await response.json(); } catch (error) { throw new Error('Resposta inválida do servidor.'); }
            if (!response.ok || !result.ok) { throw new Error(result.error || 'Não foi possível salvar a organização.'); }
            window.location.reload();
        }

        var createGroup = organizer.querySelector('[data-board-group-create]');
        var groupFocus = document.querySelector('[data-group-create-focus]');
        if (groupFocus) {
            groupFocus.addEventListener('click', function () {
                createGroup.hidden = !createGroup.hidden;
                groupFocus.setAttribute('aria-expanded', createGroup.hidden ? 'false' : 'true');
                if (!createGroup.hidden) {
                    createGroup.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'end' });
                    createGroup.querySelector('[name="name"]').focus();
                } else {
                    groupFocus.focus();
                }
            });
        }
        createGroup.addEventListener('submit', function (event) {
            event.preventDefault();
            var name = createGroup.querySelector('[name="name"]').value.trim();
            if (!name) { return; }
            organize('create', { name: name }).catch(function (error) { alert(error.message); });
        });

        organizer.addEventListener('click', function (event) {
            var button = event.target.closest('[data-group-action]');
            if (!button) { return; }
            var action = button.dataset.groupAction;
            var data = { group_id: button.dataset.groupId };
            if (action === 'rename') {
                var name = window.prompt('Novo nome do grupo:', button.dataset.groupName);
                if (name === null) { return; }
                data.name = name.trim();
                if (!data.name) { return; }
            } else if (action === 'delete') {
                if (!window.confirm('Excluir o grupo "' + button.dataset.groupName + '"? Os quadros voltarão para Sem grupo.')) { return; }
            } else if (action === 'shift') {
                data.direction = button.dataset.direction;
            }
            organize(action, data).catch(function (error) { alert(error.message); });
        });

        organizer.addEventListener('dragstart', function (event) {
            var tile = event.target.closest('[data-board-id]');
            if (!tile) { return; }
            draggedBoard = tile;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', tile.dataset.boardId);
            event.dataTransfer.setDragImage(tile, 24, 24);
            requestAnimationFrame(function () { tile.classList.add('is-dragging'); });
            var ungrouped = organizer.querySelector('.is-empty-ungrouped');
            if (ungrouped) { ungrouped.classList.add('is-peek'); }
        });

        organizer.addEventListener('dragover', function (event) {
            if (!draggedBoard) { return; }
            var zone = dropzoneFor(event.target);
            if (!zone) { return; }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            organizer.querySelectorAll('.is-drop-target').forEach(function (group) { group.classList.remove('is-drop-target'); });
            zone.closest('[data-group-id]').classList.add('is-drop-target');
            var next = event.target.closest('[data-board-id]');
            if (next && next.parentElement === zone) {
                if (event.clientY < next.getBoundingClientRect().top + next.offsetHeight / 2) {
                    zone.insertBefore(placeholder, next);
                } else {
                    next.after(placeholder);
                }
            } else if (event.target !== placeholder) {
                zone.append(placeholder);
            }
        });

        organizer.addEventListener('drop', function (event) {
            if (!draggedBoard) { return; }
            var zone = dropzoneFor(event.target);
            if (!zone) { return; }
            event.preventDefault();
            var next = placeholder.nextElementSibling;
            while (next && !next.matches('[data-board-id]')) { next = next.nextElementSibling; }
            var data = {
                board_id: draggedBoard.dataset.boardId,
                group_id: zone.closest('[data-group-id]').dataset.groupId,
                before_board_id: next ? next.dataset.boardId : 0
            };
            placeholder.remove();
            draggedBoard.classList.remove('is-dragging');
            draggedBoard = null;
            organize('move', data).catch(function (error) { alert(error.message); });
        });

        organizer.addEventListener('dragend', function () {
            placeholder.remove();
            organizer.querySelectorAll('.is-drop-target').forEach(function (group) { group.classList.remove('is-drop-target'); });
            if (draggedBoard) { draggedBoard.classList.remove('is-dragging'); }
            draggedBoard = null;
            organizer.querySelectorAll('.is-empty-ungrouped.is-peek').forEach(function (group) {
                if (!group.querySelector('[data-board-id]')) { group.classList.remove('is-peek'); }
            });
        });
    }
    var themeSelect = document.querySelector('[data-tralla-theme-select]');
    var themePreview = document.querySelector('[data-tralla-theme-preview]');

    if (themeSelect && themePreview) {
        themeSelect.addEventListener('change', function () {
            themePreview.className = 'tralla-board-create-theme-swatch tralla-edit-theme-preview tr-bg-' + themeSelect.value;
        });
    }

    /**
     * Closes a modal only when the pointer press starts on its backdrop.
     * A text selection can start inside the dialog and end on the backdrop,
     * which makes the resulting click target the backdrop; that must not close it.
     * Every custom modal must bind this helper to its backdrop. showModal() already does.
     */
    function bindBackdropDismiss(backdrop, close) {
        if (!backdrop) {
            return;
        }

        var pressedOnBackdrop = false;

        backdrop.addEventListener('pointerdown', function (event) {
            pressedOnBackdrop = event.target === backdrop;
        });

        backdrop.addEventListener('click', function (event) {
            var shouldClose = pressedOnBackdrop && event.target === backdrop;
            pressedOnBackdrop = false;

            if (shouldClose) {
                close();
            }
        });
    }

    function closeBoardModal() {
        if (!boardModal) {
            return;
        }
        boardModal.hidden = true;
        boardModal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('tralla-modal-open');
    }

    function openBoardModal() {
        if (!boardModal) {
            return;
        }
        boardModal.hidden = false;
        boardModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('tralla-modal-open');
        var target = boardModal.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
        if (target) {
            target.focus();
        }
    }

    if (boardModal) {
        bindBackdropDismiss(boardModal, closeBoardModal);

        document.addEventListener('click', function (event) {
            if (event.target.closest('[data-tralla-modal="tralla-board-create"]')) {
                event.preventDefault();
                openBoardModal();
                return;
            }
            if (event.target.closest('[data-tralla-close="tralla-board-create"]')) {
                event.preventDefault();
                closeBoardModal();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !boardModal.hidden) {
                closeBoardModal();
            }
        });
    }

    /* ------------------------------------------------------- dialogs */

    var activePluginDialog = null;

    function dialogEscape(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function openPluginDialog(config) {
        config = config || {};

        return new Promise(function (resolve) {
            if (activePluginDialog) {
                activePluginDialog.cancel();
            }

            var mode = config.mode === 'prompt' ? 'prompt' : (config.mode === 'info' ? 'info' : 'confirm');
            var tone = config.tone === 'danger' ? 'danger' : 'primary';
            var icon = config.icon || (tone === 'danger' ? 'ti-alert-triangle' : 'ti-info-circle');
            var title = config.title || 'Confirmar';
            var message = config.message || '';
            var confirmLabel = config.confirmLabel || 'Confirmar';
            var cancelLabel = config.cancelLabel || 'Cancelar';
            var uid = 'tralla-dialog-' + Date.now();
            var previousFocus = document.activeElement;
            var fieldHtml = '';

            if (mode === 'prompt') {
                var label = config.label || '';
                var maxlength = Number(config.maxlength || 255);
                var value = config.value === null || config.value === undefined ? '' : String(config.value);
                var labelHtml = label
                    ? '<label for="' + uid + '-input">' + dialogEscape(label) + '</label>'
                    : '';
                if (config.multiline) {
                    fieldHtml = '<div class="tralla-dialog-field">' + labelHtml
                        + '<textarea id="' + uid + '-input" rows="3" maxlength="' + maxlength + '" placeholder="'
                        + dialogEscape(config.placeholder || '') + '">' + dialogEscape(value) + '</textarea></div>';
                } else {
                    fieldHtml = '<div class="tralla-dialog-field">' + labelHtml
                        + '<input id="' + uid + '-input" type="text" maxlength="' + maxlength + '" value="'
                        + dialogEscape(value) + '" placeholder="' + dialogEscape(config.placeholder || '') + '"></div>';
                }
            }

            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-backdrop></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-' + tone + '" role="alertdialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title" aria-describedby="' + uid + '-message">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ' + dialogEscape(icon) + '"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">' + dialogEscape(title) + '</h2>'
                + '<p class="tralla-dialog-message" id="' + uid + '-message">' + dialogEscape(message) + '</p>'
                + '</div></div>'
                + fieldHtml
                + (mode === 'info' ? (config.detailsHtml || '') : '')
                + '<p class="tralla-dialog-error" hidden></p>'
                + '<div class="tralla-dialog-actions">'
                + (mode === 'info' ? '' : '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>' + dialogEscape(cancelLabel) + '</button>')
                + '<button type="button" class="tralla-btn ' + (tone === 'danger' ? 'tralla-btn-danger' : 'tralla-btn-primary') + '" data-dialog-confirm>'
                + dialogEscape(confirmLabel) + '</button>'
                + '</div></div>';

            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');

            var inputEl = layer.querySelector('input, textarea');
            var errorEl = layer.querySelector('.tralla-dialog-error');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var closed = false;

            function focusables() {
                return Array.prototype.slice.call(layer.querySelectorAll('button, input, textarea, select, a[href]'))
                    .filter(function (element) {
                        return !element.disabled && element.offsetParent !== null;
                    });
            }

            function finish(result) {
                if (closed) {
                    return;
                }
                closed = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                activePluginDialog = null;
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) {
                    previousFocus.focus();
                }
                resolve(result);
            }

            function cancel() {
                finish(mode === 'prompt' ? null : false);
            }

            bindBackdropDismiss(layer.querySelector('[data-dialog-backdrop]'), cancel);

            function submit() {
                if (mode === 'prompt') {
                    var text = inputEl ? inputEl.value.trim() : '';
                    if (config.required && !text) {
                        if (errorEl) {
                            errorEl.hidden = false;
                            errorEl.textContent = config.requiredMessage || 'Preencha este campo.';
                        }
                        if (inputEl) {
                            inputEl.focus();
                        }
                        return;
                    }
                    finish(text);
                    return;
                }
                finish(true);
            }

            function onKeydown(event) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    cancel();
                    return;
                }
                if (event.key === 'Tab') {
                    var items = focusables();
                    if (!items.length) {
                        return;
                    }
                    var first = items[0];
                    var last = items[items.length - 1];
                    if (event.shiftKey && document.activeElement === first) {
                        event.preventDefault();
                        last.focus();
                    } else if (!event.shiftKey && document.activeElement === last) {
                        event.preventDefault();
                        first.focus();
                    }
                    return;
                }
                if (event.key === 'Enter') {
                    if (inputEl && inputEl.tagName === 'TEXTAREA' && !event.ctrlKey && !event.metaKey) {
                        return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    submit();
                }
            }

            layer.addEventListener('click', function (event) {
                if (event.target.closest('[data-dialog-confirm]')) {
                    submit();
                    return;
                }
                if (event.target.closest('[data-dialog-cancel]')) {
                    cancel();
                }
            });

            activePluginDialog = { cancel: cancel };
            document.addEventListener('keydown', onKeydown, true);

            window.setTimeout(function () {
                if (inputEl) {
                    inputEl.focus();
                    if (inputEl.tagName === 'INPUT' && config.select !== false) {
                        inputEl.select();
                    }
                } else if (confirmEl) {
                    confirmEl.focus();
                }
            }, 30);
        });
    }

    function confirmDialog(options) {
        return openPluginDialog(Object.assign({ mode: 'confirm' }, options || {}))
            .then(function (confirmed) {
                return confirmed === true;
            });
    }

    function promptDialog(options) {
        return openPluginDialog(Object.assign({ mode: 'prompt' }, options || {}));
    }

    document.addEventListener('click', function (event) {
        var trigger = event.target.closest('[data-tralla-confirm]');
        if (!trigger) {
            return;
        }
        if (trigger.dataset.trallaConfirmBypass === '1') {
            delete trigger.dataset.trallaConfirmBypass;
            return;
        }
        event.preventDefault();
        confirmDialog({
            title: trigger.dataset.trallaConfirmTitle || 'Confirmar ação',
            message: trigger.dataset.trallaConfirm || '',
            tone: trigger.dataset.trallaConfirmTone === 'danger' ? 'danger' : 'primary',
            confirmLabel: trigger.dataset.trallaConfirmLabel || 'Confirmar',
            icon: trigger.dataset.trallaConfirmIcon || 'ti-alert-triangle'
        }).then(function (confirmed) {
            if (!confirmed) {
                return;
            }
            if (trigger.form && typeof trigger.form.requestSubmit === 'function') {
                trigger.form.requestSubmit(trigger);
                return;
            }
            trigger.dataset.trallaConfirmBypass = '1';
            trigger.click();
        });
    }, true);

    /* Perfil do responsável, disponível na página inicial e no detalhe do card. */
    var profileLayer = null;
    var profilePreviousFocus = null;
    var profileRequest = 0;
    /** Fecha o card aberto por cima do perfil; null quando não há nenhum. */
    var closeProfileCard = null;

    function closeUserProfile() {
        if (!profileLayer) { return; }
        profileLayer.remove();
        profileLayer = null;
        closeProfileCard = null;
        if ((!boardModal || boardModal.hidden)
            && !(document.getElementById('tralla-modal-root') || {}).innerHTML) {
            document.body.classList.remove('tralla-modal-open');
        }
        if (profilePreviousFocus && document.contains(profilePreviousFocus)) {
            profilePreviousFocus.focus();
        }
        profilePreviousFocus = null;
    }

    /**
     * Abre o card por cima do perfil, no modo embed do quadro (serve para qualquer quadro, dentro ou fora do kanban).
     * onClose roda quando o card fecha.
     */
    function openProfileCard(layer, link, onClose) {
        if (closeProfileCard) { return; }
        var holder = document.createElement('div');
        holder.className = 'tralla-profile-card';
        holder.innerHTML = '<span class="tralla-profile-card-loading" role="status">Abrindo o card…</span>';
        var frame = document.createElement('iframe');
        frame.title = 'Card';
        frame.src = link.href + '&embed=1';
        holder.appendChild(frame);
        var close = function () {
            if (closeProfileCard !== close) { return; }
            closeProfileCard = null;
            window.removeEventListener('message', onMessage);
            holder.hidden = true;
            // Um salvamento do card pode ainda estar a caminho.
            window.setTimeout(function () { holder.remove(); }, 3000);
            if (!document.contains(layer)) { return; }
            link.focus();
            window.setTimeout(onClose, 400);
        };
        var onMessage = function (event) {
            if (event.origin !== window.location.origin || event.source !== frame.contentWindow) { return; }
            var status = (event.data || {}).trallaEmbed;
            if (status === 'opened') { holder.classList.add('is-ready'); frame.focus(); }
            if (status === 'closed') { close(); }
        };
        frame.addEventListener('load', function () {
            var page = null;
            try { page = frame.contentDocument; } catch (error) { /* página de fora */ }
            if (!page || !page.body || !page.body.classList.contains('tralla-embed')) {
                // Sessão vencida ou card sem acesso: mostra a página inteira em outra aba.
                close();
                window.open(link.href, '_blank', 'noopener');
                return;
            }
            // Links de dentro do card (assinatura, chamado) saem do quadro embutido.
            var base = page.createElement('base');
            base.target = '_top';
            page.head.appendChild(base);
            page.body.classList.add('is-in-profile');
        });
        window.addEventListener('message', onMessage);
        closeProfileCard = close;
        layer.appendChild(holder);
    }

    /** Cards de uma etapa no perfil do técnico; cada linha abre o card por cima (Ctrl+clique: outra aba). */
    function userCardsHtml(cards, step, kanbanUrl) {
        var late = cards.filter(function (card) { return card.late; }).length;
        var html = '<header class="' + step[2] + '"><strong>' + dialogEscape(step[1]) + '</strong><span>'
            + cards.length + (cards.length === 1 ? ' card' : ' cards') + '</span>'
            + (late ? '<em>' + late + (step[0] === 'done' || step[0] === 'withdrawal' ? ' fora do prazo' : (late === 1 ? ' atrasado' : ' atrasados')) + '</em>' : '')
            + '</header>';
        if (!cards.length) {
            return html + '<p class="tralla-user-cards-empty"><i class="ti ti-checkbox" aria-hidden="true"></i>Nenhum card aqui.</p>';
        }
        return html + '<div class="tralla-user-cards-list">' + cards.map(function (card) {
            var state = card.late ? 'is-late' : (/^Paus/.test(card.tag) ? 'is-pause' : (card.tag ? 'is-ok' : ''));
            return '<a class="' + state + '" title="Abrir o card" href="'
                + dialogEscape(kanbanUrl + '?boards_id=' + Number(card.board) + '&card=' + Number(card.id)) + '">'
                + '<span class="tralla-user-cards-code"><b>#' + dialogEscape(String(card.code).replace(/^#/, '')) + '</b>'
                + (card.priority ? '<span class="tralla-card-badge tralla-priority-badge is-' + dialogEscape(card.priority.toLowerCase()) + '">'
                    + dialogEscape(card.priority) + '</span>' : '') + '</span>'
                + '<span class="tralla-user-cards-main"><strong>' + dialogEscape(card.name) + '</strong><small>' + dialogEscape(card.about) + '</small>'
                + '<span class="tralla-user-cards-dates">' + (card.dates || []).map(function (item) {
                    return '<span>' + dialogEscape(item[0]) + ' <b>' + dialogEscape(item[1]) + '</b></span>';
                }).join('') + '</span></span>'
                + '<span class="tralla-user-cards-side">' + (card.tag ? '<em>' + dialogEscape(card.tag) + '</em>' : '')
                + (card.time ? '<small>' + dialogEscape(card.time) + '</small>' : '') + '</span>'
                + '<i class="ti ti-chevron-right" aria-hidden="true"></i></a>';
        }).join('') + '</div>';
    }

    async function openUserProfile(trigger) {
        var usersId = Number(trigger.dataset.userProfile || 0);
        if (!usersId) { return; }
        var dash = document.querySelector('[data-user-profile-ajax]');
        var bootstrap = document.getElementById('tralla-bootstrap');
        var config = bootstrap ? JSON.parse(bootstrap.textContent || '{}') : {};
        var ajaxUrl = dash ? dash.dataset.userProfileAjax : (config.urls || {}).ajax;
        var csrf = dash ? dash.dataset.userProfileCsrf : config.csrf;
        if (!ajaxUrl) { return; }
        var requestId = ++profileRequest;
        profilePreviousFocus = trigger;
        var body = new FormData();
        body.set('action', 'user_profile');
        body.set('users_id', String(usersId));
        body.set('_glpi_csrf_token', csrf || '');
        var period = trigger.closest('[data-dash-current]');
        if (period) { body.set('month', period.dataset.dashCurrent); }
        try {
            var response = await fetch(ajaxUrl, { method: 'POST', body: body, credentials: 'same-origin' });
            var result = await response.json();
            if (!response.ok || !result.ok) {
                throw new Error(result.error || 'Não foi possível abrir o perfil.');
            }
            if (requestId !== profileRequest) { return; }
            closeUserProfile();
            profilePreviousFocus = trigger;
            var user = result.user;
            var stats = user.stats || {};
            var stage = trigger.dataset.userStage || '';
            var photo = user.picture_url
                ? '<img src="' + dialogEscape(user.picture_url) + '" alt="Foto de ' + dialogEscape(user.name) + '">'
                : '<span>' + dialogEscape(String(user.name || '?').charAt(0).toUpperCase()) + '</span>';
            var steps = [
                ['pending', 'Pendente', 'is-pending'],
                ['in_progress', 'Em andamento', 'is-progress'],
                ['withdrawal', 'Retirada', 'is-withdrawal'],
                ['done', 'Concluído', 'is-done']
            ];
            profileLayer = document.createElement('div');
            profileLayer.className = 'tralla-user-profile-layer';
            profileLayer.innerHTML = '<div class="tralla-modal-backdrop" data-user-profile-backdrop></div>'
                + '<section class="tralla-user-profile tralla-modal" role="dialog" aria-modal="true" aria-label="Informações de '
                + dialogEscape(user.name) + '">'
                + '<button type="button" class="tralla-icon-btn tralla-user-profile-close" data-user-profile-close aria-label="Fechar"><i class="ti ti-x"></i></button>'
                + '<div class="tralla-user-profile-head"><button type="button" class="tralla-user-profile-photo" data-user-photo-expand aria-label="Ampliar foto">'
                + photo + '</button><div><h2>' + dialogEscape(user.name) + '</h2>'
                + (user.email ? '<p>' + dialogEscape(user.email) + '</p>' : '')
                + '<small>Usuário GLPI #' + Number(user.id) + '</small></div></div>'
                + '<div class="tralla-user-profile-title"><h3 title="Quadros de manutenção aos quais você tem acesso">Manutenções</h3>'
                + (period ? '<span><i class="ti ti-calendar" aria-hidden="true"></i>' + dialogEscape(period.dataset.dashLabel) + '</span>' : '') + '</div>'
                + '<div class="tralla-user-profile-stats" data-user-prio-toggle title="Clique para ver os cards; 2 vezes para ver as prioridades">' + steps.map(function (step) {
                    return '<button type="button" data-user-list="' + step[0] + '" class="' + step[2] + '" aria-pressed="false"><span>'
                        + step[1] + '</span><strong>' + Number(stats[step[0]] || 0) + '</strong></button>';
                }).join('') + '</div>'
                + '<div class="tralla-user-cards" data-user-cards hidden></div>'
                + '<div class="tralla-user-profile-prio" data-user-prio hidden><h3>Chamados por prioridade</h3><div class="tralla-user-profile-prio-grid">'
                + ['P1', 'P2', 'P3', 'P4', 'P5'].filter(function (priority) {
                    // A P5 só vem do servidor com um período de inventário aberto.
                    return Object.prototype.hasOwnProperty.call(user.priorities || {}, priority);
                }).map(function (priority) {
                    return '<div><span class="tralla-card-badge tralla-priority-badge is-' + priority.toLowerCase() + '">' + priority + '</span>'
                        + '<strong>' + Number((user.priorities || {})[priority] || 0) + '</strong></div>';
                }).join('') + '</div></div></section>';
            document.body.appendChild(profileLayer);
            document.body.classList.add('tralla-modal-open');
            bindBackdropDismiss(profileLayer.querySelector('[data-user-profile-backdrop]'), closeUserProfile);
            profileLayer.querySelector('[data-user-profile-close]').focus();
            var kanbanUrl = String(ajaxUrl).replace(/ajax\.php.*$/, 'kanban.php');
            var layer = profileLayer;
            var showCards = function (key) {
                var step = steps.filter(function (item) { return item[0] === key; })[0];
                if (!step) { return; }
                layer.querySelectorAll('[data-user-list]').forEach(function (button) {
                    var active = button.dataset.userList === key;
                    button.classList.toggle('is-selected', active);
                    button.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
                layer.querySelector('.tralla-user-profile').classList.add('has-cards');
                var box = layer.querySelector('[data-user-cards]');
                box.hidden = false;
                box.innerHTML = userCardsHtml((user.cards || {})[key] || [], step, kanbanUrl);
            };
            layer.querySelectorAll('[data-user-list]').forEach(function (button) {
                button.addEventListener('click', function () { showCards(button.dataset.userList); });
            });
            // Depois de mexer no card, as contagens e a lista são buscadas de novo.
            var reload = async function () {
                try {
                    var fresh = await (await fetch(ajaxUrl, { method: 'POST', body: body, credentials: 'same-origin' })).json();
                    if (!fresh.ok || layer !== profileLayer) { return; }
                    user.cards = fresh.user.cards;
                    layer.querySelectorAll('[data-user-list]').forEach(function (button) {
                        button.querySelector('strong').textContent = Number((fresh.user.stats || {})[button.dataset.userList] || 0);
                    });
                    var list = layer.querySelector('.tralla-user-cards-list');
                    var scroll = list ? list.scrollTop : 0;
                    var selected = layer.querySelector('[data-user-list].is-selected');
                    if (selected) { showCards(selected.dataset.userList); }
                    list = layer.querySelector('.tralla-user-cards-list');
                    if (list) { list.scrollTop = scroll; }
                } catch (error) { /* a lista anterior continua na tela */ }
            };
            layer.querySelector('[data-user-cards]').addEventListener('click', function (event) {
                var link = event.target.closest('a[href]');
                if (!link || event.ctrlKey || event.metaKey || event.shiftKey) { return; }
                event.preventDefault();
                openProfileCard(layer, link, reload);
            });
            showCards(stage);
        } catch (error) {
            window.alert(error.message || 'Não foi possível abrir o perfil.');
        }
    }

    /* Resumo por escola: lista das escolas e, ao escolher uma, tudo dela. */
    async function openSchools(trigger) {
        var config = JSON.parse((document.getElementById('tralla-bootstrap') || {}).textContent || '{}');
        var ajaxUrl = (config.urls || {}).ajax;
        if (!ajaxUrl) { return; }
        var kanbanUrl = String(ajaxUrl).replace(/ajax\.php.*$/, 'kanban.php');
        var steps = [
            ['open', 'Em aberto', 'is-progress'],
            ['paused', 'Pausado', 'is-pending'],
            ['withdrawal', 'Retirada', 'is-withdrawal'],
            ['done', 'Concluído', 'is-done']
        ];
        var request = 0;
        var schools = [];
        var query = '';

        async function load(action, fields) {
            var body = new FormData();
            body.set('action', action);
            body.set('_glpi_csrf_token', config.csrf || '');
            Object.keys(fields || {}).forEach(function (key) { body.set(key, String(fields[key])); });
            var result = await (await fetch(ajaxUrl, { method: 'POST', body: body, credentials: 'same-origin' })).json();
            if (!result.ok) { throw new Error(result.error || 'Não foi possível carregar as escolas.'); }
            return result.data;
        }
        function plain(text) {
            return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        }

        try {
            schools = await load('schools');
        } catch (error) {
            window.alert(error.message);
            return;
        }
        closeUserProfile();
        profilePreviousFocus = trigger;
        var layer = document.createElement('div');
        profileLayer = layer;
        layer.className = 'tralla-user-profile-layer';
        layer.innerHTML = '<div class="tralla-modal-backdrop" data-user-profile-backdrop></div>'
            + '<section class="tralla-user-profile tralla-modal has-cards tralla-school" role="dialog" aria-modal="true" aria-label="Escolas">'
            + '<button type="button" class="tralla-icon-btn tralla-user-profile-close" data-user-profile-close aria-label="Fechar"><i class="ti ti-x"></i></button>'
            + '<div class="tralla-school-body"></div></section>';
        document.body.appendChild(layer);
        document.body.classList.add('tralla-modal-open');
        bindBackdropDismiss(layer.querySelector('[data-user-profile-backdrop]'), closeUserProfile);
        var box = layer.querySelector('.tralla-school-body');

        function rowsHtml() {
            var found = schools.filter(function (school) { return plain(school.name).indexOf(plain(query)) !== -1; });
            if (!found.length) { return '<p class="tralla-user-cards-empty">Nenhuma escola encontrada.</p>'; }
            return found.map(function (school) {
                return '<button type="button" data-school="' + Number(school.id) + '"><strong>' + dialogEscape(school.name) + '</strong>'
                    + steps.map(function (step) {
                        var total = Number(school[step[0]] || 0);
                        return '<span class="' + (total ? step[2] : 'is-zero') + '" title="' + step[1] + '">' + total + '</span>';
                    }).join('') + '</button>';
            }).join('');
        }
        function showSchools() {
            request++;
            box.innerHTML = '<h2>Escolas</h2><p class="tralla-school-hint">Escolha uma escola para ver tudo dela.</p>'
                + '<input type="search" class="tralla-school-search" placeholder="Procurar escola..." aria-label="Procurar escola" autocomplete="off">'
                + '<div class="tralla-school-head" aria-hidden="true"><span>Escola</span>' + steps.map(function (step) {
                    return '<span>' + step[1] + '</span>';
                }).join('') + '</div><div class="tralla-school-rows">' + rowsHtml() + '</div>';
            var search = box.querySelector('input');
            search.value = query;
            search.focus();
            search.addEventListener('input', function () {
                query = search.value.trim();
                box.querySelector('.tralla-school-rows').innerHTML = rowsHtml();
            });
        }
        function chips(title, items, empty) {
            return '<div class="tralla-school-chips"><h3>' + title + '</h3><div>' + (items.length ? items.map(function (item) {
                return '<span>' + dialogEscape(item[0]) + ' <b>' + Number(item[1]) + '</b></span>';
            }).join('') : '<small>' + empty + '</small>') + '</div></div>';
        }
        async function showSchool(id, selected) {
            var requestId = ++request;
            box.classList.add('is-loading');
            try {
                var school = await load('school_summary', { entities_id: id });
                if (requestId !== request || layer !== profileLayer) { return; }
                var total = steps.reduce(function (sum, step) { return sum + school.cards[step[0]].length; }, 0);
                box.innerHTML = '<div class="tralla-school-title"><button type="button" class="tralla-icon-btn" data-schools-back aria-label="Voltar às escolas" title="Voltar às escolas">'
                    + '<i class="ti ti-arrow-left" aria-hidden="true"></i></button><div><h2>' + dialogEscape(school.name) + '</h2>'
                    + '<p class="tralla-school-hint">' + total + (total === 1 ? ' card' : ' cards') + ' desde o início · '
                    + Number(school.machines) + (Number(school.machines) === 1 ? ' máquina' : ' máquinas') + '</p></div></div>'
                    + '<div class="tralla-user-profile-stats">' + steps.map(function (step) {
                        return '<button type="button" data-user-list="' + step[0] + '" class="' + step[2] + '" aria-pressed="false"><span>'
                            + step[1] + '</span><strong>' + school.cards[step[0]].length + '</strong></button>';
                    }).join('') + '</div>'
                    + '<div class="tralla-school-tops">' + chips('Chamados mais comuns', school.problems, 'Nenhum chamado.')
                    + chips('Máquinas por modelo', school.models, 'Nenhuma máquina.') + '</div>'
                    + '<div class="tralla-user-cards" data-user-cards></div>';
                var show = function (key) {
                    var step = steps.filter(function (item) { return item[0] === key; })[0];
                    box.querySelectorAll('[data-user-list]').forEach(function (button) {
                        button.classList.toggle('is-selected', button.dataset.userList === key);
                        button.setAttribute('aria-pressed', button.dataset.userList === key ? 'true' : 'false');
                    });
                    box.querySelector('[data-user-cards]').innerHTML = userCardsHtml(school.cards[key], step, kanbanUrl);
                };
                box.querySelectorAll('[data-user-list]').forEach(function (button) {
                    button.addEventListener('click', function () { show(button.dataset.userList); });
                });
                box.querySelector('[data-user-cards]').addEventListener('click', function (event) {
                    var link = event.target.closest('a[href]');
                    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) { return; }
                    event.preventDefault();
                    openProfileCard(layer, link, function () {
                        var current = box.querySelector('[data-user-list].is-selected');
                        if (current && requestId === request) { showSchool(id, current.dataset.userList); }
                    });
                });
                show(selected || (steps.filter(function (step) { return school.cards[step[0]].length; })[0] || steps[0])[0]);
                if (!selected) { box.querySelector('[data-schools-back]').focus(); }
            } catch (error) {
                if (requestId === request) { window.alert(error.message); }
            } finally {
                if (requestId === request) { box.classList.remove('is-loading'); }
            }
        }
        box.addEventListener('click', function (event) {
            var school = event.target.closest('[data-school]');
            if (school) { showSchool(Number(school.dataset.school)); return; }
            if (event.target.closest('[data-schools-back]')) {
                box.classList.remove('is-loading');
                showSchools();
                load('schools').then(function (fresh) {
                    schools = fresh;
                    var rows = box.querySelector('.tralla-school-rows');
                    if (rows) { rows.innerHTML = rowsHtml(); }
                }).catch(function () { /* fica a lista anterior */ });
            }
        });
        showSchools();
    }

    document.addEventListener('click', function (event) {
        var schoolsButton = event.target.closest('[data-schools]');
        if (schoolsButton) { openSchools(schoolsButton); return; }
        var trigger = event.target.closest('[data-user-profile]');
        if (trigger) {
            event.preventDefault();
            openUserProfile(trigger);
            return;
        }
        if (!profileLayer) { return; }
        if (event.target.closest('[data-user-profile-close]')) { closeUserProfile(); return; }
        var photo = event.target.closest('[data-user-photo-expand]');
        if (photo) {
            profileLayer.classList.toggle('is-photo-expanded');
            photo.setAttribute('aria-label', profileLayer.classList.contains('is-photo-expanded') ? 'Reduzir foto' : 'Ampliar foto');
        }
    });
    /** Mês do botão clicado no painel dos técnicos; no "Ver", os meses marcados, separados por vírgula. */
    function dashMonthOf(target) {
        if (!target.hasAttribute('data-dash-apply')) { return target.dataset.dashGo; }
        return Array.from(target.closest('[data-dash-months]').querySelectorAll('input:checked'))
            .map(function (input) { return input.value; }).join(',');
    }
    // Painel dos técnicos na página dos quadros: trocar o mês recarrega a página (no quadro, só a janela).
    function goToDashMonth(element, month) {
        if (!month || element.closest('.tralla-tech-layer')) { return; }
        var url = new URL(window.location.href);
        url.searchParams.set('month', month);
        window.location.assign(url.toString());
    }
    document.addEventListener('change', function (event) {
        var menu = event.target.closest('[data-dash-months]');
        if (menu) { syncDashMonths(menu); }
    });
    function syncDashMonths(menu) {
        var none = !menu.querySelector('input:checked');
        menu.querySelector('[data-dash-apply]').disabled = none;
        menu.querySelector('[data-dash-clear]').disabled = none;
    }
    document.addEventListener('click', function (event) {
        var yearButton = event.target.closest('[data-dash-year-go]');
        if (yearButton) {
            yearButton.closest('[data-dash-months]').querySelectorAll('[data-dash-year]').forEach(function (year) {
                year.hidden = year.dataset.dashYear !== yearButton.dataset.dashYearGo;
            });
        }
        var clearButton = event.target.closest('[data-dash-clear]');
        if (clearButton) {
            var picker = clearButton.closest('[data-dash-months]');
            picker.querySelectorAll('input:checked').forEach(function (input) { input.checked = false; });
            syncDashMonths(picker);
        }
        var target = event.target.closest('[data-dash-go], [data-dash-apply]');
        if (target) { goToDashMonth(target, dashMonthOf(target)); }
        // Clicar fora fecha a lista de meses.
        document.querySelectorAll('[data-dash-months][open]').forEach(function (menu) {
            if (!menu.contains(event.target)) { menu.open = false; }
        });
    });
    // Esc fecha só a lista de meses, não a janela em volta (window: roda antes do Esc da janela).
    window.addEventListener('keydown', function (event) {
        var menu = event.key === 'Escape' ? document.querySelector('[data-dash-months][open]') : null;
        if (!menu) { return; }
        event.preventDefault();
        event.stopPropagation();
        menu.open = false;
        menu.querySelector('summary').focus();
    }, true);
    // Duplo clique nos números do perfil: mostra/oculta P1–P4 do técnico.
    document.addEventListener('dblclick', function (event) {
        if (!profileLayer || !event.target.closest('[data-user-prio-toggle]')) { return; }
        var box = profileLayer.querySelector('[data-user-prio]');
        if (box) { box.hidden = !box.hidden; }
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && profileLayer) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (closeProfileCard) { closeProfileCard(); return; }
            closeUserProfile();
        }
    }, true);

    if (!bootstrapEl || !root) {
        return;
    }

    var state;
    try {
        state = JSON.parse(bootstrapEl.textContent || '{}');
    } catch (error) {
        return;
    }

    if (!state.board || !state.urls) {
        return;
    }

    var listsEl = document.getElementById('tralla-lists');
    var modalRoot = document.getElementById('tralla-modal-root');
    var toastRoot = document.getElementById('tralla-toast-root');
    var searchInput = document.getElementById('tralla-board-search');
    var searchClear = document.querySelector('[data-search-clear]');
    var searchCount = document.querySelector('[data-search-count]');
    var isMaintenance = !!state.board.is_maintenance;
    var isUpdates = !!state.board.is_updates;
    var can = state.can || state.rights || {};
    var labels = state.labels || {};
    var activeCard = null;
    var openCardRequest = 0;
    var stateSequence = 0;
    var dragCardId = null;
    var dragSource = null;
    var dragPreview = null;
    var moveInFlight = false;
    var lastFocused = null;
    var shouldRefreshBoard = false;
    var saveTimers = {};
    var machineSaveQueue = Promise.resolve();
    var inlineComposerListId = null;
    var historyFilters = {
        card_id: '', date_from: '', date_to: '', users_id: '', machine_query: '', model_id: '', history_action: ''
    };
    var historyPage = 1;
    var historyPages = 1;
    var searchQuery = '';
    // Concluídos antigos só vêm do servidor com "Todos", pesquisa ou filtro na lista.
    var isEmbed = document.body.classList.contains('tralla-embed');
    var cardsScope = isEmbed ? 'card' : 'recent';
    var showAllDone = false;
    var doneScopeTimer = null;
    var lastStateJson = JSON.stringify({
        lists: state.lists || [],
        cards: state.cards || []
    });
    var lastActivityId = Number(state.activity_cursor || 0);
    var lastVersion = String(state.version || '');
    var pollInterval = 3000;
    var pollTimer = null;
    var pollInFlight = false;
    var pendingPoll = false;
    var departingCards = {};
    var departingTimers = {};

    var palette = {
        '': '#97a0af',
        maintenance_pending: '#ff9f1a',
        maintenance_in_progress: '#0079bf',
        maintenance_paused: '#64748b',
        maintenance_approval: '#c377e0',
        maintenance_withdrawal: '#f2d600',
        maintenance_done: '#61bd4f',
        update_future: '#7c8ba7',
        update_pending: '#f59e0b',
        update_in_progress: '#0284c7',
        update_done: '#22a35a'
    };

    var addCardBlockedCategories = {
        maintenance_in_progress: true,
        maintenance_paused: true,
        maintenance_approval: true,
        maintenance_withdrawal: true,
        maintenance_done: true,
        update_in_progress: true,
        update_done: true
    };

    var statusClasses = {
        pending: 'pending',
        in_progress: 'is-in-progress',
        waiting_approval: 'approval',
        whatsapp_watch: 'approval',
        withdrawal: 'withdrawal',
        done: 'done',
        approved: 'done',
        rejected: 'danger',
        update_future: 'pending',
        update_pending: 'pending',
        update_in_progress: 'is-in-progress',
        update_done: 'done'
    };

    var escapeMap = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };

    function esc(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/[&<>"']/g, function (character) {
                return escapeMap[character];
            });
    }

    function attr(value) {
        return esc(value);
    }

    function displayCardCode(code, id) {
        return '#' + String(code || id || '').replace(/^#+/, '');
    }

    function safeColor(value, fallback) {
        var color = String(value || '');
        return /^#[0-9a-f]{6}$/i.test(color) ? color : (fallback || '#97a0af');
    }

    function formatDate(value) {
        if (!value) {
            return '—';
        }
        var normalized = String(value).replace(' ', 'T');
        var date = new Date(normalized);
        if (isNaN(date.getTime())) {
            return String(value);
        }
        try {
            return new Intl.DateTimeFormat('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'short'
            }).format(date);
        } catch (error) {
            return date.toLocaleString();
        }
    }

    function initials(name) {
        var parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
        return parts.map(function (part) {
            return part.charAt(0);
        }).join('').toUpperCase() || '?';
    }

    function avatar(name, pictureUrl) {
        return '<span class="tralla-avatar">' + esc(initials(name))
            + (pictureUrl
                ? '<img class="tralla-avatar-photo" src="' + attr(pictureUrl) + '" alt="" loading="lazy">'
                : '')
            + '</span>';
    }

    document.addEventListener('error', function (event) {
        if (event.target.classList && event.target.classList.contains('tralla-avatar-photo')) {
            event.target.remove();
        }
    }, true);

    function getCard(id) {
        var numeric = Number(id);
        return state.cards.find(function (card) {
            return Number(card.id) === numeric;
        }) || null;
    }

    function approvalKind(card) {
        if (!card || Number(card.stage) !== 2) {
            return '';
        }
        var kind = String(card.approval_kind || 'maintenance');
        return kind === 'maintenance' ? 'final' : kind;
    }

    function approvalKindClass(card) {
        var kind = approvalKind(card);
        return kind ? 'approval-' + kind : '';
    }

    function approvalKindLabel(card) {
        if (card && card.approval_kind_label) {
            return String(card.approval_kind_label);
        }
        var kind = approvalKind(card);
        if (kind === 'deletion') {
            return 'Aprovação de exclusão';
        }
        if (kind === 'edit') {
            return 'Aprovação de edição';
        }
        if (kind === 'split') {
            return 'Aprovação de separação';
        }
        if (kind === 'call_release') {
            return 'Liberação de chamado';
        }
        if (kind === 'pause') {
            return 'Aprovação de pausa';
        }
        if (kind === 'resume') {
            return 'Aprovação para despausar';
        }
        if (kind === 'transfer') {
            return 'Aprovação de transferência';
        }
        if (kind === 'takeover') {
            return 'Aprovação para pegar card';
        }
        return 'Aprovação de finalização';
    }

    function machineDisplayTitle(machine, sequence) {
        var model = String((machine && machine.model_name) || '').trim();
        if (model !== '') {
            // Número fixo da máquina; a posição na lista só vale se ele não vier preenchido.
            var number = Number(machine.machine_number) || sequence;
            return model + (number ? ' #' + number : '');
        }

        return 'Máquina #' + Number((machine && machine.id) || 0);
    }

    function scheduleDepartingCard(card, outcome) {
        if (!card || !card.id) {
            return;
        }
        var id = String(card.id);
        if (departingTimers[id]) {
            window.clearInterval(departingTimers[id]);
            delete departingTimers[id];
        }
        var ghost = {
            card: Object.assign({}, card),
            outcome: outcome === 'rejected' ? 'rejected' : 'approved',
            remaining: 10
        };
        departingCards[id] = ghost;
        departingTimers[id] = window.setInterval(function () {
            ghost.remaining -= 1;
            if (ghost.remaining <= 0) {
                window.clearInterval(departingTimers[id]);
                delete departingTimers[id];
                delete departingCards[id];
            }
            renderBoard();
        }, 1000);

        renderBoard();
    }

    function renderEditDiff(card) {
        var changes = Array.isArray(card && card.edit_changes) ? card.edit_changes : [];
        if (!changes.length) {
            return '';
        }

        return '<div class="tralla-edit-diff">'
            + '<h4><i class="ti ti-list-details"></i> Alterações solicitadas</h4>'
            + changes.map(function (change) {
                var label = String((change && change.label) || 'Alteração');
                var before = change && change.before !== null && change.before !== undefined && String(change.before) !== ''
                    ? String(change.before)
                    : '—';
                var after = change && change.after !== null && change.after !== undefined && String(change.after) !== ''
                    ? String(change.after)
                    : '—';
                return '<div class="tralla-edit-diff-row">'
                    + '<span class="tralla-edit-diff-label">' + esc(label) + '</span>'
                    + '<span class="tralla-edit-diff-before"><strong>Antes</strong>' + esc(before) + '</span>'
                    + '<i class="ti ti-arrow-right tralla-edit-diff-arrow" aria-hidden="true"></i>'
                    + '<span class="tralla-edit-diff-after"><strong>Depois</strong>' + esc(after) + '</span>'
                    + '</div>';
            }).join('')
            + '</div>';
    }

    var toastQueue = [];
    var visibleToasts = 0;

    function showNextToast() {
        if (!toastRoot || visibleToasts >= 2 || !toastQueue.length) {
            return;
        }
        var next = toastQueue.shift();
        var element = document.createElement('div');
        var toastType = next.type === 'error'
            ? ' is-error'
            : (next.type === 'success' ? ' is-success' : (next.type === 'activity' ? ' is-activity' : ''));
        element.className = 'tralla-toast' + toastType;
        var icon = next.type === 'error'
            ? 'ti-alert-triangle'
            : (next.type === 'success'
                ? 'ti-circle-check'
                : (next.type === 'activity' ? 'ti-activity' : 'ti-info-circle'));
        element.innerHTML = '<i class="ti ' + icon + '"></i><span>' + esc(next.message) + '</span>';
        toastRoot.appendChild(element);
        visibleToasts++;
        window.setTimeout(function () {
            element.style.opacity = '0';
            element.style.transform = 'translateY(6px)';
            window.setTimeout(function () {
                element.remove();
                visibleToasts--;
                showNextToast();
            }, 220);
        }, next.duration || 3800);
    }

    /** "Fazer manutenção técnica em 2x Notebook Positivo, 5x Tablet Positivo" para abrir o chamado no CRM. */
    function crmTextFor(card) {
        if (card.workflow_type === 'call') {
            // Chamado não tem máquina: categoria, subcategoria e o que foi relatado.
            var about = [card.call_category, card.call_subcategory].map(function (part) { return String(part || '').trim(); }).filter(Boolean).join(' - ');
            var description = String(card.description || '').trim();
            return about && description ? about + ': ' + description : (about || description);
        }
        var counts = {};
        var order = [];
        (Number(card.stage) === 2 && card.parent ? (card.parent.machines || []) : (card.machines || [])).forEach(function (machine) {
            var name = String(machine.model_name || '').trim() || 'Máquina';
            if (!counts[name]) { counts[name] = 0; order.push(name); }
            counts[name] += 1;
        });
        return 'Fazer manutenção técnica em ' + order.map(function (name) { return counts[name] + 'x ' + name; }).join(', ');
    }

    function copyToClipboard(text, done) {
        function fallback() {
            // O GLPI roda em http (sem a API moderna de área de transferência): usa o método clássico.
            var area = document.createElement('textarea');
            area.value = text;
            area.setAttribute('readonly', '');
            area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
            document.body.appendChild(area);
            area.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
            area.remove();
            return ok;
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback()); });
        } else {
            done(fallback());
        }
    }

    /** Copia o texto do relatório (o que está na caixa, mesmo ainda não salvo). */
    function copyCallReport(button) {
        var section = button.closest('.tralla-call-report');
        var field = section ? section.querySelector('#tralla-call-report') : null;
        var text = field ? field.value : (section && section.querySelector('.tralla-detail-description')
            ? section.querySelector('.tralla-detail-description').innerText : '');
        text = String(text || '').trim();
        if (!text || /^Ainda não há relatório\.?$/.test(text)) { toast('Não há relatório para copiar.', 'error'); return; }
        copyToClipboard(text, function (ok) {
            toast(ok ? 'Relatório copiado.' : 'Não consegui copiar o relatório.', ok ? 'success' : 'error');
        });
    }

    function copyCrmText(card) {
        var text = crmTextFor(card);
        copyToClipboard(text, function (ok) {
            toast(ok ? 'Copiado: ' + text : 'Não consegui copiar. Texto: ' + text, ok ? 'success' : 'error', ok ? 6000 : 15000);
        });
    }

    function finishedCrmMachines(card) {
        return (Number(card.stage) === 2 && card.parent ? card.parent.machines : card.machines) || [];
    }

    function finishedCrmReport(card) {
        // Vale o que está na tela, mesmo que o salvamento automático ainda não tenha terminado.
        var field = modalRoot ? modalRoot.querySelector('#tralla-call-report') : null;
        var source = Number(card.stage) === 2 && card.parent ? card.parent : card;
        return String(field ? field.value : (source.service_report || '')).trim();
    }

    /** Relatório do card para o CRM: resumo por status e a situação de cada máquina. */
    function finishedCrmTextFor(card) {
        var machines = finishedCrmMachines(card);
        var report = finishedCrmReport(card);
        var counts = {};
        var order = [];
        var blocks = machines.map(function (machine, index) {
            var box = modalRoot ? modalRoot.querySelector('[data-machine-id="' + Number(machine.id) + '"]') : null;
            function live(name) { return box ? box.querySelector('[data-machine-field="' + name + '"]') : null; }
            var statusEl = live('status');
            var reportEl = live('report');
            var status = String((statusEl ? statusEl.value : machine.status) || 'in_progress');
            var label = (labels.machine_statuses || {})[status] || machine.status_label || status;
            if (!counts[label]) { counts[label] = 0; order.push(label); }
            counts[label] += 1;

            var asset = machine.asset || {};
            var serial = String(asset.serial || machine.serial || '').trim();
            var tag = String(asset.otherserial || '').trim();
            var lines = [machineDisplayTitle(machine, index + 1)];
            if (serial) { lines.push('Série: ' + serial); }
            if (tag && tag !== serial) { lines.push('Patrimônio: ' + tag); }
            lines.push('Status: ' + label);
            lines.push('Relatório: ' + (String((reportEl ? reportEl.value : machine.report) || '').trim() || 'Sem relatório'));
            return lines.join('\n');
        });

        var parts = [];
        if (machines.length) {
            parts.push('Total: ' + machines.length + (machines.length === 1 ? ' máquina' : ' máquinas') + ' ('
                + order.map(function (label) { return counts[label] + ' ' + label; }).join(', ') + ')');
        }
        if (report) { parts.push('Relatório do atendimento:\n' + report); }
        return parts.concat(blocks).join('\n\n');
    }

    function copyFinishedCrmText(card) {
        copyToClipboard(finishedCrmTextFor(card), function (ok) {
            toast(ok ? 'Texto finalizado do CRM copiado.' : 'Não consegui copiar o texto finalizado do CRM.', ok ? 'success' : 'error');
        });
    }

    function toast(message, type, duration) {
        if (!toastRoot) {
            return;
        }
        toastQueue.push({ message: message, type: type, duration: duration });
        showNextToast();
    }

    async function api(action, payload) {
        var formData = new FormData();
        formData.set('action', action);
        formData.set('_glpi_csrf_token', state.csrf || '');
        formData.set('cards_scope', cardsScope);

        Object.keys(payload || {}).forEach(function (key) {
            var value = payload[key];
            if (value === undefined || value === null) {
                return;
            }
            if (value instanceof Blob) {
                formData.set(key, value, 'chunk.bin');
            } else if (typeof value === 'object') {
                formData.set(key, JSON.stringify(value));
            } else {
                formData.set(key, String(value));
            }
        });

        var response = await fetch(state.urls.ajax, {
            method: 'POST',
            body: formData,
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'XMLHttpRequest'
            }
        });

        var text = await response.text();
        var json;

        try {
            json = JSON.parse(text);
        } catch (error) {
            throw new Error('O servidor retornou uma resposta inválida. Verifique o log do GLPI.');
        }

        if (!json || json.ok !== true) {
            throw new Error((json && json.error) || 'Não foi possível concluir a ação.');
        }

        return json.data;
    }

    function applyState(data) {
        if (!data) {
            return;
        }
        var next = data.state || data;
        if (!next || !Array.isArray(next.lists) || !Array.isArray(next.cards)) {
            return;
        }
        stateSequence++;
        state.lists = next.lists;
        state.cards = next.cards;
        state.older_done = Number(next.older_done) || 0;
        if (data.version) {
            lastVersion = String(data.version);
        }
        lastStateJson = JSON.stringify({
            lists: state.lists,
            cards: state.cards
        });
        renderBoard();
        // Resposta pedida antes de trocar entre recentes e todos: busca de novo no modo atual.
        if (next.cards_scope && next.cards_scope !== cardsScope) {
            refreshState().catch(function () { /* o quadro tenta de novo na próxima consulta */ });
        }
    }

    function doneSearchActive() {
        return searchQuery !== '' || (state.lists || []).some(function (list) {
            return list.category === 'maintenance_done' && listFilterActive(listFilters[Number(list.id)]);
        });
    }

    /** Busca os concluídos antigos quando a tela precisa deles, e volta aos recentes quando não precisa mais. */
    function syncDoneScope() {
        window.clearTimeout(doneScopeTimer);
        if (!isMaintenance || isEmbed || !Number(state.older_done)) { return; }
        doneScopeTimer = window.setTimeout(function () {
            var wanted = showAllDone || doneSearchActive() ? 'all' : 'recent';
            if (wanted === cardsScope) { return; }
            var previous = cardsScope;
            cardsScope = wanted;
            document.querySelectorAll('[data-done-scopes]').forEach(function (el) { el.classList.add('is-loading'); });
            refreshState().catch(function (error) {
                cardsScope = previous;
                showAllDone = previous === 'all' && showAllDone;
                toast(error.message, 'error');
                document.querySelectorAll('[data-done-scopes]').forEach(function (el) { el.classList.remove('is-loading'); });
            });
        }, 300);
    }

    /** "Últimos 30 dias | Todos" no topo da lista Concluído. */
    function doneScopeMarkup(list) {
        var older = Number(state.older_done) || 0;
        if (!isMaintenance || list.category !== 'maintenance_done' || !older) { return ''; }
        var loaded = (state.cards || []).filter(function (card) {
            return Number(card.plugin_tralla_lists_id) === Number(list.id);
        }).length;
        var total = cardsScope === 'all' ? loaded : loaded + older;
        var locked = doneSearchActive();
        var all = showAllDone || locked;
        return '<div class="tralla-done-scopes" data-done-scopes role="group" aria-label="Concluídos mostrados"'
            + (locked ? ' title="A pesquisa e o filtro procuram em todos os concluídos"' : '') + '>'
            + [['recent', 'Últimos 30 dias', total - older, !all], ['all', 'Todos', total, all]].map(function (item) {
                return '<button type="button" data-done-scope="' + item[0] + '" aria-pressed="' + (item[3] ? 'true' : 'false') + '"'
                    + (locked ? ' disabled' : '') + '>' + item[1] + ' <b>' + item[2] + '</b></button>';
            }).join('') + '</div>';
    }

    async function refreshState() {
        var data = await api('state', { boards_id: state.board.id });
        applyState(data);
    }

    function boardIsBusy() {
        if (document.hidden) {
            return true;
        }
        if (modalRoot && modalRoot.innerHTML) {
            return true;
        }
        if (document.querySelector('.tralla-dialog-layer')) {
            return true;
        }
        if (dragCardId !== null || moveInFlight || inlineComposerListId !== null) {
            return true;
        }
        if (Object.keys(saveTimers).length > 0) {
            return true;
        }

        return false;
    }

    function schedulePoll(delay) {
        if (pollTimer) {
            window.clearTimeout(pollTimer);
        }
        pollTimer = window.setTimeout(pollBoard, delay || pollInterval);
    }

    function activityText(event) {
        var who = String(event.user_name || 'Sistema');
        var action = String(event.action_label || event.action || 'Alteração');
        var code = displayCardCode(event.card_code, event.card_id);
        var detail = String(event.details || '').trim();
        if (detail.length > 90) {
            detail = detail.slice(0, 87) + '...';
        }

        return who + ': ' + action + ' · ' + code + (detail ? ' — ' + detail : '');
    }

    async function pollBoard() {
        if (pollInFlight) {
            pendingPoll = true;
            return;
        }
        if (document.hidden) {
            schedulePoll(pollInterval);
            return;
        }
        if (boardIsBusy()) {
            pendingPoll = true;
            schedulePoll(pollInterval);
            return;
        }

        pollInFlight = true;
        try {
            var ping = await api('board_ping', { boards_id: state.board.id });
            var hasChanges = String((ping && ping.version) || '') !== lastVersion
                || Number((ping && ping.cursor) || 0) !== lastActivityId;

            if (!hasChanges) {
                return;
            }

            var sequence = stateSequence;
            var data = await api('board_poll', {
                boards_id: state.board.id,
                after_id: lastActivityId
            });

            if (data && data.state) {
                var nextJson = JSON.stringify({
                    lists: data.state.lists || [],
                    cards: data.state.cards || []
                });
                // Consulta que saiu antes de uma ação não pode desfazer o resultado dela.
                if (nextJson !== lastStateJson && sequence === stateSequence) {
                    applyState(data);
                }
            }

            if (data && data.version) {
                lastVersion = String(data.version);
            }

            if (data && data.cursor !== undefined) {
                lastActivityId = Number(data.cursor) || lastActivityId;
            }

            var ownId = Number(state.user && state.user.id || 0);
            var events = data && Array.isArray(data.activity) ? data.activity : [];
            var otherEvents = events.filter(function (event) {
                return Number(event.users_id) !== ownId;
            });

            otherEvents.slice(0, 3).forEach(function (event) {
                toast(activityText(event), 'activity', 5200);
            });
            if (otherEvents.length > 3) {
                toast('Mais ' + (otherEvents.length - 3) + ' alterações no quadro.', 'activity', 5200);
            }
        } catch (error) {
            /* silencioso: o quadro tenta novamente no próximo ciclo */
        } finally {
            pollInFlight = false;
            if (pendingPoll) {
                pendingPoll = false;
                schedulePoll(1200);
            } else {
                schedulePoll(pollInterval);
            }
        }
    }

    function statusPill(card) {
        if (!isMaintenance && !isUpdates) {
            return '';
        }
        var label = card.status_label || labels.statuses[card.status] || card.status || '';
        if (!label) {
            return '';
        }
        var classes = [statusClasses[card.status] || '', approvalKindClass(card)].filter(function (value) {
            return value !== '';
        }).join(' ');
        return '<span class="tralla-pill ' + esc(classes) + '">'
            + esc(label) + '</span>';
    }

    function progressMarkup(progress, total, filled) {
        var safeTotal = Number(total) || 0;
        var safeFilled = Number(filled) || 0;
        var percent = progress && typeof progress.percent === 'number'
            ? progress.percent
            : (safeTotal > 0 ? Math.round((safeFilled / safeTotal) * 100) : 0);
        var complete = percent >= 100;
        return '<span class="tralla-card-badge tralla-card-progress" title="' + safeFilled + ' de ' + safeTotal + ' máquinas preenchidas">'
            + '<i class="ti ti-checkup-list" aria-hidden="true"></i>'
            + '<span>' + safeFilled + '/' + safeTotal + '</span>'
            + '<span class="tralla-progress' + (complete ? ' is-complete' : '') + '" aria-hidden="true">'
            + '<span style="width:' + Math.max(0, Math.min(100, percent)) + '%"></span></span>'
            + '</span>';
    }

    function cardMatchesSearch(card, query) {
        var terms = normalizeSearchText(query).split(/\s+/).filter(function (term) {
            return term !== '';
        });
        if (!terms.length) {
            return true;
        }

        var cardId = String(card.id || '');
        var code = displayCardCode(card.code, cardId);
        // O código visual (#3, #3/2) é o número do card no quadro, não o id interno.
        var parts = [
            card.name,
            card.technician_name,
            card.search_codes,
            code,
            code.replace(/^#/, '')
        ];
        if (Number(card.stage) === 2 && card.parent && card.parent.code) {
            parts.push(card.parent.code);
        }
        var haystack = normalizeSearchText(parts.join(' '));

        return terms.every(function (term) {
            return haystack.indexOf(term) !== -1;
        });
    }

    function updateSearchUi() {
        if (!searchInput) {
            return;
        }

        var hasQuery = searchQuery !== '';
        if (searchClear) {
            searchClear.hidden = !hasQuery;
        }
        if (!searchCount) {
            return;
        }
        if (!hasQuery) {
            searchCount.hidden = true;
            searchCount.textContent = '';
            return;
        }

        var total = (Array.isArray(state.cards) ? state.cards : []).filter(function (card) {
            return cardMatchesSearch(card, searchQuery);
        }).length;
        searchCount.hidden = false;
        searchCount.textContent = total + (total === 1 ? ' card' : ' cards');
    }

    function bindSearch() {
        if (!searchInput) {
            return;
        }

        searchInput.addEventListener('input', function () {
            searchQuery = searchInput.value.trim();
            renderBoard();
        });

        searchInput.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                searchInput.value = '';
                searchQuery = '';
                renderBoard();
            }
        });

        if (searchClear) {
            searchClear.addEventListener('click', function () {
                searchInput.value = '';
                searchQuery = '';
                renderBoard();
                searchInput.focus();
            });
        }
    }

    function renderBoard() {
        if (!listsEl) {
            return;
        }

        updateSearchUi();
        var scrollLeft = listsEl.scrollLeft;
        // A rolagem vertical de cada lista também precisa sobreviver ao redesenho (atualização automática).
        var listScroll = {};
        Array.prototype.forEach.call(listsEl.querySelectorAll('.tralla-cards[data-list-id]'), function (el) {
            if (el.scrollTop > 0) { listScroll[el.getAttribute('data-list-id')] = el.scrollTop; }
        });
        var lists = Array.isArray(state.lists) ? state.lists : [];
        var visibleCards = (Array.isArray(state.cards) ? state.cards : []).filter(function (card) {
            return cardMatchesSearch(card, searchQuery);
        });
        Object.keys(departingCards).forEach(function (id) {
            var ghost = departingCards[id];
            if (!ghost || !ghost.card) {
                return;
            }
            var exists = visibleCards.some(function (card) {
                return Number(card.id) === Number(ghost.card.id);
            });
            if (exists) {
                return;
            }
            var ghostCard = Object.assign({}, ghost.card, { _departing: ghost });
            if (cardMatchesSearch(ghostCard, searchQuery)) {
                visibleCards.push(ghostCard);
            }
        });

        if (!lists.length) {
            listsEl.innerHTML = '<div class="tralla-empty">'
                + '<i class="ti ti-layout-kanban"></i>'
                + '<h2>Este quadro ainda não tem listas</h2>'
                + '<p>Crie a primeira lista para começar a organizar os cards.</p>'
                + (can.manage_lists
                    ? '<button type="button" class="tralla-btn tralla-btn-primary" data-add-list>'
                        + '<i class="ti ti-plus"></i> Criar lista</button>'
                    : '')
                + '</div>';
            return;
        }

        var addListColumn = can.manage_lists
            ? '<button type="button" class="tralla-add-list-column" data-add-list>'
                + '<i class="ti ti-plus" aria-hidden="true"></i>'
                + '<span>Adicionar outra lista</span>'
                + '</button>'
            : '';

        listsEl.innerHTML = lists.map(function (list) {
            return renderList(list, visibleCards);
        }).join('') + addListColumn;
        listsEl.scrollLeft = scrollLeft;
        Object.keys(listScroll).forEach(function (id) {
            var el = listsEl.querySelector('.tralla-cards[data-list-id="' + id + '"]');
            if (el) { el.scrollTop = listScroll[id]; }
        });
        syncDoneScope();
    }

    var slaSortedCategories = {
        maintenance_pending: true,
        maintenance_in_progress: true,
        maintenance_approval: true
    };

    function cardSlaForSort(card) {
        if (card && card.sla && card.sla.priority) {
            return card.sla;
        }
        if (card && Number(card.stage) === 2 && Number(card.parent_cards_id) > 0) {
            var parent = (state.cards || []).find(function (item) {
                return Number(item.id) === Number(card.parent_cards_id);
            });
            if (parent && parent.sla && parent.sla.priority) {
                return parent.sla;
            }
        }
        return null;
    }

    function slaSortKey(card) {
        var sla = cardSlaForSort(card);
        if (!sla) {
            return { group: 2, deadline: Infinity, priority: 9 };
        }
        var priority = Number(String(sla.priority).replace(/\D/g, '')) || 9;
        if (!sla.next || !sla.next.deadline) {
            return { group: 1, deadline: Infinity, priority: priority };
        }
        var time = new Date(String(sla.next.deadline).replace(' ', 'T')).getTime();
        return { group: 0, deadline: isNaN(time) ? Infinity : time, priority: priority };
    }

    function compareBySla(left, right) {
        var a = slaSortKey(left);
        var b = slaSortKey(right);
        if (a.group !== b.group) { return a.group - b.group; }
        if (a.deadline !== b.deadline) { return a.deadline < b.deadline ? -1 : 1; }
        if (a.priority !== b.priority) { return a.priority - b.priority; }
        return Number(left.rank) - Number(right.rank) || Number(left.id) - Number(right.id);
    }

    // Filtro por lista (Em Andamento, Retirada, Concluído): data, SLA e técnico.
    // Fica salvo neste navegador por quadro e lista.
    var filterableCategories = {
        maintenance_in_progress: true,
        maintenance_withdrawal: true,
        maintenance_done: true
    };
    var listFilterDateFields = {
        date_creation: 'Criação',
        date_taken: 'Pego em',
        date_finalized: 'Finalização',
        date_withdrawn: 'Retirada / conclusão'
    };
    var listFilterSlaStates = {
        running: 'No prazo',
        overdue: 'Atrasado',
        met: 'Cumprido',
        late_met: 'Cumprido com atraso',
        paused: 'Pausado',
        none: 'Sem prioridade'
    };
    var listFilterStorageKey = 'tralla-list-filters-' + Number((state.board || {}).id || 0);
    var listFilters = (function () {
        try {
            var saved = JSON.parse(window.localStorage.getItem(listFilterStorageKey) || '{}');
            return saved && typeof saved === 'object' ? saved : {};
        } catch (error) {
            return {};
        }
    })();

    function saveListFilters() {
        try {
            window.localStorage.setItem(listFilterStorageKey, JSON.stringify(listFilters));
        } catch (error) {
            /* sem armazenamento: o filtro vale só até recarregar */
        }
    }

    function listFilterActive(filter) {
        return !!(filter && (filter.from || filter.to || filter.sla || filter.technician || filter.priority));
    }

    function cardSlaState(card) {
        var sla = card && card.sla;
        if (!sla || !sla.priority) {
            return 'none';
        }
        if (sla.next) {
            return String(sla.next.state || '');
        }
        var steps = Array.isArray(sla.steps) ? sla.steps : [];
        return steps.length ? String(steps[steps.length - 1].state || '') : 'none';
    }

    function cardMatchesListFilter(card, filter) {
        if (!listFilterActive(filter)) {
            return true;
        }
        if (filter.from || filter.to) {
            var day = String(card[filter.date_field || 'date_creation'] || '').slice(0, 10);
            if (!day || (filter.from && day < filter.from) || (filter.to && day > filter.to)) {
                return false;
            }
        }
        if (filter.sla && cardSlaState(card) !== filter.sla) {
            return false;
        }
        if (filter.priority && String(card.priority || '') !== (filter.priority === 'none' ? '' : filter.priority)) {
            return false;
        }
        if (filter.technician) {
            var technicianId = Number(card.technician_id || 0);
            if (filter.technician === 'none' ? technicianId > 0 : technicianId !== Number(filter.technician)) {
                return false;
            }
        }
        return true;
    }

    function listFilterDialog(list) {
        var listId = Number(list.id);
        var current = listFilters[listId] || {};
        var technicians = (state.technicians || []).filter(function (item) { return Number(item.id) > 0; });
        var option = function (value, label, selected) {
            return '<option value="' + attr(value) + '"' + (String(selected || '') === String(value) ? ' selected' : '') + '>'
                + esc(label) + '</option>';
        };
        var layer = document.createElement('div');
        layer.className = 'tralla-dialog-layer';
        layer.innerHTML = '<div class="tralla-dialog-backdrop" data-close></div>'
            + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog tralla-priority-dialog tralla-filter-dialog" role="dialog" aria-modal="true" aria-label="Filtrar lista">'
            + '<div class="tralla-dialog-head"><span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-filter"></i></span>'
            + '<div class="tralla-dialog-copy"><h2 class="tralla-dialog-title">Filtrar ' + esc(list.name) + '</h2>'
            + '<p class="tralla-dialog-message">Mostra só os cards desta lista que atendem aos filtros. Deixe em branco o que não quiser filtrar.</p></div></div>'
            + '<label class="tralla-field"><span>Data</span><select data-filter="date_field">'
            + Object.keys(listFilterDateFields).map(function (key) {
                return option(key, listFilterDateFields[key], current.date_field || 'date_creation');
            }).join('') + '</select></label>'
            + '<div class="tralla-filter-dates">'
            + '<label class="tralla-field"><span>De</span><input type="date" data-filter="from" value="' + attr(current.from || '') + '"></label>'
            + '<label class="tralla-field"><span>Até</span><input type="date" data-filter="to" value="' + attr(current.to || '') + '"></label>'
            + '</div>'
            + '<div class="tralla-filter-dates">'
            + '<label class="tralla-field"><span>Prioridade</span><select data-filter="priority">' + option('', 'Todas', current.priority)
            + (Array.isArray(labels.priorities) ? labels.priorities : []).map(function (item) {
                return option(item.key, item.key + ' · ' + item.name, current.priority);
            }).join('')
            + option('none', 'Sem prioridade', current.priority)
            + '</select></label>'
            + '<label class="tralla-field"><span>SLA</span><select data-filter="sla">' + option('', 'Todos', current.sla)
            + Object.keys(listFilterSlaStates).map(function (key) {
                return option(key, listFilterSlaStates[key], current.sla);
            }).join('') + '</select></label>'
            + '</div>'
            + '<label class="tralla-field"><span>Técnico</span><select data-filter="technician">' + option('', 'Todos', current.technician)
            + option('none', 'Sem técnico', current.technician)
            + technicians.map(function (item) { return option(String(Number(item.id)), item.name, current.technician); }).join('')
            + '</select></label>'
            + '<div class="tralla-dialog-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-filter-clear>Limpar filtros</button>'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-close>Cancelar</button>'
            + '<button type="button" class="tralla-btn tralla-btn-primary" data-filter-apply><i class="ti ti-filter"></i> Aplicar</button>'
            + '</div></div>';
        document.body.appendChild(layer);
        document.body.classList.add('tralla-dialog-open');
        var previousFocus = document.activeElement;
        function close() {
            document.removeEventListener('keydown', onKeydown, true);
            layer.remove();
            if (!document.querySelector('.tralla-dialog-layer')) {
                document.body.classList.remove('tralla-dialog-open');
            }
            if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
        }
        function onKeydown(event) {
            if (event.key === 'Escape') { event.preventDefault(); close(); }
        }
        function value(name) {
            return String(layer.querySelector('[data-filter="' + name + '"]').value || '');
        }
        document.addEventListener('keydown', onKeydown, true);
        layer.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', close); });
        layer.querySelector('[data-filter-clear]').addEventListener('click', function () {
            delete listFilters[listId];
            saveListFilters();
            close();
            renderBoard();
        });
        layer.querySelector('[data-filter-apply]').addEventListener('click', function () {
            var from = value('from');
            var to = value('to');
            if (from && to && from > to) {
                toast('A data inicial precisa ser anterior à final.', 'error');
                return;
            }
            var next = { date_field: value('date_field'), from: from, to: to, sla: value('sla'), technician: value('technician'), priority: value('priority') };
            if (listFilterActive(next)) {
                listFilters[listId] = next;
            } else {
                delete listFilters[listId];
            }
            saveListFilters();
            close();
            renderBoard();
        });
        window.setTimeout(function () { layer.querySelector('[data-filter="date_field"]').focus(); }, 30);
    }

    function renderList(list, cards) {
        var listId = Number(list.id);
        var sortBySla = isMaintenance && !!slaSortedCategories[list.category];
        var listCards = (Array.isArray(cards) ? cards : state.cards).filter(function (card) {
            return Number(card.plugin_tralla_lists_id) === listId;
        }).sort(sortBySla ? compareBySla : function (left, right) {
            // Retirada: quem espera há mais tempo primeiro.
            if (isMaintenance && list.category === 'maintenance_withdrawal' && withdrawalSince(left) !== withdrawalSince(right)) {
                return withdrawalSince(left) < withdrawalSince(right) ? -1 : 1;
            }
            return Number(left.rank) - Number(right.rank) || Number(left.id) - Number(right.id);
        });
        var filterable = isMaintenance && !!filterableCategories[list.category];
        var activeFilter = filterable && listFilterActive(listFilters[listId]) ? listFilters[listId] : null;
        var unfilteredCount = listCards.length;
        if (activeFilter) {
            listCards = listCards.filter(function (card) { return cardMatchesListFilter(card, activeFilter); });
        }
        var filterButton = filterable
            ? '<button type="button" class="tralla-icon-btn tralla-list-filter-btn' + (activeFilter ? ' is-active' : '')
                + '" data-list-filter="' + listId + '" title="' + (activeFilter ? 'Filtro ativo: clique para alterar' : 'Filtrar por data, SLA ou técnico')
                + '" aria-label="Filtrar lista"><i class="ti ti-filter' + (activeFilter ? '-filled' : '') + '"></i></button>'
            : '';

        var color = safeColor(list.color, palette[list.category] || palette['']);
        var actions = '';

        if (can.manage_lists || (isUpdates && state.board.can_rename_lists)) {
            actions += '<button type="button" class="tralla-icon-btn" data-edit-list="' + listId + '" title="Editar lista">'
                + '<i class="ti ti-pencil"></i></button>';
        }
        if (can.manage_lists && !list.category) {
            actions += '<button type="button" class="tralla-icon-btn" data-delete-list="' + listId + '" title="Excluir lista">'
                + '<i class="ti ti-trash"></i></button>';
        }

        var composerOpen = !isMaintenance && !isUpdates && can.create_card && Number(inlineComposerListId) === listId;
        var addCardBlocked = !!addCardBlockedCategories[list.category];
        var addCard = can.create_card && !composerOpen && !addCardBlocked
            ? '<button type="button" class="tralla-add-card" data-add-card="' + listId + '">'
                + '<i class="ti ti-plus"></i> Adicionar card</button>'
            : '';
        var composer = composerOpen ? renderInlineCardComposer(listId) : '';

        var categoryDot = list.category
            ? '<span class="tralla-list-dot" style="--tr-list-color:' + attr(color) + '" aria-hidden="true"></span>'
            : '';

        return '<section class="tralla-list" data-list-id="' + listId + '">'
            + '<header class="tralla-list-head" style="--tr-list-color:' + attr(color) + '">'
            + '<div class="tralla-list-title">' + categoryDot + '<h3>' + esc(list.name) + '</h3>'
            + '<span class="tralla-list-count' + (activeFilter ? ' is-filtered' : '') + '"'
            + (activeFilter ? ' title="' + attr(listCards.length + ' de ' + unfilteredCount + ' cards (filtro ativo)') + '"' : '') + '>'
            + (activeFilter ? listCards.length + ' de ' + unfilteredCount : listCards.length) + '</span></div>'
            + filterButton
            + (actions ? '<div class="tralla-list-head-actions">' + actions + '</div>' : '')
            + '</header>'
            + doneScopeMarkup(list)
            + '<div class="tralla-cards" data-list-id="' + listId + '">'
            + listCards.map(renderCard).join('')
            + '</div>'
            + composer
            + addCard
            + '</section>';
    }

    function renderCard(card) {
        var cardId = Number(card.id);
        var departing = card._departing || null;
        var departingClass = departing ? ' is-departing' : '';
        var canDrag = !isMaintenance && !isUpdates && !!can.move_card && searchQuery === '' && !departing;
        var machineCount = Number(card.machine_count || 0);
        var progress = card.progress || { total: machineCount, filled: 0, percent: 0 };
        var showProgress = isMaintenance && (machineCount > 0 || Number(progress.total) > 0);
        var statusLabel = (isMaintenance || isUpdates) ? (card.status_label || labels.statuses[card.status] || '') : '';
        var statusClass = statusClasses[card.status] || '';
        var labelClass = approvalKindClass(card) || statusClass;
        var cardApprovalClass = Number(card.stage) === 2 ? approvalKindClass(card) : '';
        var label = statusLabel
            ? '<span class="tralla-card-label tralla-card-label-' + esc(labelClass) + '">' + esc(statusLabel) + '</span>'
            : '';
        var tech = '';

        if (card.technician_name) {
            tech = '<span class="tralla-card-avatar" title="Responsável: ' + attr(card.technician_name) + '">'
                + avatar(card.technician_name, card.technician_picture_url) + '</span>';
        }

        var source = '';
        if (card.source && card.source !== 'manual' && card.source_label) {
            source = '<span class="tralla-card-source" title="Origem: ' + attr(card.source_label) + '">'
                + esc(card.source_label) + '</span>';
        }

        var lock = card.is_locked
            ? '<span class="tralla-card-badge tralla-card-lock" title="Card bloqueado"><i class="ti ti-lock" aria-hidden="true"></i></span>'
            : '';
        if (Number(card.is_draft)) {
            lock += '<span class="tralla-card-badge tralla-card-draft" title="Rascunho: visível só para SuperAdmins do quadro">'
                + '<i class="ti ti-file-pencil" aria-hidden="true"></i> Rascunho</span>';
        }
        if (Number(card.is_paused)) {
            lock += '<span class="tralla-card-badge tralla-card-paused" title="Card pausado: ações e prazos de SLA suspensos">'
                + '<i class="ti ti-player-pause" aria-hidden="true"></i> Pausado</span>';
        }

        var departingBadge = '';
        if (departing) {
            var departingOutcome = departing.outcome === 'rejected' ? 'rejected' : 'approved';
            departingBadge = '<span class="tralla-card-departing is-' + departingOutcome + '">'
                + '<i class="ti ' + (departingOutcome === 'rejected' ? 'ti-x' : 'ti-check') + '" aria-hidden="true"></i>'
                + '<span>' + (departingOutcome === 'rejected' ? 'Reprovado'
                    : (departing.card && departing.card.approval_kind === 'whatsapp' ? 'Chamado criado' : 'Aprovado'))
                + ' · saindo em ' + Math.max(0, Number(departing.remaining) || 0) + 's</span></span>';
        }

        var machineSummaryText = String(card.machine_summary || '').trim();
        var machineBadgeText = machineSummaryText || (machineCount ? machineCount + ' máquina(s)' : '');
        var machineBadge = machineCount
            ? '<span class="tralla-card-badge tralla-card-machines" title="' + attr(machineBadgeText) + '">'
                + '<i class="ti ti-device-desktop" aria-hidden="true"></i><span>' + esc(machineBadgeText) + '</span></span>'
            : '';

        var badges = departingBadge + source;
        if (showProgress) {
            badges += progressMarkup(progress, Number(progress.total || machineCount), Number(progress.filled || 0));
        }
        var backupCount = Number(card.backup_count || 0);
        if (isMaintenance && backupCount > 0) {
            badges += '<span class="tralla-card-badge tralla-card-backup' + (card.backup_pending ? ' is-pending' : '') + '" title="'
                + backupCount + ' máquina(s) precisam de backup' + (card.backup_pending ? ' (aguardando liberação)' : '') + '">'
                + '<i class="ti ti-database-export" aria-hidden="true"></i> Backup'
                + (card.backup_pending ? (backupCount > 1 ? ' ×' + backupCount : '')
                    : ' ' + Number(card.backup_done_count || 0) + '/' + backupCount) + '</span>';
        }
        badges = withdrawalWaitBadge(card) + badges + machineBadge + lock + slaBadges(card);

        var takeButton = !departing && card.permissions && card.permissions.update_take
            ? '<button type="button" class="tralla-card-take" data-update-take="' + cardId + '" title="Fazer esta atualização">'
                + '<i class="ti ti-hand-stop" aria-hidden="true"></i> Fazer</button>'
            : (!departing && card.permissions && card.permissions.take
            ? '<button type="button" class="tralla-card-take" data-card-take="' + cardId + '" title="Pegar para mim">'
                + '<i class="ti ti-hand-stop" aria-hidden="true"></i> Pegar</button>'
            : '');
        var assignButton = !departing && card.permissions && card.permissions.assign_technician
            ? '<button type="button" class="tralla-card-assign" data-card-assign="' + cardId
                + '" title="Atribuir a um técnico do quadro"><i class="ti ti-user-plus" aria-hidden="true"></i> Atribuir técnico</button>'
            : '';
        var noticeButton = !departing && isMaintenance && card.status === 'withdrawal'
            && Number(card.stage) === 1 && card.permissions && card.permissions.toggle_withdrawal_notice
            ? '<button type="button" class="tralla-card-notice'
                + (Number(card.withdrawal_notice_marked) ? ' is-marked' : '')
                + '" data-card-notice="' + cardId + '" aria-pressed="'
                + (Number(card.withdrawal_notice_marked) ? 'true' : 'false') + '" title="'
                + (Number(card.withdrawal_notice_marked) ? 'Desmarcar aviso de retirada' : 'Marcar aviso de retirada')
                + '" aria-label="' + (Number(card.withdrawal_notice_marked)
                    ? 'Desmarcar aviso de retirada' : 'Marcar aviso de retirada') + '">'
                + '<i class="ti ti-bell" aria-hidden="true"></i></button>'
            : '';
        // Botão "Assinar" removido dos cards do quadro; a assinatura continua no detalhe do card.
        var signButton = '';
        var termButton = card.assignature_term_url
            ? '<a class="tralla-card-term" href="' + attr(card.assignature_term_url) + '" target="_blank" rel="noopener noreferrer" title="Abrir termo assinado">'
                + '<i class="ti ti-file-check" aria-hidden="true"></i> Termo assinado</a>'
            : '';

        var cardCode = displayCardCode(card.code, cardId);
        var cardTop = '<div class="tralla-card-top">'
            + '<span class="tralla-card-id-chip' + (Number(card.is_paused) ? ' is-paused' : '') + '" title="ID do card: '
            + attr(cardCode) + (Number(card.is_paused) ? ' (pausado)' : '') + '">'
            + esc(cardCode) + '</span>'
            + (card.workflow_type === 'call' ? '<span class="tralla-card-call-badge">Chamado</span>' : '')
            + (isUpdates ? '<span class="tralla-card-update-badge">'
                + (card.update_mode === 'checklist' ? 'Checklist' : 'Descrição') + '</span>' : '')
            + (label || '<span class="tralla-card-top-spacer" aria-hidden="true"></span>')
            + '</div>';

        return '<article class="tralla-card' + (card.workflow_type === 'call' ? ' is-call' : '')
            + (isUpdates ? ' is-update' : '')
            + (card.is_locked ? ' is-locked' : '') + (Number(card.is_draft) ? ' is-draft' : '') + (cardApprovalClass ? ' ' + cardApprovalClass : '') + departingClass
            + '" data-card-id="' + cardId + '"'
            + (canDrag ? ' draggable="true"' : '')
            + ' tabindex="0" role="button" aria-label="Abrir card ' + attr(card.name) + '">'
            + '<span class="tralla-card-edit" aria-hidden="true"><i class="ti ti-pencil"></i></span>'
            + cardTop
            + '<h4 class="tralla-card-title">' + esc(card.name) + '</h4>'
            + (card.workflow_type === 'call' && (card.call_category || card.call_subcategory)
                ? '<div class="tralla-card-call-category">'
                    + (card.call_category ? '<span>' + esc(card.call_category) + '</span>' : '')
                    + (card.call_subcategory ? '<small>' + esc(card.call_subcategory) + '</small>' : '')
                    + '</div>' : '')
            + (isUpdates && card.update_mode === 'checklist' && card.update_progress
                ? '<div class="tralla-update-card-progress">'
                    + Number(card.update_progress.done || 0) + '/' + Number(card.update_progress.total || 0)
                    + ' itens</div>' : '')
            + ((badges || tech || takeButton || signButton || noticeButton)
                ? '<div class="tralla-card-footer">'
                    + '<div class="tralla-card-badges">' + badges + '</div>'
                    + tech
                    + noticeButton
                    + takeButton
                    + signButton
                    + '</div>'
                : '')
            + assignButton
            + termButton
            + '</article>';
    }

    function dropContainer(target) {
        var list = target.closest('.tralla-list');
        return list && listsEl.contains(list) ? list.querySelector('.tralla-cards') : null;
    }

    function clearDropPreview(keepSource) {
        if (dragPreview) {
            dragPreview.remove();
            dragPreview = null;
        }
        if (dragSource && !keepSource) {
            dragSource.classList.remove('is-dragging');
            dragSource = null;
        }
        Array.prototype.forEach.call(listsEl.querySelectorAll('.is-drag-over, .is-drop-target'), function (element) {
            element.classList.remove('is-drag-over', 'is-drop-target');
        });
    }

    function positionDropPreview(container, clientY) {
        if (!dragSource) {
            return;
        }
        if (!dragPreview) {
            dragPreview = dragSource.cloneNode(true);
            dragPreview.classList.remove('is-dragging');
            dragPreview.classList.add('tralla-drop-preview');
            dragPreview.removeAttribute('data-card-id');
            dragPreview.removeAttribute('draggable');
            dragPreview.removeAttribute('tabindex');
            dragPreview.removeAttribute('role');
            dragPreview.setAttribute('aria-hidden', 'true');
        }

        var cards = Array.prototype.slice.call(container.querySelectorAll('.tralla-card:not(.tralla-drop-preview)'))
            .filter(function (element) {
                return Number(element.dataset.cardId) !== dragCardId;
            });
        var next = cards.find(function (element) {
            var rect = element.getBoundingClientRect();
            return clientY < rect.top + rect.height / 2;
        });
        if (dragPreview.parentNode !== container || dragPreview.nextElementSibling !== (next || null)) {
            container.insertBefore(dragPreview, next || null);
        }

        Array.prototype.forEach.call(listsEl.querySelectorAll('.is-drag-over, .is-drop-target'), function (element) {
            element.classList.remove('is-drag-over', 'is-drop-target');
        });
        container.classList.add('is-drag-over');
        container.closest('.tralla-list').classList.add('is-drop-target');
    }

    function computeDropRank(container, movingId) {
        var cards = Array.prototype.slice.call(container.querySelectorAll('.tralla-card:not(.tralla-drop-preview)'))
            .filter(function (element) {
                return Number(element.dataset.cardId) !== Number(movingId);
            });
        var previewIndex = Array.prototype.indexOf.call(container.children, dragPreview);
        var previous = null;
        var next = null;

        cards.forEach(function (element) {
            if (Array.prototype.indexOf.call(container.children, element) < previewIndex) {
                previous = element;
            } else if (!next) {
                next = element;
            }
        });

        var previousCard = previous ? getCard(previous.dataset.cardId) : null;
        var nextCard = next ? getCard(next.dataset.cardId) : null;
        var previousRank = previousCard ? Number(previousCard.rank) : null;
        var nextRank = nextCard ? Number(nextCard.rank) : null;

        if (previousRank !== null && nextRank !== null) {
            return (previousRank + nextRank) / 2;
        }
        if (previousRank !== null) {
            return previousRank + 1024;
        }
        if (nextRank !== null) {
            return nextRank > 0 ? nextRank / 2 : 1;
        }
        return 1024;
    }

    /* ------------------------------------------------------------- modal */

    /** Rolagem da lista lateral (Pendentes/Retiradas/Aprovação), mantida ao trocar de card. */
    var navScroll = null;
    /** Card de onde o "Adicionar card" da lateral foi clicado: volta para ele depois de criar. */
    var pendingReturn = null;

    function showModal(html, wide) {
        if (!modalRoot) {
            return;
        }
        if (!modalRoot.innerHTML) {
            lastFocused = document.activeElement;
        }
        var previousNav = modalRoot.querySelector('.tralla-approval-navigation-list');
        if (previousNav) { navScroll = previousNav.scrollTop; }
        modalRoot.innerHTML = '<div class="tralla-modal-backdrop" data-tralla-modal-backdrop>'
            + '<div class="tralla-modal' + (wide ? ' is-wide' : '') + '" role="dialog" aria-modal="true">'
            + html
            + '</div></div>';
        var nextNav = modalRoot.querySelector('.tralla-approval-navigation-list');
        if (nextNav && navScroll !== null) {
            nextNav.scrollTop = navScroll;
            navScroll = null;
        }
        bindBackdropDismiss(modalRoot.querySelector('[data-tralla-modal-backdrop]'), closeModal);
        document.body.classList.add('tralla-modal-open');

        window.setTimeout(function () {
            var target = modalRoot.querySelector('[autofocus]')
                || modalRoot.querySelector('input:not([disabled]), textarea:not([disabled]), button');
            if (target) {
                target.focus();
            }
        }, 20);
    }

    function closeModal() {
        if (!modalRoot) {
            return;
        }
        openCardRequest++;
        if (isUpdates && activeCard && modalRoot.querySelector('[data-update-text]')) {
            flushUpdateText().catch(function (error) { toast(error.message, 'error'); });
        }
        modalRoot.innerHTML = '';
        document.body.classList.remove('tralla-modal-open');
        activeCard = null;
        navScroll = null;
        pendingReturn = null;
        if (document.body.classList.contains('tralla-embed') && window.parent !== window) {
            window.parent.postMessage({ trallaEmbed: 'closed' }, window.location.origin);
        }

        if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
            lastFocused.focus();
        }
        lastFocused = null;

        if (shouldRefreshBoard) {
            shouldRefreshBoard = false;
            refreshState().catch(function () {
                /* silencioso: o board será atualizado na próxima ação */
            });
        }
    }

    function modalCloseButton() {
        return '<button type="button" class="tralla-icon-btn" data-tralla-close aria-label="Fechar">'
            + '<i class="ti ti-x"></i></button>';
    }

    function detailHeader(card) {
        var sub = statusPill(card);
        if (card.source_label && card.source !== 'manual') {
            sub += '<span>' + esc(card.source_label) + '</span>';
        }
        if (card.technician_name) {
            sub += '<button type="button" class="tralla-card-tech tralla-user-profile-trigger" data-user-profile="'
                + Number(card.technician_id) + '" aria-label="Ver informações de ' + attr(card.technician_name) + '">'
                + avatar(card.technician_name, card.technician_picture_url)
                + esc(card.technician_name) + '</button>';
        }

        return '<div class="tralla-modal-head">'
            + '<div>'
            + '<div class="tralla-detail-code">' + esc(displayCardCode(card.code, card.id))
            + ' · ' + esc(card.split_snapshot ? 'Card separado' : (card.list_name || '')) + '</div>'
            + (card.workflow_type === 'call' ? '<span class="tralla-card-call-badge">Chamado</span>' : '')
            + '<h2 class="tralla-detail-title">' + esc(card.name) + '</h2>'
            + (sub ? '<div class="tralla-detail-sub">' + sub + '</div>' : '')
            + splitMembersBar(card)
            + '</div>'
            + modalCloseButton()
            + '</div>';
    }

    function splitMembersBar(card) {
        var members = Array.isArray(card.split_members) ? card.split_members : [];
        if (members.length < 2) {
            return '';
        }
        var back = card.split_snapshot
            ? '<button type="button" class="tralla-btn tralla-btn-ghost tralla-split-back" data-open-card="'
                + Number(card.split_snapshot.root_id) + '"><i class="ti ti-arrow-left"></i> Voltar ao card completo</button>'
            : '';
        return '<div class="tralla-split-members">' + back
            + '<span class="tralla-split-members-label"><i class="ti ti-git-branch"></i> Separado em:</span>'
            + members.map(function (member) {
                return '<button type="button" class="tralla-split-member' + (member.is_current ? ' is-current' : '')
                    + '" data-open-split-card="' + Number(member.id) + '" title="Ver como o card '
                    + attr(displayCardCode(member.code, member.id)) + ' estava durante a separação">'
                    + '<strong>' + esc(displayCardCode(member.code, member.id)) + '</strong>'
                    + '<small>' + esc(member.technician_name || 'Sem técnico') + '</small></button>';
            }).join('')
            + '</div>';
    }

    function renderPausedNotice(card) {
        if (!Number(card.is_paused) || Number(card.stage) !== 1) {
            return '';
        }
        return '<div class="tralla-approval-banner is-paused">'
            + '<i class="ti ti-player-pause"></i>'
            + '<div class="tralla-approval-content"><strong>Card pausado desde ' + esc(formatDate(card.paused_at)) + '</strong>'
            + (card.pause_reason ? '<small>Motivo: ' + esc(card.pause_reason) + '</small>' : '')
            + '<small>Ações, lembretes e prazos de SLA estão suspensos. Para voltar, use Despausar; o pedido passa por aprovação.</small>'
            + '</div></div>';
    }

    function renderPausedCodes(card) {
        var codes = card.pause_codes || {};
        var paused = !!Number(card.is_paused);
        var editable = !!(card.permissions || {}).edit_pause_codes;
        // Aparece em card principal pausado, que já tenha CRM / Chamado Externo ou que o usuário possa editar.
        if (Number(card.stage) !== 1 || (!paused && !editable && !codes.crm_code && !codes.external_ticket_code)) { return ''; }
        var view = '<div class="tralla-detail-description">CRM: ' + esc(codes.crm_code || 'Não informado')
            + '<br>Chamado Externo: ' + esc(codes.external_ticket_code || 'Não informado') + '</div>';
        // Fechado por padrão: "Editar códigos" abre o formulário e, ao salvar, ele fecha de novo.
        return '<section class="tralla-detail-section">'
            + '<h3><i class="ti ti-ticket"></i> ' + (paused ? 'Códigos da pausa' : 'Códigos') + '</h3>'
            + (editable
                ? '<div data-pause-codes-view>' + view
                    + '<div class="tralla-detail-edit-actions">'
                    + '<button type="button" class="tralla-btn tralla-btn-ghost" data-edit-pause-codes>'
                    + '<i class="ti ti-pencil"></i> Editar códigos</button></div></div>'
                    + '<div data-pause-codes-editor hidden>'
                    + '<div class="tralla-form-grid">'
                    + '<div class="tralla-field"><label for="tralla-pause-crm">Código CRM</label>'
                    + '<input id="tralla-pause-crm" type="text" maxlength="100" value="' + attr(codes.crm_code || '') + '"></div>'
                    + '<div class="tralla-field"><label for="tralla-pause-external">Chamado Externo</label>'
                    + '<input id="tralla-pause-external" type="text" maxlength="100" value="' + attr(codes.external_ticket_code || '') + '"></div>'
                    + '</div><div class="tralla-detail-edit-actions">'
                    + '<button type="button" class="tralla-btn tralla-btn-ghost" data-cancel-pause-codes>Cancelar</button>'
                    + '<button type="button" class="tralla-btn tralla-btn-primary" data-save-pause-codes>'
                    + '<i class="ti ti-device-floppy"></i> Salvar códigos</button></div></div>'
                : view)
            + '</section>';
    }

    function renderSplitSnapshotNotice(card) {
        if (!card.split_snapshot) {
            return '';
        }
        return '<div class="tralla-split-snapshot-notice"><i class="ti ti-history"></i>'
            + '<span>Você está vendo como o card <strong>' + esc(displayCardCode(card.code, card.id))
            + '</strong> estava durante a separação: técnico, máquinas e histórico deste card. '
            + 'As máquinas agora estão reunidas em <strong>' + esc(displayCardCode(card.split_snapshot.root_code, card.split_snapshot.root_id))
            + '</strong>.</span></div>';
    }

    function metaRow(label, value) {
        if (!value) {
            return '';
        }
        return '<div class="tralla-meta-row"><span>' + esc(label) + '</span><span>' + esc(value) + '</span></div>';
    }

    function renderSideMeta(card) {
        var rows = '';
        rows += metaRow('Código', displayCardCode(card.code, card.id));
        rows += metaRow('Lista', card.list_name);
        rows += metaRow('Tipo', isUpdates ? (card.update_mode === 'checklist' ? 'Checklist' : 'Descrição')
            : (isMaintenance ? (card.workflow_type === 'call' ? 'Chamado' : 'Manutenção') : 'Normal'));
        rows += metaRow('Categoria', card.call_category);
        rows += metaRow('Subcategoria', card.call_subcategory);
        rows += metaRow('Responsável', card.technician_name || 'Não atribuído');
        rows += metaRow('Criado por', card.creator_name);
        rows += metaRow('Criado em', formatDate(card.date_creation));
        rows += metaRow('Atualizado em', formatDate(card.date_mod));
        rows += metaRow('Aprovador', card.approver_name);
        rows += metaRow('Finalizado em', formatDate(card.date_finalized));
        rows += metaRow('Aprovado em', formatDate(card.date_approved));
        rows += metaRow('Retirada em', formatDate(card.date_withdrawn));
        rows += metaRow('Motivo da reprovação', card.rejection_reason);

        return renderSlaBlock(card)
            + '<div class="tralla-card"><h3>Detalhes</h3><div class="tralla-meta-list">' + rows + '</div>'
            + (card.ticket_url ? '<a class="tralla-btn tralla-btn-ghost" href="' + attr(card.ticket_url)
                + '" target="_blank" rel="noopener noreferrer" style="margin-top:12px;width:100%">'
                + '<i class="ti ti-ticket"></i> Abrir chamado GLPI #' + Number(card.tickets_id) + '</a>' : '')
            + '</div>';
    }

    /* ---------------------------------------------------------- prioridade / SLA */

    function priorityInfo(key) {
        var list = Array.isArray(labels.priorities) ? labels.priorities : [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].key === key) {
                return list[i];
            }
        }
        return {};
    }

    function slaStateLabel(state) {
        return {
            waiting: 'Aguardando liberação',
            running: 'No prazo',
            overdue: 'Atrasado',
            met: 'Cumprido',
            late_met: 'Cumprido com atraso',
            paused: 'Pausado'
        }[state] || '';
    }

    function slaSecondsLabel(totalSeconds) {
        var seconds = Math.max(0, Math.floor(totalSeconds));
        var days = Math.floor(seconds / 86400);
        var hours = Math.floor(seconds % 86400 / 3600);
        var minutes = Math.floor(seconds % 3600 / 60);
        var remaining = seconds % 60;
        return (days ? days + 'd ' : '') + (days || hours ? String(hours).padStart(2, '0') + 'h ' : '')
            + String(minutes).padStart(2, '0') + 'min ' + String(remaining).padStart(2, '0') + 's';
    }

    function updateSlaClocks() {
        document.querySelectorAll('[data-sla-clock]').forEach(function (clock) {
            var met = Date.parse(String(clock.dataset.slaMet || '').replace(' ', 'T'));
            var start = Date.parse(String(clock.dataset.slaStart || '').replace(' ', 'T'));
            var deadline = Date.parse(String(clock.dataset.slaDeadline || '').replace(' ', 'T'));
            if (!isNaN(met) && !isNaN(start)) {
                clock.textContent = 'Tempo até cumprir: ' + slaSecondsLabel((met - start) / 1000);
            } else if (clock.dataset.slaPaused === '1') {
                clock.textContent = 'Contagem pausada';
            } else if (!isNaN(deadline)) {
                var difference = (deadline - Date.now()) / 1000;
                clock.textContent = (difference < 0 ? 'Atrasado há ' : 'Faltam ') + slaSecondsLabel(Math.abs(difference));
            } else {
                clock.textContent = 'Aguardando início da contagem';
            }
        });
    }

    // Retirada: a partir de quantos dias o tempo de espera fica amarelo e vermelho.
    var withdrawalWarnDays = 7;
    var withdrawalLateDays = 15;

    function withdrawalSince(card) {
        return String(card.date_approved || card.date_finalized || '');
    }

    /** "há 27 dias" no card que espera a escola buscar. */
    function withdrawalWaitBadge(card) {
        if (!isMaintenance || Number(card.stage) !== 1 || card.status !== 'withdrawal') { return ''; }
        var since = new Date(withdrawalSince(card).replace(' ', 'T'));
        if (isNaN(since.getTime())) { return ''; }
        // Dias de calendário: pronto ontem à tarde já é "há 1 dia" hoje cedo.
        var days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(since).setHours(0, 0, 0, 0)) / 86400000);
        var level = days >= withdrawalLateDays ? ' is-late' : (days >= withdrawalWarnDays ? ' is-warn' : '');
        return '<span class="tralla-card-badge tralla-withdrawal-wait' + level + '" title="Pronto para retirar desde '
            + attr(formatDate(withdrawalSince(card))) + '"><i class="ti ti-hourglass" aria-hidden="true"></i> '
            + (days <= 0 ? 'hoje' : 'há ' + days + (days === 1 ? ' dia' : ' dias')) + '</span>';
    }

    function slaBadges(card) {
        var sla = card && card.sla;
        if (!sla || !sla.priority) {
            return '';
        }
        var html = '<span class="tralla-card-badge tralla-priority-badge is-' + attr(String(sla.priority).toLowerCase()) + '"'
            + ' title="Prioridade ' + attr(sla.label) + '">' + esc(sla.priority) + '</span>';
        if (sla.next) {
            html += '<span class="tralla-card-badge tralla-sla-badge is-' + attr(sla.next.state) + '"'
                + ' title="' + attr(sla.next.title + ': até ' + formatDate(sla.next.deadline) + ' (' + slaStateLabel(sla.next.state) + ')') + '">'
                + '<i class="ti ' + (sla.next.state === 'overdue' ? 'ti-alarm' : (sla.next.state === 'paused' ? 'ti-player-pause' : 'ti-clock')) + '" aria-hidden="true"></i>'
                + '<span>' + esc(sla.next.state === 'overdue' ? 'Atrasado'
                    : (sla.next.state === 'paused' ? 'SLA pausado' : 'até ' + formatDate(sla.next.deadline))) + '</span></span>';
        }
        return html;
    }

    function renderSlaBlock(card) {
        var sla = card && card.sla;
        if (!sla || !sla.priority) {
            return '';
        }
        var rows = (sla.steps || []).map(function (step) {
            var when = step.met_at
                ? 'Em ' + formatDate(step.met_at)
                : (step.deadline ? 'Até ' + formatDate(step.deadline) : step.span);
            return '<div class="tralla-sla-row is-' + attr(step.state) + '">'
                + '<div><strong>' + esc(step.title) + '</strong><small>Prazo: ' + esc(step.span) + '</small></div>'
                + '<div class="tralla-sla-when"><span>' + esc(when) + '</span>'
                + '<small data-sla-clock data-sla-start="' + attr(sla.start || '') + '" data-sla-deadline="'
                + attr(step.deadline || '') + '" data-sla-met="' + attr(step.met_at || '') + '"'
                + (step.state === 'paused' ? ' data-sla-paused="1"' : '') + '></small>'
                + '<em>' + esc(slaStateLabel(step.state)) + '</em></div></div>';
        }).join('');
        return '<div class="tralla-card tralla-sla-card"><h3>Prioridade e SLA</h3>'
            + '<div class="tralla-sla-priority is-' + attr(String(sla.priority).toLowerCase()) + '">' + esc(sla.label) + '</div>'
            + (sla.start ? '<small class="tralla-sla-start">Contando desde ' + esc(formatDate(sla.start)) + '</small>' : '')
            + '<div class="tralla-sla-rows">' + rows + '</div></div>';
    }

    function transferDialog(card, direct) {
        var targets = Array.isArray(card.transfer_targets) ? card.transfer_targets : [];
        return new Promise(function (resolve) {
            var uid = 'tralla-transfer-' + Date.now();
            var previousFocus = document.activeElement;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-backdrop></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog tralla-priority-dialog tralla-transfer-dialog" role="dialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-arrows-exchange"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">Transferir card</h2>'
                + '<p class="tralla-dialog-message">Escolha para onde o card vai. '
                + (direct ? 'Como aprovador, a transferência vale na hora.' : 'A transferência passa por aprovação.') + '</p>'
                + '</div></div>'
                + '<div class="tralla-confirm-card"><span>Card</span><strong><span class="tralla-confirm-code">'
                + esc(displayCardCode(card.code, card.id)) + '</span> ' + esc(card.name) + '</strong></div>'
                + '<div class="tralla-priority-options" role="radiogroup" aria-label="Destino">'
                + '<label class="tralla-priority-option"><input type="radio" name="' + uid + '-target" value="pending">'
                + '<span class="tralla-priority-tag"><i class="ti ti-inbox"></i></span>'
                + '<span class="tralla-priority-text"><strong>Pendente</strong><small>Volta para a lista Pendente, sem técnico, para outro pegar.</small></span></label>'
                + '<label class="tralla-priority-option"><input type="radio" name="' + uid + '-target" value="technician"' + (targets.length ? '' : ' disabled') + '>'
                + '<span class="tralla-priority-tag"><i class="ti ti-user"></i></span>'
                + '<span class="tralla-priority-text"><strong>Técnico</strong><small>'
                + (targets.length ? 'Passa o card para outro técnico do quadro.' : 'Não há outros técnicos neste quadro.') + '</small></span></label>'
                + '</div>'
                + '<label class="tralla-field" data-transfer-user-field hidden>'
                + '<span>Técnico</span><select data-transfer-user><option value="">Selecione o técnico</option>'
                + targets.map(function (target) {
                    return '<option value="' + Number(target.id) + '">' + esc(target.name) + '</option>';
                }).join('')
                + '</select></label>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Cancelar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm disabled>'
                + '<i class="ti ti-arrows-exchange" aria-hidden="true"></i> Continuar</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var userField = layer.querySelector('[data-transfer-user-field]');
            var userEl = layer.querySelector('[data-transfer-user]');
            var finished = false;
            function selected() {
                var checked = layer.querySelector('input[type="radio"]:checked');
                return checked ? checked.value : '';
            }
            function finish(value) {
                if (finished) { return; }
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(value);
            }
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(null); }
            }
            function ready() {
                var target = selected();
                userField.hidden = target !== 'technician';
                confirmEl.disabled = !target || (target === 'technician' && !userEl.value);
            }
            layer.querySelectorAll('input[type="radio"]').forEach(function (radio) {
                radio.addEventListener('change', ready);
            });
            userEl.addEventListener('change', ready);
            confirmEl.addEventListener('click', function () {
                if (!confirmEl.disabled) {
                    finish({ target: selected(), users_id: selected() === 'technician' ? Number(userEl.value) : 0 });
                }
            });
            layer.querySelector('[data-dialog-backdrop]').addEventListener('click', function () { finish(null); });
            layer.querySelector('[data-dialog-cancel]').addEventListener('click', function () { finish(null); });
            document.addEventListener('keydown', onKeydown, true);
            window.setTimeout(function () {
                var first = layer.querySelector('input[type="radio"]');
                if (first) { first.focus(); }
            }, 30);
        });
    }

    function backupChecklist(card) {
        if (!card) { return ''; }
        var machines = Number(card.stage) === 2 && card.parent ? (card.parent.machines || []) : (card.machines || []);
        if (!machines.length) { return ''; }
        return '<details class="tralla-release-backup"><summary><i class="ti ti-database-export" aria-hidden="true"></i> Precisam de backup? <em>(' + machines.length + ' máquinas · clique para abrir)</em></summary>'
            + '<small>Marque as máquinas que precisam de backup. Elas ficam roxas no card depois de liberar.</small>'
            + '<div class="tralla-release-backup-list">' + machines.map(function (machine, index) {
                return '<label class="tralla-check"><input type="checkbox" data-release-backup value="' + Number(machine.id) + '"'
                    + (Number(machine.needs_backup) === 1 ? ' checked' : '') + '> ' + esc(machineDisplayTitle(machine, index + 1))
                    + (machine.model_name ? ' <small>' + esc(machine.model_name) + '</small>' : '') + '</label>';
            }).join('') + '</div></details>';
    }

    function currentCrm(card) {
        return String(((card && card.pause_codes) || {}).crm_code || '').trim();
    }

    /** Opções "Manter" e "Mudar" para o card que já tem CRM. */
    function crmChoiceHtml(uid, crm, icons) {
        function tag(icon) {
            return icons ? '<span class="tralla-priority-tag" aria-hidden="true"><i class="ti ' + icon + '"></i></span>' : '';
        }
        return '<div class="tralla-priority-options" data-crm-choice style="margin-bottom:24px" role="radiogroup" aria-label="CRM">'
            + '<label class="tralla-priority-option"><input type="radio" name="' + uid + '-crm" value="keep">' + tag('ti-check')
            + '<span class="tralla-priority-text"><strong>Manter o CRM atual</strong><small>' + esc(crm) + '</small></span></label>'
            + '<label class="tralla-priority-option"><input type="radio" name="' + uid + '-crm" value="change">' + tag('ti-pencil')
            + '<span class="tralla-priority-text"><strong>Mudar o CRM</strong><small>O atual fica registrado no histórico</small></span></label>'
            + '</div>';
    }

    /** Card que já tem CRM: pergunta se mantém ou muda. Devolve o código escolhido ou null (cancelou). */
    function crmDialog(card, title) {
        var crm = currentCrm(card);
        return new Promise(function (resolve) {
            var uid = 'tralla-crm-' + Date.now();
            var previousFocus = document.activeElement;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-cancel></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog tralla-priority-dialog tralla-transfer-dialog" role="dialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-id"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<span class="tralla-confirm-eyebrow">' + esc(title) + '</span>'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">Este card já tem CRM</h2>'
                + '<p class="tralla-dialog-message">Quer manter o CRM atual ou mudar?</p>'
                + '</div></div>'
                + '<div class="tralla-confirm-card"><span>Card</span><strong><span class="tralla-confirm-code">'
                + esc(displayCardCode(card.code, card.id)) + '</span> ' + esc(card.name) + '</strong></div>'
                + crmChoiceHtml(uid, crm, true)
                + '<label class="tralla-field" style="display:none" data-crm-new><span>Novo Código CRM <strong aria-hidden="true">*</strong></span>'
                + '<input type="text" maxlength="100"></label>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Cancelar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm disabled>Continuar</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var inputEl = layer.querySelector('[data-crm-new] input');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var finished = false;
            function choice() {
                var checked = layer.querySelector('[data-crm-choice] input:checked');
                return checked ? checked.value : '';
            }
            function code() { return choice() === 'keep' ? crm : (choice() === 'change' ? inputEl.value.trim() : ''); }
            function ready() { confirmEl.disabled = !code(); }
            function finish(value) {
                if (finished) { return; }
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(value);
            }
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(null); }
                if (event.key === 'Enter' && event.target === inputEl && code()) { event.preventDefault(); finish(code()); }
            }
            layer.querySelectorAll('[data-crm-choice] input').forEach(function (radio) {
                radio.addEventListener('change', function () {
                    layer.querySelector('[data-crm-new]').style.display = choice() === 'change' ? 'block' : 'none';
                    layer.querySelector('[data-crm-choice]').style.marginBottom = choice() === 'change' ? '18px' : '24px';
                    if (choice() === 'change') { inputEl.focus(); }
                    ready();
                });
            });
            inputEl.addEventListener('input', ready);
            confirmEl.addEventListener('click', function () { if (code()) { finish(code()); } });
            layer.querySelectorAll('[data-dialog-cancel]').forEach(function (el) {
                el.addEventListener('click', function () { finish(null); });
            });
            document.addEventListener('keydown', onKeydown, true);
            window.setTimeout(function () {
                var first = layer.querySelector('[data-crm-choice] input');
                if (first) { first.focus(); }
            }, 30);
        });
    }

    /** Prioridades que podem ser escolhidas agora (a P5 só no período de inventário). */
    function selectablePriorities() {
        return (Array.isArray(labels.priorities) ? labels.priorities : []).filter(function (item) {
            return item.selectable !== false;
        });
    }

    function priorityDialog(card) {
        var savedCrm = currentCrm(card);
        var list = selectablePriorities();
        // P5 (inventário): o SuperAdmin pode já encaminhar o card a um técnico ao liberar.
        var releaseTechs = state.board && state.board.can_defer_call
            ? (state.technicians || []).filter(function (item) { return Number(item.id) > 0; }) : [];
        return new Promise(function (resolve) {
            var uid = 'tralla-priority-' + Date.now();
            var previousFocus = document.activeElement;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-backdrop></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog tralla-priority-dialog" role="dialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-flag"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<span class="tralla-confirm-eyebrow">Aprovação</span>'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">Definir prioridade e liberar</h2>'
                + '<p class="tralla-dialog-message">Escolha a prioridade. Ao liberar, o card fica disponível para Pegar e os prazos começam a contar.</p>'
                + '</div></div>'
                + (card ? '<div class="tralla-confirm-card"><span>Card</span><strong><span class="tralla-confirm-code">'
                    + esc(displayCardCode(card.code, card.id)) + '</span> ' + esc(card.name) + '</strong></div>' : '')
                + '<div class="tralla-priority-options" data-priority-choice role="radiogroup" aria-label="Prioridade">'
                + list.map(function (item) {
                    return '<label class="tralla-priority-option is-' + attr(String(item.key).toLowerCase()) + '">'
                        + '<input type="radio" name="' + uid + '-priority" value="' + attr(item.key) + '">'
                        + '<span class="tralla-priority-tag">' + esc(item.key) + '</span>'
                        + '<span class="tralla-priority-text"><strong>' + esc(item.name) + '</strong>'
                        + '<small>1º atendimento: ' + esc(item.first) + ' · Paliativa: ' + esc(item.palliative)
                        + ' · Definitiva: ' + esc(item.definitive) + '</small></span></label>';
                }).join('')
                + '</div>'
                + (releaseTechs.length
                    ? '<label class="tralla-field" data-release-tech-field hidden style="margin:0 0 16px">'
                        + '<span>Encaminhar para técnico (opcional)</span>'
                        + '<select class="tralla-select" data-release-tech><option value="">Não encaminhar: fica no Pendente para Pegar</option>'
                        + releaseTechs.map(function (item) { return '<option value="' + Number(item.id) + '">' + esc(item.name) + '</option>'; }).join('')
                        + '</select></label>'
                    : '')
                + (state.board && state.board.can_defer_call
                    ? '<label class="tralla-priority-seintec"><input type="checkbox" data-approval-seintec>'
                        + '<span class="tralla-priority-seintec-icon" aria-hidden="true"><i class="ti ti-school"></i></span>'
                        + '<span class="tralla-priority-seintec-text"><strong>Seintec/Estagiário</strong>'
                        + '<small>Marque para liberar sem informar o CRM</small></span></label>'
                    : '')
                + backupChecklist(card)
                + (savedCrm ? crmChoiceHtml(uid, savedCrm) : '')
                + '<label class="tralla-field" style="display:' + (savedCrm ? 'none' : 'block') + ';margin:16px 0 0" data-approval-code-field>'
                + '<span>CRM <strong aria-hidden="true" data-approval-code-required>*</strong></span>'
                + '<input type="text" data-approval-code maxlength="255" required placeholder="Informe o CRM para liberar"></label>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Cancelar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm disabled>'
                + '<i class="ti ti-lock-open" aria-hidden="true"></i> Liberar com esta prioridade</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var crmEl = layer.querySelector('[data-approval-code]');
            var seintecEl = layer.querySelector('[data-approval-seintec]');
            var techField = layer.querySelector('[data-release-tech-field]');
            var techEl = layer.querySelector('[data-release-tech]');
            var finished = false;
            function chosenTech() { return techField && !techField.hidden && techEl.value ? Number(techEl.value) : 0; }
            function crmOptional() { return !!(seintecEl && seintecEl.checked); }
            function selected() {
                var checked = layer.querySelector('[data-priority-choice] input:checked');
                return checked ? checked.value : '';
            }
            function finish(value) {
                if (finished) { return; }
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(value);
            }
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(null); }
            }
            function crmChoice() {
                var checked = layer.querySelector('[data-crm-choice] input:checked');
                return checked ? checked.value : '';
            }
            function crmValue() { return crmChoice() === 'keep' ? savedCrm : crmEl.value.trim(); }
            function ready() {
                // Com CRM gravado é preciso escolher, para a liberação da Seintec não apagar sem querer.
                confirmEl.disabled = !selected() || (savedCrm !== '' && !crmChoice()) || (!crmOptional() && !crmValue());
            }
            if (seintecEl) {
                seintecEl.addEventListener('change', function () {
                    var optional = crmOptional();
                    crmEl.required = !optional;
                    crmEl.placeholder = optional ? 'CRM (opcional)' : 'Informe o CRM para liberar';
                    layer.querySelector('[data-approval-code-required]').hidden = optional;
                    ready();
                });
            }
            layer.querySelectorAll('input[type="radio"]').forEach(function (radio) {
                radio.addEventListener('change', function () {
                    if (techField) { techField.hidden = selected() !== 'P5'; }
                    if (savedCrm) {
                        layer.querySelector('[data-approval-code-field]').style.display = crmChoice() === 'change' ? 'block' : 'none';
                        layer.querySelector('[data-crm-choice]').style.marginBottom = crmChoice() === 'change' ? '0' : '24px';
                        if (radio.value === 'change') { crmEl.focus(); }
                    }
                    ready();
                });
            });
            crmEl.addEventListener('input', ready);
            confirmEl.addEventListener('click', function () {
                if (confirmEl.disabled) { return; }
                var backupBoxes = layer.querySelectorAll('[data-release-backup]');
                finish({
                    priority: selected(), code: crmValue(), seintec: crmOptional(), technician_id: chosenTech(),
                    backup_ids: backupBoxes.length ? Array.prototype.filter.call(backupBoxes, function (box) { return box.checked; })
                        .map(function (box) { return Number(box.value); }) : null
                });
            });
            layer.querySelector('[data-dialog-backdrop]').addEventListener('click', function () { finish(null); });
            layer.querySelector('[data-dialog-cancel]').addEventListener('click', function () { finish(null); });
            document.addEventListener('keydown', onKeydown, true);
            window.setTimeout(function () {
                var first = layer.querySelector('input[type="radio"]');
                if (first) { first.focus(); }
            }, 30);
        });
    }

    function finalizePendingDialog(machines) {
        var pendingRows = [];
        var readyCount = 0;
        machines.forEach(function (machine, index) {
            if (machine.status === 'pending') {
                pendingRows.push('<li>' + esc(machineDisplayTitle(machine, index + 1)) + '</li>');
            } else {
                readyCount++;
            }
        });
        var plural = pendingRows.length > 1;
        return new Promise(function (resolve) {
            var uid = 'tralla-finalize-pending-' + Date.now();
            var previousFocus = document.activeElement;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-cancel></div>'
                + '<div class="tralla-modal tralla-dialog tralla-confirm-dialog tralla-finalize-pending-dialog" role="alertdialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-alert-triangle"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<span class="tralla-confirm-eyebrow">Antes de finalizar</span>'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">'
                + (plural ? 'Ainda há ' + pendingRows.length + ' máquinas pendentes' : 'Ainda há 1 máquina pendente') + '</h2>'
                + '<p class="tralla-dialog-message">' + (plural ? 'Elas não estão prontas' : 'Ela não está pronta')
                + ' para a retirada. Se você finalizar agora, este card segue sem ' + (plural ? 'elas' : 'ela') + '.</p>'
                + '</div></div>'
                + '<div class="tralla-finalize-pending-flow">'
                + '<section class="is-pending"><h3><i class="ti ti-clock" aria-hidden="true"></i> Vai para um card novo, em aprovação</h3>'
                + '<ul>' + pendingRows.join('') + '</ul></section>'
                + '<section class="is-ready"><h3><i class="ti ti-package-export" aria-hidden="true"></i> Segue para Retirada</h3>'
                + '<p>' + readyCount + (readyCount > 1 ? ' máquinas deste card' : ' máquina deste card') + '</p></section>'
                + '</div>'
                + '<p class="tralla-finalize-pending-note">O card novo recebe um número próprio e vai para aprovação, onde são definidos a prioridade, o SLA e o CRM.</p>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Voltar e revisar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm>'
                + '<i class="ti ti-check" aria-hidden="true"></i> Finalizar e criar card novo</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var finished = false;
            function finish(value) {
                if (finished) { return; }
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(value);
            }
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); }
            }
            document.addEventListener('keydown', onKeydown, true);
            layer.querySelectorAll('[data-dialog-cancel]').forEach(function (el) {
                el.addEventListener('click', function () { finish(false); });
            });
            layer.querySelector('[data-dialog-confirm]').addEventListener('click', function () { finish(true); });
            window.setTimeout(function () { layer.querySelector('[data-dialog-confirm]').focus(); }, 30);
        });
    }

    function changePriorityDialog(card) {
        var list = selectablePriorities();
        var start = card && card.sla && card.sla.start ? formatDate(card.sla.start) : '';
        return new Promise(function (resolve) {
            var uid = 'tralla-change-priority-' + Date.now();
            var previousFocus = document.activeElement;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-cancel></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog tralla-priority-dialog" role="dialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-flag"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">Alterar prioridade</h2>'
                + '<p class="tralla-dialog-message">O SLA não recomeça' + (start ? ': continua contando desde ' + esc(start) : '')
                + '. Os prazos passam a seguir a nova prioridade.</p>'
                + '</div></div>'
                + '<div class="tralla-priority-options" role="radiogroup" aria-label="Prioridade">'
                + list.map(function (item) {
                    return '<label class="tralla-priority-option is-' + attr(String(item.key).toLowerCase()) + '">'
                        + '<input type="radio" name="' + uid + '-priority" value="' + attr(item.key) + '"'
                        + (item.key === card.priority ? ' checked' : '') + '>'
                        + '<span class="tralla-priority-tag">' + esc(item.key) + '</span>'
                        + '<span class="tralla-priority-text"><strong>' + esc(item.name) + '</strong>'
                        + '<small>1º atendimento: ' + esc(item.first) + ' · Paliativa: ' + esc(item.palliative)
                        + ' · Definitiva: ' + esc(item.definitive) + '</small></span></label>';
                }).join('')
                + '</div>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Cancelar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm disabled>'
                + '<i class="ti ti-check" aria-hidden="true"></i> Alterar prioridade</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var finished = false;
            function selected() {
                var checked = layer.querySelector('input[type="radio"]:checked');
                return checked ? checked.value : '';
            }
            function finish(value) {
                if (finished) { return; }
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                layer.remove();
                if (!document.querySelector('.tralla-dialog-layer')) {
                    document.body.classList.remove('tralla-dialog-open');
                }
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(value);
            }
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(null); }
            }
            document.addEventListener('keydown', onKeydown, true);
            layer.querySelectorAll('input[type="radio"]').forEach(function (radio) {
                radio.addEventListener('change', function () { confirmEl.disabled = selected() === card.priority; });
            });
            layer.querySelectorAll('[data-dialog-cancel]').forEach(function (el) {
                el.addEventListener('click', function () { finish(null); });
            });
            confirmEl.addEventListener('click', function () { if (!confirmEl.disabled) { finish(selected()); } });
            window.setTimeout(function () {
                var first = layer.querySelector('input[type="radio"]:checked') || layer.querySelector('input[type="radio"]');
                if (first) { first.focus(); }
            }, 30);
        });
    }

    function finalizeRequirements(card) {
        var requirements = { general: [], machines: [] };
        var machines = Array.isArray(card.machines) ? card.machines : [];
        if (card.is_locked) {
            requirements.general.push('Aguarde o desbloqueio deste card.');
        }
        if (card.workflow_type === 'call' && machines.length === 0) {
            if (!String(card.service_report || '').trim()) {
                requirements.general.push('Registre e salve o relatório do atendimento.');
            }
        } else if (machines.length === 0) {
            requirements.general.push('Adicione ao menos uma máquina ao card.');
        } else {
            machines.forEach(function (machine, index) {
                var missing = [];
                if (['done', 'not_repairable', 'warranty', 'damaged', 'pending'].indexOf(machine.status) < 0) {
                    missing.push('Escolher o status (Pendente, Concluído, Inservível, Garantia ou Danificado)');
                } else if (card.workflow_type === 'call' && machine.status === 'pending') {
                    missing.push('Escolher Concluído, Inservível, Garantia ou Danificado; Chamados não aceitam Pendente');
                }
                if (!String(machine.report || '').trim()) { missing.push('Preencher o relatório técnico'); }
                if (!Number(machine.service_done)) { missing.push('Marcar Serviço realizado'); }
                if (missing.length) {
                    requirements.machines.push({ title: machineDisplayTitle(machine, index + 1), missing: missing });
                }
            });
            if (!machines.some(function (machine) {
                return machine.status === 'done' || machine.status === 'not_repairable' || machine.status === 'warranty' || machine.status === 'damaged';
            })) {
                requirements.general.push('Deixe ao menos uma máquina com status Concluído, Inservível, Garantia ou Danificado.');
            }
        }
        if (!(card.permissions || {}).edit_machines && (requirements.general.length || requirements.machines.length)) {
            requirements.general.push(card.workflow_type === 'call' && machines.length === 0
                ? 'Somente o técnico responsável pode registrar o relatório do atendimento.'
                : 'Somente o técnico responsável pode completar os dados das máquinas.');
        } else if (!requirements.general.length && !requirements.machines.length && !(card.permissions || {}).finalize) {
            requirements.general.push('Seu perfil não tem permissão para finalizar este card.');
        }
        return requirements;
    }

    function finalizeBlockedReason(card) {
        var requirements = finalizeRequirements(card);
        return requirements.general[0]
            || (requirements.machines[0] && (requirements.machines[0].title + ': ' + requirements.machines[0].missing[0] + '.'))
            || 'Este card ainda não pode ser finalizado.';
    }

    function showFinalizeRequirements(card) {
        var requirements = finalizeRequirements(card);
        var total = requirements.general.length + requirements.machines.reduce(function (count, machine) {
            return count + machine.missing.length;
        }, 0);
        var html = '<div class="tralla-finalize-requirements">'
            + '<strong>' + total + ' pendência' + (total === 1 ? '' : 's') + ' para resolver</strong>';
        if (requirements.general.length) {
            html += '<ul>' + requirements.general.map(function (item) {
                return '<li>' + esc(item) + '</li>';
            }).join('') + '</ul>';
        }
        requirements.machines.forEach(function (machine) {
            html += '<section><h3><i class="ti ti-device-desktop" aria-hidden="true"></i> '
                + esc(machine.title) + '</h3><ul>' + machine.missing.map(function (item) {
                    return '<li>' + esc(item) + '</li>';
                }).join('') + '</ul></section>';
        });
        html += '</div>';
        return openPluginDialog({
            mode: 'info',
            title: 'O que falta para finalizar?',
            message: 'Complete os itens abaixo para liberar o botão Finalizar.',
            confirmLabel: 'Entendi',
            icon: 'ti-list-check',
            tone: 'danger',
            detailsHtml: html
        });
    }

    function renderSideActions(card) {
        var permissions = card.permissions || {};
        var buttons = '';
        var note = '';

        if (permissions.take) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="take">'
                + '<i class="ti ti-hand-stop"></i> Pegar para mim</button>';
        }
        if (permissions.assign_technician) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="assign_technician">'
                + '<i class="ti ti-user-plus"></i> Atribuir técnico</button>';
        }

        if (permissions.request_call_release) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="request_call_release">'
                + '<i class="ti ti-lock-open"></i> Solicitar liberação</button>';
        }

        if (card.status === 'in_progress' && Number(card.stage) === 1) {
            var finalizeLabel = 'Finalizar ' + (card.workflow_type === 'call' ? 'chamado' : 'manutenção');
            if (permissions.finalize) {
                buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="finalize">'
                    + '<i class="ti ti-checkup-list"></i> ' + finalizeLabel + '</button>';
            } else {
                note = finalizeBlockedReason(card);
                buttons += '<button type="button" class="tralla-btn tralla-btn-primary tralla-finalize-blocked"'
                    + ' data-finalize-requirements aria-disabled="true" title="' + attr(note) + '">'
                    + '<i class="ti ti-checkup-list"></i> ' + finalizeLabel + '</button>';
            }
        }

        if (card.status === 'withdrawal' && Number(card.stage) === 1 && card.assignature_url) {
            buttons += '<a class="tralla-btn tralla-btn-sign" data-withdrawal-action href="'
                + attr(withdrawalBatchUrl(withdrawalSelectedCards()) || card.assignature_url)
                + '" target="_blank" rel="noopener noreferrer"><i class="ti ti-signature"></i> <span data-withdrawal-action-label>Assinar</span></a>';
        }

        if (permissions.acknowledge_whatsapp) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="whatsapp_ack">'
                + '<i class="ti ti-circle-check"></i> Chamado Criado</button>';
        }

        if (permissions.approve) {
            var kind = approvalKind(card);
            var approveLabel = kind === 'deletion'
                ? 'Aprovar exclusão'
                : (kind === 'edit' ? 'Aprovar edição' : (kind === 'split' ? 'Aprovar separação'
                    : (kind === 'call_release' ? 'Definir prioridade e liberar' : 'Aprovar')));
            var rejectLabel = kind === 'deletion'
                ? 'Recusar exclusão'
                : (kind === 'edit' ? 'Recusar edição' : (kind === 'split' ? 'Recusar separação'
                    : (kind === 'call_release' ? 'Não liberar' : 'Reprovar')));
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="approve">'
                + '<i class="ti ti-shield-check"></i> ' + approveLabel + '</button>';
            buttons += '<button type="button" class="tralla-btn tralla-btn-danger" data-card-action="reject">'
                + '<i class="ti ti-shield-x"></i> ' + rejectLabel + '</button>';
        }

        if (permissions.publish_draft) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="publish_draft">'
                + '<i class="ti ti-eye-check"></i> Publicar rascunho</button>';
        }
        if (permissions.make_draft) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="make_draft">'
                + '<i class="ti ti-file-pencil"></i> Transformar em rascunho</button>';
        }
        if (permissions.change_priority) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="change_priority">'
                + '<i class="ti ti-flag"></i> Alterar prioridade</button>';
        }
        if (permissions.request_pause) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="pause">'
                + '<i class="ti ti-player-pause"></i> Pausar</button>';
        }
        if (permissions.request_resume) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="resume">'
                + '<i class="ti ti-player-play"></i> Despausar</button>';
        }
        if (permissions.transfer_direct) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="transfer_direct">'
                + '<i class="ti ti-arrows-exchange"></i> Transferir</button>';
        }
        if (permissions.transfer) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="transfer">'
                + '<i class="ti ti-arrows-exchange"></i> Transferir card</button>';
        }
        if (permissions.request_takeover) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="takeover">'
                + '<i class="ti ti-hand-grab"></i> Pegar card</button>';
        }

        if (permissions.split) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="split">'
                + '<i class="ti ti-git-branch"></i> Separar card</button>';
        }

        if (permissions.edit_request) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="edit">'
                + '<i class="ti ti-pencil"></i> Solicitar edição</button>';
        } else if (permissions.tablet_edit) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="edit">'
                + '<i class="ti ti-pencil"></i> Editar</button>';
        }

        if (permissions.copy_crm_text) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="copy_crm" title="Copia o texto para abrir o chamado no CRM">'
                + '<i class="ti ti-copy"></i> Copiar texto do CRM</button>';
        }

        if (permissions.withdraw) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-primary" data-card-action="withdraw">'
                + '<i class="ti ti-package-export"></i> Confirmar retirada</button>';
        }

        if (permissions.revert_finalization) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="revert_finalization">'
                + '<i class="ti ti-arrow-back-up"></i> Reverter finalização</button>';
        }

        if (permissions.request_deletion) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-danger" data-card-action="delete">'
                + '<i class="ti ti-trash"></i> Excluir card</button>';
        }

        if (!buttons && !note) {
            note = card.is_locked
                ? 'Este card está bloqueado enquanto aguarda uma ação de fluxo.'
                : 'Nenhuma ação disponível para o seu perfil neste estado.';
        }

        // Disponível para todos que veem o card, em qualquer etapa.
        if (finishedCrmMachines(card).length || String(((Number(card.stage) === 2 && card.parent) || card).service_report || '').trim()) {
            buttons += '<button type="button" class="tralla-btn tralla-btn-ghost" data-card-action="copy_crm_finished"'
                + ' title="Copia a situação e o relatório de todas as máquinas">'
                + '<i class="ti ti-clipboard-text"></i> Copiar texto Finalizado CRM</button>';
        }

        return '<div class="tralla-card"><h3>Ações</h3>'
            + '<div class="tralla-form">' + buttons + '</div>'
            + (note ? '<p class="tralla-muted" style="font-size:11px;margin-top:8px">' + esc(note) + '</p>' : '')
            + '</div>';
    }

    function refreshSideActions() {
        if (!activeCard) {
            return;
        }
        var aside = modalRoot.querySelector('.tralla-detail-side');
        if (aside) {
            aside.innerHTML = renderSide(activeCard);
        }
    }

    function renderHistory(card) {
        if (!Array.isArray(card.history) || !card.history.length) {
        return '<section class="tralla-detail-section"><h3><i class="ti ti-history"></i> Histórico</h3>'
            + '<p class="tralla-empty-mini">Sem histórico registrado.</p></section>';
        }

        return '<section class="tralla-detail-section"><h3><i class="ti ti-history"></i> Histórico</h3>'
            + '<div class="tralla-history">'
            + card.history.map(function (entry) {
                return '<div class="tralla-history-item">'
                    + '<div class="tralla-history-dot"><span class="tralla-avatar">' + esc(initials(entry.user_name || 'Sistema')) + '</span></div>'
                    + '<div class="tralla-history-body">'
                    + '<strong>' + (entry.card_code ? '<span class="tralla-history-card">'
                        + esc(displayCardCode(entry.card_code, entry.card_id)) + '</span> ' : '')
                    + esc(entry.action_label || entry.action) + '</strong>'
                    + '<small>' + esc(entry.user_name || 'Sistema') + ' · ' + esc(entry.date_formatted || formatDate(entry.date_creation)) + '</small>'
                    + (entry.details ? '<p>' + esc(entry.details) + '</p>' : '')
                    + '</div></div>';
            }).join('')
            + '</div></section>';
    }

    var serviceDoneStatuses = { pending: true, done: true, not_repairable: true, warranty: true, damaged: true };

    function serviceDoneAllowed(status) {
        return !!serviceDoneStatuses[String(status || 'in_progress')];
    }

    function serviceDoneCheck(attrName, machine, extra) {
        var allowed = serviceDoneAllowed(machine.status);
        return '<label class="tralla-check" data-service-done-wrap' + (allowed ? '' : ' hidden') + '>'
            + '<input type="checkbox" ' + attrName + '="service_done" value="1"'
            + (allowed && Number(machine.service_done) ? ' checked' : '') + (extra || '') + '> Serviço realizado</label>';
    }

    // Ao trocar o status, mostra/esconde "Serviço realizado" antes do salvamento automático.
    document.addEventListener('change', function (event) {
        var select = event.target.closest('[data-machine-field="status"], [data-edit-field="status"]');
        if (!select) { return; }
        var row = select.closest('[data-machine-id], [data-edit-machine], [data-edit-new-machine]');
        var wrap = row ? row.querySelector('[data-service-done-wrap]') : null;
        if (!wrap) { return; }
        var allowed = serviceDoneAllowed(select.value);
        wrap.hidden = !allowed;
        if (!allowed) {
            var box = wrap.querySelector('input[type="checkbox"]');
            if (box) { box.checked = false; }
        }
    }, true);

    function machineStatusOptions(selected) {
        selected = selected || 'in_progress';
        var options = '';
        Object.keys(labels.machine_choices || {}).forEach(function (value) {
            options += '<option value="' + attr(value) + '"' + (value === selected ? ' selected' : '') + '>'
                + esc(labels.machine_choices[value]) + '</option>';
        });
        return options;
    }

    // A opção vazia só aparece enquanto não há avaliação: depois dá para trocar, não apagar.
    function technicalRatingOptions(selected) {
        var choices = labels.technical_ratings || {};
        return (choices[selected] ? '' : '<option value="" selected>Selecione...</option>')
            + Object.keys(choices).map(function (value) {
                return '<option value="' + attr(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(choices[value]) + '</option>';
            }).join('');
    }

    function machineProgress(machines) {
        var total = machines.length;
        var filled = machines.filter(function (machine) {
            var report = String(machine.report || '').trim();
            return machine.is_filled
                || (report !== '' && !!machine.service_done && (machine.status === 'done' || machine.status === 'not_repairable' || machine.status === 'warranty' || machine.status === 'damaged' || machine.status === 'pending'));
        }).length;
        return {
            total: total,
            filled: filled,
            percent: total ? Math.round((filled / total) * 100) : 0
        };
    }

    /* ----------------------------------------- vínculo com ativos do GLPI */

    function assetTypes() {
        return state.asset_types && !Array.isArray(state.asset_types) ? state.asset_types : {};
    }

    function assetSummary(asset) {
        var parts = [];
        if (asset.otherserial) { parts.push('Patrimônio ' + asset.otherserial); }
        if (asset.serial) { parts.push('Série ' + asset.serial); }
        if (asset.model) { parts.push(asset.model); }
        if (asset.entity) { parts.push(String(asset.entity).split(' > ').pop()); }
        return parts.join(' · ');
    }

    function assetBox(machine, canEdit) {
        var asset = machine.asset;
        var hasTypes = Object.keys(assetTypes()).length > 0;
        if (!asset && (!canEdit || !hasTypes)) { return ''; }
        if (!asset) {
            return '<div class="tralla-asset-link"><button type="button" class="tralla-btn tralla-btn-ghost" data-asset-link="'
                + Number(machine.id) + '"><i class="ti ti-link" aria-hidden="true"></i> Vincular ativo do GLPI</button></div>';
        }
        var previous = Array.isArray(asset.previous) ? asset.previous : [];
        var previousLine = previous.length
            ? '<span class="tralla-asset-prev is-repeat" title="' + attr(previous.map(function (card) {
                return card.code + ' · ' + card.name + ' (' + card.date + ')';
            }).join('\n')) + '"><i class="ti ti-history" aria-hidden="true"></i> Já passou por ' + previous.length
                + (previous.length === 1 ? ' card' : ' cards') + ' de manutenção: '
                + previous.slice(0, 4).map(function (card) { return esc(card.code) + ' (' + esc(card.date) + ')'; }).join(', ')
                + (previous.length > 4 ? ' e mais ' + (previous.length - 4) : '') + '</span>'
            : '<span class="tralla-asset-prev"><i class="ti ti-sparkles" aria-hidden="true"></i> Primeira manutenção deste ativo no Tralla</span>';
        var inv = asset.inventory || null;
        var request = inv && inv.request ? inv.request : null;
        var inventoryLine = !inv ? '' : '<small><i class="ti ti-clipboard-list" aria-hidden="true"></i> No GLPI: <strong>' + esc(inv.state || 'sem status')
            + '</strong> · Inventário: <strong>' + esc(inv.status) + '</strong>' + (inv.locked ? ' · em transferência' : '') + '</small>'
            + (request ? '<small style="color:var(--tr-warning,#b26a00)" title="' + attr(request.reason) + '"><i class="ti ti-school" aria-hidden="true"></i> A escola pediu <strong>'
                + esc(request.status) + '</strong> (' + esc(request.by) + ', ' + esc(request.at) + '), aguardando aprovação'
                + (request.url ? ' · <a href="' + attr(request.url) + '" target="_blank" rel="noopener">Aprovar ou recusar</a>' : '') + '</small>' : '');
        return '<div class="tralla-asset-link is-linked"><i class="ti ti-device-laptop" aria-hidden="true"></i>'
            + '<span class="tralla-asset-link-text"><strong>' + esc(asset.name || ('#' + asset.id)) + '</strong>'
            + ' <small>' + esc(asset.type_label || '') + '</small><small>' + esc(assetSummary(asset)) + '</small>' + inventoryLine + previousLine + '</span>'
            + '<a class="tralla-icon-btn" href="' + attr(asset.url) + '" target="_blank" rel="noopener" title="Abrir o ativo no GLPI"><i class="ti ti-external-link"></i></a>'
            + (canEdit ? '<button type="button" class="tralla-icon-btn" data-asset-link="' + Number(machine.id) + '" title="Trocar ativo"><i class="ti ti-replace"></i></button>'
                + '<button type="button" class="tralla-icon-btn" data-asset-unlink="' + Number(machine.id) + '" title="Desvincular"><i class="ti ti-unlink"></i></button>' : '')
            + '</div>';
    }

    /** Escolhe um ativo (todas as entidades): categoria + busca por nome, modelo, série, patrimônio ou IMEI. */
    function entityNameFor(entityId) {
        var found = (Array.isArray(state.entities) ? state.entities : []).filter(function (entity) {
            return Number(entity.id) === Number(entityId);
        })[0];
        return found ? String(found.name || found.label || '').split(' > ').pop() : '';
    }

    /** entityId > 0: busca só nos ativos dessa entidade (com opção de ampliar para todas). */
    function assetPicker(entityId) {
        var types = assetTypes();
        var entityName = entityId > 0 ? (entityNameFor(entityId) || 'entidade do card') : '';
        return new Promise(function (resolve) {
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-asset-backdrop></div>'
                + '<div class="tralla-modal tralla-dialog tralla-asset-picker" role="dialog" aria-modal="true" aria-label="Vincular ativo">'
                + '<div class="tralla-dialog-head"><span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ti-link"></i></span>'
                + '<div class="tralla-dialog-copy"><h2 class="tralla-dialog-title">Vincular ativo do GLPI</h2>'
                + '<p class="tralla-dialog-message">' + (entityId > 0 ? 'Mostra só os ativos de <strong>' + esc(entityName) + '</strong>.' : 'Busca em todas as entidades.') + ' O histórico de manutenção do ativo recebe os registros deste card.</p>'
                + (entityId > 0 ? '<label class="tralla-check tralla-asset-all"><input type="checkbox" data-asset-all checked> Buscar em todas as entidades</label>' : '')
                + '</div></div>'
                + '<div class="tralla-asset-picker-body">'
                + '<div class="tralla-field"><label>Categoria</label><select data-asset-type><option value="*">Todos</option>'
                + Object.keys(types).map(function (key) { return '<option value="' + attr(key) + '">' + esc(types[key]) + '</option>'; }).join('')
                + '</select></div>'
                + '<div class="tralla-field"><label>Modelo</label><select data-asset-model><option value="0">Todos os modelos</option></select></div>'
                + '<div class="tralla-field"><label>Buscar</label><input type="search" data-asset-query autocomplete="off" '
                + 'placeholder="IMEI, número de série, patrimônio ou nome (mín. 2 letras)"></div>'
                + '<div class="tralla-asset-results" data-asset-results><p class="tralla-muted">Digite para buscar.</p></div></div>'
                + '<div class="tralla-dialog-actions"><button type="button" class="tralla-btn" data-asset-cancel>Cancelar</button></div></div>';
            document.body.appendChild(layer);
            var typeEl = layer.querySelector('[data-asset-type]');
            var queryEl = layer.querySelector('[data-asset-query]');
            var modelEl = layer.querySelector('[data-asset-model]');
            var allEl = layer.querySelector('[data-asset-all]');
            function scopeEntity() { return entityId > 0 && !(allEl && allEl.checked) ? entityId : 0; }
            var resultsEl = layer.querySelector('[data-asset-results]');
            var found = [];
            var timer = 0;
            var seq = 0;
            function finish(value) {
                document.removeEventListener('keydown', onKey, true);
                layer.remove();
                resolve(value);
            }
            function onKey(event) {
                if (event.key === 'Escape') { event.stopPropagation(); finish(null); }
            }
            async function run() {
                var q = queryEl.value.trim();
                var modelId = Number(modelEl.value) || 0;
                if (q.length < 2 && !modelId) { resultsEl.innerHTML = '<p class="tralla-muted">Escolha um modelo ou digite ao menos 2 caracteres.</p>'; return; }
                if (q.length === 1) { q = ''; }
                var mine = ++seq;
                resultsEl.innerHTML = '<p class="tralla-muted">Buscando…</p>';
                try {
                    var list = await api('asset_search', { type: typeEl.value, q: q, model_id: modelId, entity_id: scopeEntity() });
                    if (mine !== seq) { return; }
                    found = Array.isArray(list) ? list : [];
                    var mark = function (text) {
                        var safe = esc(text);
                        if (!q) { return safe; }
                        var escaped = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        return safe.replace(new RegExp(escaped, 'gi'), function (hit) { return '<mark>' + hit + '</mark>'; });
                    };
                    resultsEl.innerHTML = found.length ? found.map(function (asset, index) {
                        var where = (asset.matches || []).map(function (match) {
                            return '<span class="tralla-asset-found">' + esc(match.label) + ': ' + mark(match.value) + '</span>';
                        }).join('');
                        return '<button type="button" class="tralla-asset-result" data-asset-pick="' + index + '">'
                            + '<strong>' + mark(asset.name || ('#' + asset.id)) + '</strong>'
                            + '<small>' + mark(assetSummary(asset)) + '</small>' + where + '</button>';
                    }).join('') : '<p class="tralla-muted">Nenhum ativo encontrado nessa categoria.</p>';
                } catch (error) {
                    if (mine === seq) { resultsEl.innerHTML = '<p class="tralla-muted">' + esc(error.message) + '</p>'; }
                }
            }
            queryEl.addEventListener('input', function () { window.clearTimeout(timer); timer = window.setTimeout(run, 300); });
            async function loadModels() {
                modelEl.innerHTML = '<option value="0">Todos os modelos</option>';
                try {
                    var models = await api('asset_models', { type: typeEl.value, entity_id: scopeEntity() });
                    (Array.isArray(models) ? models : []).forEach(function (model) {
                        var option = document.createElement('option');
                        option.value = String(model.id);
                        option.textContent = model.name;
                        modelEl.appendChild(option);
                    });
                } catch (error) { /* o filtro de modelo é opcional */ }
            }
            typeEl.addEventListener('change', function () { loadModels().then(run); });
            modelEl.addEventListener('change', run);
            if (allEl) { allEl.addEventListener('change', function () { loadModels().then(run); }); }
            loadModels();
            resultsEl.addEventListener('click', function (event) {
                var pick = event.target.closest('[data-asset-pick]');
                if (pick) { finish(found[Number(pick.getAttribute('data-asset-pick'))] || null); }
            });
            layer.querySelector('[data-asset-cancel]').addEventListener('click', function () { finish(null); });
            layer.querySelector('[data-asset-backdrop]').addEventListener('click', function () { finish(null); });
            document.addEventListener('keydown', onKey, true);
            queryEl.focus();
        });
    }

    function renderMachine(machine, canEdit, permissions, sequence, canBulkSelect, awaitingRelease) {
        var id = Number(machine.id);
        var title = machineDisplayTitle(machine, sequence);
        var disabled = canEdit ? '' : ' disabled';
        var backup = Number(machine.needs_backup) === 1;
        var backupClass = backup ? (awaitingRelease ? ' is-backup-pending' : ' is-backup') : '';
        var backupControl = permissions.mark_backup
            ? '<button type="button" class="tralla-backup-toggle' + (backup ? ' is-on' : '') + '" data-machine-backup="' + id
                + '" aria-pressed="' + (backup ? 'true' : 'false') + '" title="' + (backup ? 'Desmarcar backup' : 'Marcar que precisa de backup') + '">'
                + '<i class="ti ti-database-export" aria-hidden="true"></i> ' + (backup ? 'Precisa de backup' : 'Backup?') + '</button>'
            : (backup ? '<span class="tralla-backup-badge"><i class="ti ti-database-export" aria-hidden="true"></i> Precisa de backup</span>' : '');
        var backupSteps = '';
        if (backup && !awaitingRelease && !permissions.mark_backup) {
            var stepInfo = function (at, by) {
                return esc(formatDate(at)) + (by ? ' · ' + esc(by) : '');
            };
            var extracted = machine.backup_extracted_at
                ? '<span class="tralla-backup-step is-done"><i class="ti ti-circle-check" aria-hidden="true"></i> Backup extraído <small>'
                    + stepInfo(machine.backup_extracted_at, machine.backup_extracted_by_name) + '</small></span>'
                : (permissions.backup_steps
                    ? '<button type="button" class="tralla-backup-step-btn" data-backup-step="extracted" data-machine="' + id + '">'
                        + '<i class="ti ti-database-export" aria-hidden="true"></i> Backup extraído</button>'
                    : '<span class="tralla-backup-step"><i class="ti ti-clock" aria-hidden="true"></i> Backup ainda não extraído</span>');
            var done = machine.backup_done_at
                ? '<span class="tralla-backup-step is-done"><i class="ti ti-circle-check" aria-hidden="true"></i> Backup restaurado <small>'
                    + stepInfo(machine.backup_done_at, machine.backup_done_by_name) + '</small></span>'
                : (machine.backup_extracted_at
                    ? (permissions.backup_steps
                        ? '<button type="button" class="tralla-backup-step-btn" data-backup-step="done" data-machine="' + id + '">'
                            + '<i class="ti ti-database-import" aria-hidden="true"></i> Backup restaurado</button>'
                        : '<span class="tralla-backup-step"><i class="ti ti-clock" aria-hidden="true"></i> Backup ainda não restaurado</span>')
                    : '');
            backupSteps = '<div class="tralla-backup-steps">' + extracted + done + '</div>';
        }

        return '<div class="tralla-machine' + backupClass + '" data-machine-id="' + id + '">'
            + '<div class="tralla-machine-head">'
            + '<div class="tralla-machine-title">'
            + '<span data-machine-title-text>' + esc(title) + '</span>'
            + '<small>' + esc(machine.model_name || 'Modelo não informado') + '</small>'
            + '</div>'
            + (canBulkSelect ? '<label class="tralla-machine-select"><input type="checkbox" data-select-machine="' + id
                + '" aria-label="Selecionar ' + attr(title) + '"><span>Selecionar</span></label>' : '')
            + (machine.worked_card_code
                ? '<span class="tralla-machine-worker" title="Feita no card ' + attr(displayCardCode(machine.worked_card_code, machine.worked_card_id))
                    + ' durante a separação"><i class="ti ti-user"></i> ' + esc(machine.worked_by_name || 'Sem técnico')
                    + ' · ' + esc(displayCardCode(machine.worked_card_code, machine.worked_card_id)) + '</span>'
                : '')
            + backupControl
            + '<span class="tralla-pill ' + (machine.is_filled ? 'done' : 'pending') + '">'
            + (machine.is_filled ? 'Preenchida' : 'Pendente') + '</span>'
            + '</div>'
            + backupSteps
            + assetBox(machine, canEdit)
            + '<div class="tralla-machine-grid is-halves">'
            + '<div class="tralla-field"><label>Status</label>'
            + '<select data-machine-field="status"' + disabled + '>' + machineStatusOptions(machine.status || '') + '</select></div>'
            + '<div class="tralla-field"><label>Avaliação Técnica</label>'
            + '<select data-machine-field="technical_rating"' + disabled + '>' + technicalRatingOptions(machine.technical_rating || '') + '</select></div>'
            + '</div>'
            + '<div class="tralla-field" style="margin-top:9px"><label>Relatório técnico</label>'
            + '<textarea class="tralla-machine-report" data-machine-field="report" maxlength="200000"'
            + disabled + ' placeholder="Descreva o diagnóstico e o serviço executado...">' + esc(machine.report || '') + '</textarea></div>'
            + '<div class="tralla-machine-flags">'
            + serviceDoneCheck('data-machine-field', machine, disabled)
            + '<label class="tralla-check"><input type="checkbox" data-machine-field="needs_inventory" value="1"'
            + (Number(machine.needs_inventory) ? ' checked' : '') + disabled + '> Necessita inventariar</label>'
            + '</div></div>';
    }

    function renderMachines(card) {
        var isApproval = Number(card.stage) === 2;
        var machines = isApproval && card.parent
            ? (card.parent.machines || [])
            : (card.machines || []);
        if (isApproval && approvalKind(card) === 'split') {
            var selectedIds = (card.split_machine_ids || []).map(Number);
            machines = machines.filter(function (machine) {
                return selectedIds.indexOf(Number(machine.id)) !== -1;
            });
        }
        var progress = machineProgress(machines);
        var permissions = card.permissions || {};
        var canEdit = !isApproval && !!permissions.edit_machines;
        var bulkTools = canEdit && machines.length > 1
            ? '<div class="tralla-bulk-toolbar">'
                + '<label class="tralla-machine-select"><input type="checkbox" data-select-all-machines>'
                + '<span>Selecionar todas</span></label>'
                + '<span data-bulk-count>0 selecionadas</span>'
                + '</div>'
                + '<div class="tralla-bulk-editor" data-bulk-editor hidden>'
                + '<strong>Editar máquinas selecionadas</strong>'
                + '<p>Marque somente os campos que deseja alterar. O relatório será substituído nas máquinas selecionadas.</p>'
                + '<div class="tralla-bulk-fields">'
                + '<div class="tralla-field"><label class="tralla-check"><input type="checkbox" data-bulk-use="status"> Alterar status</label>'
                + '<select data-bulk-value="status" disabled><option value="__select">Selecione...</option>'
                + machineStatusOptions('') + '</select></div>'
                + '<div class="tralla-field"><label class="tralla-check"><input type="checkbox" data-bulk-use="technical_rating"> Alterar Avaliação Técnica</label>'
                + '<select data-bulk-value="technical_rating" disabled>' + technicalRatingOptions('') + '</select></div>'
                + '<div class="tralla-field tralla-bulk-report"><label class="tralla-check"><input type="checkbox" data-bulk-use="report"> Alterar relatório técnico</label>'
                + '<textarea data-bulk-value="report" maxlength="200000" rows="3" disabled placeholder="Novo relatório para as máquinas selecionadas"></textarea></div>'
                + '<div class="tralla-field"><label class="tralla-check"><input type="checkbox" data-bulk-use="service_done"> Alterar Serviço realizado</label>'
                + '<select data-bulk-value="service_done" disabled><option value="1">Sim</option><option value="0">Não</option></select></div>'
                + '<div class="tralla-field"><label class="tralla-check"><input type="checkbox" data-bulk-use="needs_inventory"> Alterar Necessita inventariar</label>'
                + '<select data-bulk-value="needs_inventory" disabled><option value="1">Sim</option><option value="0">Não</option></select></div>'
                + '</div><button type="button" class="tralla-btn tralla-btn-primary" data-bulk-apply>'
                + '<i class="ti ti-device-floppy"></i> Aplicar às selecionadas</button></div>'
            : '';

        return '<section class="tralla-detail-section">'
            + '<h3><i class="ti ti-device-desktop"></i> Máquinas</h3>'
            + '<div class="tralla-progress-summary" data-progress-summary>'
            + '<div class="tralla-progress' + (progress.percent >= 100 ? ' is-complete' : '') + '">'
            + '<span data-progress-bar style="width:' + progress.percent + '%"></span></div>'
            + '<span data-progress-label>' + progress.filled + '/' + progress.total + '</span>'
            + '</div>'
            + bulkTools
            + (machines.length
                ? machines.map(function (machine, index) {
                    return renderMachine(machine, canEdit, permissions, index + 1, !!bulkTools, !!card.awaiting_release);
                }).join('')
                : '<p class="tralla-empty-mini">Nenhuma máquina cadastrada.</p>')
            + '</section>';
    }

    function renderApproval(card) {
        if (Number(card.stage) !== 2) {
            return '';
        }

        var kind = approvalKind(card);
        var openParent = card.parent
            ? '<button type="button" class="tralla-btn tralla-btn-ghost" data-open-card="' + Number(card.parent.id) + '">'
                + '<i class="ti ti-arrow-up-right"></i> Ver origem</button>'
            : '';
        var parentLine = card.parent
            ? '<small>Card de origem: ' + esc(displayCardCode(card.parent.code, card.parent.id)) + ' — ' + esc(card.parent.name) + '</small>'
            : '';

        if (kind === 'whatsapp') {
            return '<div class="tralla-approval-banner is-call-release">'
                + '<i class="ti ti-brand-whatsapp"></i>'
                + '<div class="tralla-approval-content"><strong>Acompanhamento do chamado aberto pelo WhatsApp</strong>'
                + parentLine
                + '<small>Só para acompanhamento: não há aprovação e o card de origem segue em atendimento. '
                + 'Este card sai daqui quando o de origem for concluído.</small></div>'
                + openParent
                + '</div>';
        }

        if (kind === 'deletion') {
            var reason = card.deletion_reason
                || (card.parent && card.parent.deletion_reason)
                || 'Motivo não informado.';

            return '<div class="tralla-approval-banner is-deletion">'
                + '<i class="ti ti-trash"></i>'
                + '<div class="tralla-approval-content"><strong>Exclusão aguardando aprovação</strong>'
                + parentLine
                + '<small class="tralla-deletion-reason">Motivo: ' + esc(reason) + '</small></div>'
                + openParent
                + '</div>';
        }

        if (kind === 'edit') {
            return '<div class="tralla-approval-banner is-edit">'
                + '<i class="ti ti-pencil"></i>'
                + '<div class="tralla-approval-content"><strong>Edição aguardando aprovação</strong>'
                + parentLine
                + '<small>As alterações só serão aplicadas depois da aprovação.</small>'
                + renderEditDiff(card)
                + '</div>'
                + openParent
                + '</div>';
        }

        if (kind === 'split') {
            return '<div class="tralla-approval-banner is-edit">'
                + '<i class="ti ti-git-branch"></i>'
                + '<div class="tralla-approval-content"><strong>Separação aguardando aprovação</strong>'
                + parentLine
                + '<small>' + Number((card.split_machine_ids || []).length)
                + ' máquina(s) selecionada(s). Confira a lista abaixo antes de decidir.</small></div>'
                + openParent
                + '</div>';
        }

        if (kind === 'transfer' || kind === 'takeover') {
            var request = card.transfer_request || {};
            var destination = request.target === 'pending'
                ? 'Voltar para Pendente, sem técnico'
                : 'Passar para ' + (request.user_name || 'outro técnico');
            return '<div class="tralla-approval-banner is-edit">'
                + '<i class="ti ' + (kind === 'takeover' ? 'ti-hand-grab' : 'ti-arrows-exchange') + '"></i>'
                + '<div class="tralla-approval-content"><strong>'
                + (kind === 'takeover' ? 'Pedido para pegar o card' : 'Transferência aguardando aprovação') + '</strong>'
                + parentLine
                + '<small>Técnico atual: ' + esc(request.from_name || 'sem técnico') + ' · ' + esc(destination) + '</small>'
                + '<small>Ao aprovar, informe o Código CRM.</small></div>'
                + openParent
                + '</div>';
        }

        if (kind === 'pause' || kind === 'resume') {
            return '<div class="tralla-approval-banner is-paused">'
                + '<i class="ti ' + (kind === 'pause' ? 'ti-player-pause' : 'ti-player-play') + '"></i>'
                + '<div class="tralla-approval-content"><strong>'
                + (kind === 'pause' ? 'Pausa aguardando aprovação' : 'Despausa aguardando aprovação') + '</strong>'
                + parentLine
                + (card.pause_request_reason ? '<small>Motivo: ' + esc(card.pause_request_reason) + '</small>' : '')
                + '<small>' + (kind === 'pause'
                    ? 'Ao aprovar, o card fica pausado: ações, lembretes e prazos de SLA ficam suspensos.'
                    : 'Ao aprovar, o card volta a Pendente sem técnico e inicia um novo ciclo de SLA.') + '</small></div>'
                + openParent
                + '</div>';
        }

        if (kind === 'call_release') {
            return '<div class="tralla-approval-banner is-call-release">'
                + '<i class="ti ti-lock-open"></i>'
                + '<div class="tralla-approval-content"><strong>Aguardando prioridade e liberação</strong>'
                + parentLine
                + '<small>Defina a prioridade (P1 a P5). Ao liberar, o card fica disponível para o técnico clicar em Pegar e os prazos de SLA começam a contar.</small></div>'
                + openParent
                + '</div>';
        }

        return '<div class="tralla-approval-banner is-finalization">'
            + '<i class="ti ti-shield-check"></i>'
            + '<div class="tralla-approval-content"><strong>Aguardando aprovação de finalização</strong>'
            + (parentLine || '<small>Aguardando a decisão de um aprovador.</small>')
            + '</div>'
            + openParent
            + '</div>';
    }

    function renderPendingApproval(card) {
        var approvalId = Number(card.pending_approval_id || 0);
        if (!approvalId) {
            return '';
        }

        var kind = String(card.pending_approval_kind || 'maintenance');
        var kindClass = kind === 'deletion' ? 'deletion' : (kind === 'call_release' ? 'call-release'
            : (kind === 'edit' || kind === 'split' || kind === 'transfer' || kind === 'takeover' ? 'edit'
                : (kind === 'pause' || kind === 'resume' ? 'paused' : 'finalization')));
        var label = kind === 'transfer' ? 'Transferência pendente de aprovação'
            : kind === 'takeover' ? 'Pedido para pegar o card pendente de aprovação'
            : kind === 'pause' ? 'Pausa pendente de aprovação'
            : kind === 'resume' ? 'Despausa pendente de aprovação'
            : kind === 'deletion'
            ? 'Exclusão pendente de aprovação'
            : (kind === 'edit' ? 'Edição pendente de aprovação'
                : (kind === 'split' ? 'Separação pendente de aprovação'
                    : (kind === 'call_release' ? 'Liberação pendente de aprovação' : 'Finalização pendente de aprovação')));
        var icon = kind === 'transfer' ? 'ti-arrows-exchange' : kind === 'takeover' ? 'ti-hand-grab'
            : kind === 'pause' ? 'ti-player-pause' : kind === 'resume' ? 'ti-player-play'
            : kind === 'deletion' ? 'ti-trash' : (kind === 'edit' ? 'ti-pencil'
            : (kind === 'split' ? 'ti-git-branch' : (kind === 'call_release' ? 'ti-lock-open' : 'ti-shield-check')));

        return '<div class="tralla-approval-banner is-' + kindClass + '">'
            + '<i class="ti ' + icon + '"></i>'
            + '<div class="tralla-approval-content"><strong>' + label + '</strong>'
            + '<small>Este card está bloqueado até a decisão.</small></div>'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-open-card="' + approvalId + '">'
            + '<i class="ti ti-arrow-up-right"></i> Ver aprovação</button>'
            + '</div>';
    }

    function renderFamily(card) {
        var members = Array.isArray(card.family_members) ? card.family_members : [];
        var origin = card.split_from || null;
        var detached = card.detached_from || null;
        if (members.length <= 1 && !origin && !detached) {
            return '';
        }

        var chips = members.map(function (member) {
            return '<button type="button" class="tralla-family-chip' + (member.is_current ? ' is-current' : '')
                + '" data-open-card="' + Number(member.id) + '">'
                + '<span class="tralla-family-code">' + esc(displayCardCode(member.code, member.id)) + '</span>'
                + '<span class="tralla-family-name">' + esc(member.name) + '</span>'
                + '<small>' + esc(member.status_label || member.status || '') + '</small>'
                + '</button>';
        }).join('');

        var originBlock = detached
            ? '<p class="tralla-split-origin"><i class="ti ti-git-branch"></i> Este card era o '
                + '<button type="button" class="tralla-link-btn" data-open-card="' + Number(detached.root) + '">'
                + esc(displayCardCode(detached.code, detached.root)) + '</button>'
                + ' e virou um card novo porque estava pausado enquanto os demais já tinham sido finalizados.</p>'
            : origin
            ? '<p class="tralla-split-origin"><i class="ti ti-git-branch"></i> Separado de '
                + '<button type="button" class="tralla-link-btn" data-open-card="' + Number(origin.id) + '">'
                + esc(displayCardCode(origin.code, origin.id)) + ' — ' + esc(origin.name) + '</button></p>'
            : '';

        return '<section class="tralla-detail-section tralla-family-section">'
            + '<h3><i class="ti ti-git-branch"></i> Família do card</h3>'
            + originBlock
            + '<div class="tralla-family-chips">' + chips + '</div>'
            + '</section>';
    }

    function renderAssignature(card) {
        if (card.assignature_term_url) {
            return '<a class="tralla-assignature-link" href="' + attr(card.assignature_term_url) + '" target="_blank" rel="noopener noreferrer">'
                + '<i class="ti ti-file-check"></i><span>Abrir termo assinado</span></a>';
        }
        if (!card.assignature_url) {
            return '';
        }
        return '<a class="tralla-assignature-link" data-withdrawal-action href="'
            + attr(withdrawalBatchUrl(withdrawalSelectedCards()) || card.assignature_url)
            + '" target="_blank" rel="noopener noreferrer">'
            + '<i class="ti ti-external-link"></i><span>'
            + (card.assignature_sent ? 'Abrir comprovante no Assignat-ure' : 'Assinar retirada no Assignat-ure')
            + '</span></a>';
    }

    function fileSizeLabel(bytes) {
        var size = Number(bytes) || 0;
        if (size >= 1048576) { return (size / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
        if (size >= 1024) { return Math.ceil(size / 1024) + ' KB'; }
        return size + ' B';
    }

    function renderSide(card) {
        return renderSideMeta(card) + renderCallFiles(card) + renderSideActions(card);
    }

    function renderCallComments(card, permissions) {
        if (!isMaintenance) { return ''; }
        var comments = Array.isArray(card.comments) ? card.comments : [];
        var last = comments.length ? comments[comments.length - 1] : null;
        var preview = last
            ? '<div class="tralla-comments-preview">'
                + '<div class="tralla-comments-preview-meta"><strong>' + esc(last.user_name) + '</strong>'
                + '<span>' + esc(formatDate(last.date_creation)) + '</span></div>'
                + '<p>' + esc(last.content) + '</p></div>'
            : '<div class="tralla-detail-description"><span class="tralla-empty-mini">Sem comentários.</span></div>';
        return '<section class="tralla-detail-section" data-comments-section>'
            + '<h3><i class="ti ti-message-circle"></i> Comentários'
            + (comments.length ? ' <span class="tralla-comments-count">' + comments.length + '</span>' : '') + '</h3>'
            + preview
            + '<div class="tralla-detail-edit-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-open-comments>'
            + '<i class="ti ti-messages"></i> '
            + (permissions.edit_comments ? 'Abrir comentários' : (comments.length ? 'Ver comentários' : 'Abrir comentários'))
            + '</button></div>'
            + '</section>';
    }

    function renderCommentMessages(comments) {
        if (!comments.length) {
            return '<div class="tralla-chat-empty"><i class="ti ti-message-circle"></i>'
                + '<p>Nenhum comentário ainda.</p></div>';
        }
        var lastDay = '';
        return comments.map(function (comment) {
            var day = String(comment.date_creation || '').slice(0, 10);
            var divider = '';
            if (day && day !== lastDay) {
                lastDay = day;
                var parts = day.split('-');
                divider = '<div class="tralla-chat-day"><span>' + esc(parts[2] + '/' + parts[1] + '/' + parts[0]) + '</span></div>';
            }
            var time = String(comment.date_creation || '').slice(11, 16);
            var initials = String(comment.user_name || '?').split(/\s+/).filter(Boolean).slice(0, 2)
                .map(function (part) { return part.charAt(0).toUpperCase(); }).join('');
            var avatar = comment.picture_url
                ? '<img class="tralla-chat-avatar" src="' + attr(comment.picture_url) + '" alt="">'
                : '<span class="tralla-chat-avatar">' + esc(initials || '?') + '</span>';
            return divider + '<div class="tralla-chat-msg' + (comment.mine ? ' is-mine' : '') + '">'
                + (comment.mine ? '' : avatar)
                + '<div class="tralla-chat-bubble">'
                + (comment.mine ? '' : '<strong>' + esc(comment.user_name) + '</strong>')
                + '<p>' + esc(comment.content) + '</p>'
                + '<div class="tralla-chat-meta"><span title="' + attr(formatDate(comment.date_creation)) + '">' + esc(time) + '</span>'
                + (comment.can_delete
                    ? '<button type="button" class="tralla-chat-delete" data-chat-delete="' + Number(comment.id) + '" title="Apagar comentário" aria-label="Apagar comentário"><i class="ti ti-trash"></i></button>'
                    : '')
                + '</div></div></div>';
        }).join('');
    }

    var commentsLayer = null;

    function refreshCommentsSection() {
        if (!activeCard) { return; }
        var section = modalRoot.querySelector('[data-comments-section]');
        if (section) {
            section.outerHTML = renderCallComments(activeCard, activeCard.permissions || {});
        }
    }

    function openCommentsChat() {
        if (!activeCard || commentsLayer) { return; }
        var card = activeCard;
        var canWrite = !!(card.permissions && card.permissions.edit_comments);
        var previousFocus = document.activeElement;
        var layer = document.createElement('div');
        layer.className = 'tralla-dialog-layer tralla-chat-layer';
        layer.innerHTML = '<div class="tralla-dialog-backdrop" data-chat-backdrop></div>'
            + '<div class="tralla-modal tralla-chat" role="dialog" aria-modal="true" aria-labelledby="tralla-chat-title">'
            + '<header class="tralla-chat-head"><div><h2 id="tralla-chat-title"><i class="ti ti-messages"></i> Comentários</h2>'
            + '<p>' + esc(displayCardCode(card.code, card.id)) + ' · ' + esc(card.name || '') + '</p></div>'
            + '<button type="button" class="tralla-chat-close" data-chat-close aria-label="Fechar"><i class="ti ti-x"></i></button></header>'
            + '<div class="tralla-chat-list" data-chat-list>' + renderCommentMessages(card.comments || []) + '</div>'
            + (canWrite
                ? '<form class="tralla-chat-form" data-chat-form>'
                    + '<textarea rows="2" maxlength="5000" placeholder="Escreva um comentário..." aria-label="Novo comentário" data-chat-input></textarea>'
                    + '<button type="submit" class="tralla-btn tralla-btn-primary" data-chat-send aria-label="Enviar"><i class="ti ti-send"></i><span>Enviar</span></button>'
                    + '</form><p class="tralla-chat-hint">Enter envia · Shift+Enter quebra linha</p>'
                : '<p class="tralla-chat-readonly">Somente leitura neste card.</p>')
            + '</div>';
        document.body.appendChild(layer);
        document.body.classList.add('tralla-dialog-open');
        commentsLayer = layer;

        var list = layer.querySelector('[data-chat-list]');
        var input = layer.querySelector('[data-chat-input]');
        var form = layer.querySelector('[data-chat-form]');
        var sending = false;

        function scrollBottom() { list.scrollTop = list.scrollHeight; }

        function render() {
            list.innerHTML = renderCommentMessages(activeCard.comments || []);
            scrollBottom();
        }

        function close() {
            document.removeEventListener('keydown', onKeydown, true);
            layer.remove();
            commentsLayer = null;
            if (!document.querySelector('.tralla-dialog-layer')) {
                document.body.classList.remove('tralla-dialog-open');
            }
            if (previousFocus && typeof previousFocus.focus === 'function' && document.contains(previousFocus)) {
                previousFocus.focus();
            }
        }

        async function run(action, payload) {
            var data = await api(action, payload);
            applyState(data);
            if (activeCard && data.card && Number(activeCard.id) === Number(data.card.id)) {
                activeCard.comments = data.card.comments || [];
            }
            render();
            refreshCommentsSection();
            shouldRefreshBoard = false;
        }

        async function send() {
            if (!input || sending) { return; }
            var text = input.value.trim();
            if (!text) { input.focus(); return; }
            var button = layer.querySelector('[data-chat-send]');
            sending = true;
            setBusy(button, true);
            try {
                await run('card_comment_add', { id: card.id, content: text });
                input.value = '';
            } catch (error) {
                toast(error.message, 'error');
            } finally {
                sending = false;
                setBusy(button, false);
                input.focus();
            }
        }

        function onKeydown(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                close();
            }
        }

        bindBackdropDismiss(layer.querySelector('[data-chat-backdrop]'), close);
        layer.querySelector('[data-chat-close]').addEventListener('click', close);
        if (form) {
            form.addEventListener('submit', function (event) { event.preventDefault(); send(); });
            input.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                    event.preventDefault();
                    send();
                }
            });
        }
        list.addEventListener('click', async function (event) {
            var button = event.target.closest('[data-chat-delete]');
            if (!button) { return; }
            var ok = await openPluginDialog({
                title: 'Apagar comentário?', message: 'O comentário sai da conversa. O histórico do card registra que ele foi apagado.',
                tone: 'danger', confirmLabel: 'Apagar', cancelLabel: 'Cancelar'
            });
            if (!ok || !commentsLayer) { return; }
            try {
                await run('card_comment_delete', { comment_id: button.getAttribute('data-chat-delete') });
            } catch (error) {
                toast(error.message, 'error');
            }
        });
        document.addEventListener('keydown', onKeydown, true);
        scrollBottom();
        window.setTimeout(function () { (input || layer.querySelector('[data-chat-close]')).focus(); }, 30);
    }

    function renderCallFiles(card) {
        if (!isMaintenance || card.workflow_type !== 'call') { return ''; }
        var files = Array.isArray(card.call_files) ? card.call_files : [];
        var rows = files.map(function (file) {
            return '<div class="tralla-call-file-row">'
                + '<i class="ti ti-paperclip" aria-hidden="true"></i>'
                + '<span><a href="' + attr(file.url) + '">' + esc(file.name) + '</a>'
                + '<small>' + esc(fileSizeLabel(file.size)) + ' · ' + esc(file.uploaded_by || '')
                + ' · ' + esc(formatDate(file.date_creation)) + '</small></span>'
                + (file.can_delete ? '<button type="button" class="tralla-icon-btn" data-call-file-delete="'
                    + Number(file.id) + '" title="Remover arquivo" aria-label="Remover arquivo ' + attr(file.name) + '">'
                    + '<i class="ti ti-trash"></i></button>' : '')
                + '</div>';
        }).join('');
        var upload = card.permissions && card.permissions.upload_call_file
            ? '<form id="tralla-call-file-form" class="tralla-call-file-form">'
                + '<label for="tralla-call-file-input">Vincular arquivos (até 100 MB cada)</label>'
                + '<input id="tralla-call-file-input" type="file" name="files" multiple required>'
                + '<button type="submit" class="tralla-btn tralla-btn-primary"><i class="ti ti-upload"></i> Enviar arquivos</button>'
                + '<div class="tralla-call-file-progress" role="status" hidden></div>'
                + '</form>' : '';
        return '<section class="tralla-detail-section tralla-call-files">'
            + '<h3><i class="ti ti-paperclip"></i> Arquivos vinculados</h3>'
            + (rows || '<p class="tralla-empty-mini">Nenhum arquivo vinculado.</p>')
            + upload + '</section>';
    }

    function renderUpdateFileRows(files) {
        return (files || []).map(function (file) {
            return '<div class="tralla-call-file-row"><i class="ti ti-paperclip" aria-hidden="true"></i>'
                + '<span><a href="' + attr(file.url) + '">' + esc(file.name) + '</a>'
                + '<small>' + esc(fileSizeLabel(file.size)) + ' · ' + esc(file.uploaded_by || '') + '</small></span>'
                + (file.can_delete ? '<button type="button" class="tralla-icon-btn" data-call-file-delete="'
                    + Number(file.id) + '" aria-label="Remover arquivo ' + attr(file.name) + '">'
                    + '<i class="ti ti-trash"></i></button>' : '') + '</div>';
        }).join('');
    }

    function renderUpdateUpload(card, itemId, count) {
        if (!card.permissions || !card.permissions.upload_update_file) { return ''; }
        if (itemId && count >= 10) { return '<small>Limite de 10 arquivos neste item.</small>'; }
        return '<form class="tralla-call-file-form tralla-update-file-form" data-update-item-id="'
            + Number(itemId || 0) + '">'
            + '<label>Anexar arquivos (até 100 MB cada' + (itemId ? ', 10 por item' : '') + ')</label>'
            + '<input type="file" name="files" multiple required>'
            + '<button type="submit" class="tralla-btn tralla-btn-ghost"><i class="ti ti-upload"></i> Enviar</button>'
            + '<div class="tralla-call-file-progress" role="status" hidden></div></form>';
    }

    function renderUpdateModal(card) {
        var p = card.permissions || {};
        var files = Array.isArray(card.update_files) ? card.update_files : [];
        var body = '';
        if (card.update_mode === 'description') {
            body += '<section class="tralla-detail-section"><h3><i class="ti ti-file-text"></i> Descrição</h3>';
            body += p.update_edit_brief
                ? '<div class="tralla-field"><label>O que precisa ser feito</label><textarea rows="7" maxlength="200000"'
                    + ' data-update-text="description">' + esc(card.description || '') + '</textarea>'
                    + '<small>Salvo automaticamente enquanto você digita.</small></div>'
                : '<div class="tralla-detail-description">' + (card.description ? esc(card.description)
                    : '<span class="tralla-empty-mini">Sem descrição.</span>') + '</div>';
            body += renderUpdateFileRows(files.filter(function (file) { return !Number(file.item_id); }))
                + renderUpdateUpload(card, 0, 0) + '</section>';
            if (card.status === 'update_in_progress' || card.status === 'update_done') {
                body += '<section class="tralla-detail-section"><h3><i class="ti ti-bulb"></i> Solução</h3>'
                    + (p.update_edit_work
                        ? '<div class="tralla-field"><label>Descreva a solução</label><textarea rows="7" maxlength="200000"'
                            + ' data-update-text="update_solution">' + esc(card.update_solution || '') + '</textarea>'
                            + '<small>Salvo automaticamente enquanto você digita.</small></div>'
                        : '<div class="tralla-detail-description">' + (card.update_solution ? esc(card.update_solution)
                            : '<span class="tralla-empty-mini">Solução não registrada.</span>') + '</div>') + '</section>';
            }
        } else {
            var items = Array.isArray(card.update_items) ? card.update_items : [];
            body += '<section class="tralla-detail-section"><h3><i class="ti ti-list-check"></i> Checklist</h3>';
            body += items.length ? items.map(function (item) {
                var itemFiles = files.filter(function (file) { return Number(file.item_id) === Number(item.id); });
                return '<div class="tralla-update-item" data-update-item="' + Number(item.id) + '">'
                    + '<label class="tralla-update-item-title"><input type="checkbox" data-update-toggle="'
                    + Number(item.id) + '"' + (item.is_done ? ' checked' : '')
                    + (p.update_edit_work ? '' : ' disabled') + '><strong>' + esc(item.title) + '</strong></label>'
                    + ((p.update_edit_brief || p.update_edit_work)
                        ? '<button type="button" class="tralla-icon-btn" data-update-rename="' + Number(item.id)
                            + '" title="Renomear item"><i class="ti ti-pencil"></i></button>'
                            + '<button type="button" class="tralla-icon-btn" data-update-delete="' + Number(item.id)
                            + '" title="Excluir item"><i class="ti ti-trash"></i></button>' : '')
                    + '<div class="tralla-update-item-files">' + renderUpdateFileRows(itemFiles)
                    + renderUpdateUpload(card, Number(item.id), itemFiles.length) + '</div></div>';
            }).join('') : '<p class="tralla-empty-mini">Nenhum item na checklist.</p>';
            if (p.update_edit_brief || p.update_edit_work) {
                body += '<form id="tralla-update-add-item" class="tralla-update-add-item">'
                    + '<input name="title" type="text" maxlength="500" placeholder="Novo item da checklist" required>'
                    + '<button type="submit" class="tralla-btn tralla-btn-ghost"><i class="ti ti-plus"></i> Adicionar</button></form>';
            }
            body += '</section>';
            if (card.status === 'update_in_progress' || card.status === 'update_done') {
                body += '<section class="tralla-detail-section"><h3><i class="ti ti-note"></i> Observação final (opcional)</h3>'
                    + (p.update_edit_work
                        ? '<textarea rows="5" maxlength="200000" data-update-text="update_observation"'
                            + ' placeholder="Acrescente uma observação, se quiser...">'
                            + esc(card.update_observation || '') + '</textarea><small>Salvo automaticamente.</small>'
                        : '<div class="tralla-detail-description">' + (card.update_observation ? esc(card.update_observation)
                            : '<span class="tralla-empty-mini">Sem observação.</span>') + '</div>') + '</section>';
            }
        }
        body += renderHistory(card);
        var actions = '';
        if (p.update_schedule) { actions += '<button type="button" class="tralla-btn tralla-btn-primary" data-update-transition="schedule">Mover para Pendente</button>'; }
        if (p.update_take) { actions += '<button type="button" class="tralla-btn tralla-btn-primary" data-update-transition="take">Fazer</button>'; }
        if (p.update_finish) { actions += '<button type="button" class="tralla-btn tralla-btn-primary" data-update-transition="finish">Finalizar</button>'; }
        var side = renderSideMeta(card) + '<div class="tralla-card"><h3>Ações</h3><div class="tralla-form">'
            + (actions || '<p class="tralla-muted">Nenhuma ação disponível neste estado.</p>') + '</div></div>';
        showModal(detailHeader(card) + '<div class="tralla-modal-body"><div class="tralla-detail-grid">'
            + '<div class="tralla-detail-main">' + body + '</div>'
            + '<aside class="tralla-detail-side">' + side + '</aside></div></div>', true);
    }

    function approvalCardsInBoard() {
        var approvalList = (state.lists || []).find(function (list) {
            return list.category === 'maintenance_approval';
        });
        if (!approvalList) { return []; }
        return (state.cards || []).filter(function (item) {
            return Number(item.plugin_tralla_lists_id) === Number(approvalList.id)
                && Number(item.stage) === 2;
        }).sort(compareBySla);
    }

    function renderApprovalNavigation(card) {
        if (!isMaintenance || Number(card.stage) !== 2) { return ''; }
        var approvalList = (state.lists || []).find(function (list) {
            return list.category === 'maintenance_approval';
        });
        if (!approvalList || Number(card.plugin_tralla_lists_id) !== Number(approvalList.id)) { return ''; }
        var approvalCards = approvalCardsInBoard();
        if (!approvalCards.some(function (item) { return Number(item.id) === Number(card.id); })) {
            approvalCards.push(card);
        }
        return '<nav class="tralla-approval-navigation" aria-label="Cards da Manutenção Aprovação">'
            + '<div class="tralla-approval-navigation-head"><strong>Manutenção Aprovação</strong>'
            + '<span>' + approvalCards.length + ' card' + (approvalCards.length === 1 ? '' : 's') + '</span></div>'
            + '<div class="tralla-approval-navigation-list">'
            + approvalCards.map(function (item) {
                var current = Number(item.id) === Number(card.id);
                return '<button type="button" class="tralla-approval-navigation-item '
                    + esc(approvalKindClass(item)) + (current ? ' is-current' : '') + '"'
                    + ' data-open-card="' + Number(item.id) + '"'
                    + (current ? ' aria-current="true" autofocus' : '') + '>'
                    + '<span class="tralla-approval-navigation-code">' + esc(displayCardCode(item.code, item.id))
                    + (item.workflow_type === 'call' ? ' · Chamado' : '') + '</span>'
                    + '<strong>' + esc(item.name) + '</strong>'
                    + '<span class="tralla-approval-navigation-kind">' + esc(approvalKindLabel(item)) + '</span>'
                    + '</button>';
            }).join('') + '</div></nav>';
    }

    var withdrawalSelection = {};

    function withdrawalSelectedCards() {
        return (state.cards || []).filter(function (item) {
            return withdrawalSelection[Number(item.id)] && Number(item.stage) === 1
                && item.status === 'withdrawal' && item.assignature_url;
        });
    }

    function withdrawalBatchUrl(cards) {
        if (!cards.length) { return ''; }
        try {
            var url = new URL(cards[0].assignature_url, window.location.href);
            var refs = cards.map(function (item) {
                return new URL(item.assignature_url, window.location.href).searchParams.get('card') || '';
            }).filter(Boolean);
            if (!refs.length) { return ''; }
            url.searchParams.delete('card');
            url.searchParams.set('cards', refs.join(','));
            return url.toString();
        } catch (error) {
            return '';
        }
    }

    function syncWithdrawalSignButton(root) {
        var scope = root || document;
        var count = withdrawalSelectedCards().length;
        var url = withdrawalBatchUrl(withdrawalSelectedCards());
        if (activeCard && activeCard.assignature_url) {
            modalRoot.querySelectorAll('[data-withdrawal-action]').forEach(function (link) {
                link.href = url || activeCard.assignature_url;
                var label = link.querySelector('[data-withdrawal-action-label]');
                if (label) { label.textContent = count > 1 ? 'Assinar (' + count + ')' : 'Assinar'; }
            });
        }
        var all = scope.querySelector('[data-withdrawal-select-all]');
        if (all) {
            var boxes = scope.querySelectorAll('[data-withdrawal-select]:not(:disabled)');
            var checked = scope.querySelectorAll('[data-withdrawal-select]:checked');
            all.checked = boxes.length > 0 && checked.length === boxes.length;
            all.indeterminate = checked.length > 0 && checked.length < boxes.length;
        }
    }

    document.addEventListener('change', function (event) {
        var box = event.target.closest('[data-withdrawal-select]');
        var all = event.target.closest('[data-withdrawal-select-all]');
        if (!box && !all) { return; }
        var nav = event.target.closest('.tralla-withdrawal-navigation');
        if (all && nav) {
            nav.querySelectorAll('[data-withdrawal-select]:not(:disabled)').forEach(function (input) {
                input.checked = all.checked;
                withdrawalSelection[Number(input.value)] = all.checked;
                input.closest('.tralla-withdrawal-pick').classList.toggle('is-selected', all.checked);
            });
        } else if (box) {
            withdrawalSelection[Number(box.value)] = box.checked;
            box.closest('.tralla-withdrawal-pick').classList.toggle('is-selected', box.checked);
        }
        syncWithdrawalSignButton(nav);
    });

    function renderWithdrawalNavigation(card) {
        if (!isMaintenance || Number(card.stage) !== 1 || card.status !== 'withdrawal') { return ''; }
        var entityName = String(card.name || '').trim();
        var withdrawalCards = (state.cards || []).filter(function (item) {
            return Number(item.stage) === 1 && item.status === 'withdrawal'
                && String(item.name || '').trim() === entityName;
        }).sort(function (left, right) {
            return Number(left.rank) - Number(right.rank) || Number(left.id) - Number(right.id);
        });
        if (!withdrawalCards.some(function (item) { return Number(item.id) === Number(card.id); })) {
            withdrawalCards.push(card);
        }
        var visibleIds = {};
        withdrawalCards.forEach(function (item) { visibleIds[Number(item.id)] = true; });
        Object.keys(withdrawalSelection).forEach(function (id) {
            if (!visibleIds[Number(id)]) { delete withdrawalSelection[id]; }
        });
        var signable = withdrawalCards.filter(function (item) { return !!item.assignature_url; });
        var selectedCount = withdrawalCards.filter(function (item) {
            return withdrawalSelection[Number(item.id)] && item.assignature_url;
        }).length;
        return '<nav class="tralla-approval-navigation tralla-withdrawal-navigation" aria-label="Cards em Retirada desta entidade">'
            + '<div class="tralla-approval-navigation-head"><strong>Retiradas desta entidade</strong>'
            + '<span>' + withdrawalCards.length + ' card' + (withdrawalCards.length === 1 ? '' : 's') + '</span></div>'
            + (signable.length > 1
                ? '<label class="tralla-withdrawal-select-all"><input type="checkbox" data-withdrawal-select-all'
                    + (selectedCount === signable.length ? ' checked' : '') + '> Selecionar todos</label>'
                : '')
            + '<div class="tralla-approval-navigation-list">'
            + withdrawalCards.map(function (item) {
                var current = Number(item.id) === Number(card.id);
                var canSign = !!item.assignature_url;
                return '<div class="tralla-withdrawal-pick' + (withdrawalSelection[Number(item.id)] && canSign ? ' is-selected' : '') + '">'
                    + '<input type="checkbox" class="tralla-withdrawal-check" data-withdrawal-select value="' + Number(item.id) + '"'
                    + ' aria-label="Selecionar ' + attr(displayCardCode(item.code, item.id)) + ' para assinar"'
                    + (withdrawalSelection[Number(item.id)] && canSign ? ' checked' : '')
                    + (canSign ? '' : ' disabled title="Assignat-ure não configurado"') + '>'
                    + '<button type="button" class="tralla-approval-navigation-item'
                    + (current ? ' is-current' : '') + '" data-open-card="' + Number(item.id) + '"'
                    + (current ? ' aria-current="true"' : '') + '>'
                    + '<span class="tralla-approval-navigation-code">' + esc(displayCardCode(item.code, item.id)) + '</span>'
                    + '<strong>' + esc(item.name) + '</strong>'
                    + '<span class="tralla-approval-navigation-kind">'
                    + esc(item.machine_summary || ((item.machine_count || 0) + ' máquina(s)')) + '</span>'
                    + '</button></div>';
            }).join('') + '</div></nav>';
    }

    /** Lateral da lista Pendente (só aprovador): todos os cards pendentes e o botão de adicionar. */
    function renderPendingNavigation(card) {
        if (!isMaintenance || !(can && can.approve) || Number(card.stage) !== 1) { return ''; }
        var pendingList = (state.lists || []).find(function (list) { return list.category === 'maintenance_pending'; });
        if (!pendingList || Number(card.plugin_tralla_lists_id) !== Number(pendingList.id)) { return ''; }
        var pendingCards = (state.cards || []).filter(function (item) {
            return Number(item.stage) === 1 && Number(item.plugin_tralla_lists_id) === Number(pendingList.id);
        }).sort(function (left, right) {
            return Number(left.rank) - Number(right.rank) || Number(left.id) - Number(right.id);
        });
        if (!pendingCards.some(function (item) { return Number(item.id) === Number(card.id); })) {
            pendingCards.push(card);
        }
        return '<nav class="tralla-approval-navigation tralla-pending-navigation" aria-label="Cards em Pendente">'
            + '<div class="tralla-approval-navigation-head"><strong>Pendentes</strong>'
            + '<span>' + pendingCards.length + ' card' + (pendingCards.length === 1 ? '' : 's') + '</span></div>'
            + (can.create_card
                ? '<button type="button" class="tralla-btn tralla-btn-primary tralla-pending-add" data-add-card="' + Number(pendingList.id) + '">'
                    + '<i class="ti ti-plus" aria-hidden="true"></i> Adicionar card</button>'
                : '')
            + '<div class="tralla-approval-navigation-list">'
            + pendingCards.map(function (item) {
                var current = Number(item.id) === Number(card.id);
                return '<button type="button" class="tralla-approval-navigation-item' + (current ? ' is-current' : '')
                    + '" data-open-card="' + Number(item.id) + '"' + (current ? ' aria-current="true"' : '') + '>'
                    + '<span class="tralla-approval-navigation-code">' + esc(displayCardCode(item.code, item.id)) + '</span>'
                    + '<strong>' + esc(item.name) + '</strong>'
                    + '<span class="tralla-approval-navigation-kind">'
                    + esc(item.machine_summary || ((item.machine_count || 0) + ' máquina(s)')) + '</span>'
                    + '</button>';
            }).join('') + '</div></nav>';
    }

    function renderCardModal(card) {
        if (isUpdates) { renderUpdateModal(card); return; }
        var permissions = card.permissions || {};
        var body = '';
        var isPreventiva = !!card.preventiva;

        if (card.preventiva) {
            var pv = card.preventiva;
            body += '<section class="tralla-detail-section tralla-prev-answer">'
                + '<h3><i class="ti ti-clipboard-check"></i> Resposta do formulário</h3>'
                + '<dl class="tralla-prev-fields">'
                + '<div><dt>Escola</dt><dd>' + esc(card.name) + '</dd></div>'
                + '<div><dt>Respondido em</dt><dd>' + esc(formatDate(pv.answered_at)) + '</dd></div>'
                + '<div><dt>Existem problemas de T.I.?</dt><dd><span class="tralla-prev-badge '
                + (pv.has_problems ? 'is-yes' : 'is-no') + '">' + (pv.has_problems ? 'Sim' : 'Não') + '</span></dd></div>'
                + (pv.has_problems ? '<div class="is-wide"><dt>Descrição dos problemas</dt><dd class="tralla-prev-text">'
                    + (pv.problems ? esc(pv.problems) : '<span class="tralla-empty-mini">Sem descrição.</span>') + '</dd></div>' : '')
                + '<div class="is-wide"><dt>Como a equipe SEINTEC pode atender melhor</dt><dd class="tralla-prev-text">'
                + (pv.improvements ? esc(pv.improvements) : '<span class="tralla-empty-mini">Não respondeu.</span>') + '</dd></div>'
                + '</dl></section>';
        }

        if (permissions.edit_card) {
            body += '<section class="tralla-detail-section">'
                + '<h3><i class="ti ti-pencil"></i> ' + (isPreventiva ? 'Anotações da equipe' : 'Conteúdo do card') + '</h3>'
                + '<div class="tralla-field"><label for="tralla-detail-name">Nome</label>'
                + '<input id="tralla-detail-name" type="text" maxlength="255" value="' + attr(card.name) + '"></div>'
                + '<div class="tralla-field" style="margin-top:9px"><label for="tralla-detail-description">' + (isPreventiva ? 'Anotações' : 'Descrição') + '</label>'
                + '<textarea id="tralla-detail-description" rows="4" maxlength="2000">' + esc(card.description || '') + '</textarea></div>'
                + '<div class="tralla-detail-edit-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-save-card>'
                + '<i class="ti ti-device-floppy"></i> Salvar card</button></div>'
                + '</section>';
        } else {
            body += '<section class="tralla-detail-section">'
                + '<h3><i class="ti ti-file-text"></i> Descrição</h3>'
                + (permissions.edit_description
                    ? '<div data-description-view>'
                        + '<div class="tralla-detail-description">'
                        + (card.description ? esc(card.description) : '<span class="tralla-empty-mini">Sem descrição.</span>')
                        + '</div><div class="tralla-detail-edit-actions">'
                        + '<button type="button" class="tralla-btn tralla-btn-ghost" data-edit-description>'
                        + '<i class="ti ti-pencil"></i> Editar descrição</button></div></div>'
                        + '<div data-description-editor hidden>'
                        + '<div class="tralla-field"><label for="tralla-detail-description">Descrição do card</label>'
                        + '<textarea id="tralla-detail-description" rows="4" maxlength="2000"'
                        + ' placeholder="Descreva este atendimento...">' + esc(card.description || '') + '</textarea></div>'
                        + '<div class="tralla-detail-edit-actions">'
                        + '<button type="button" class="tralla-btn tralla-btn-ghost" data-cancel-description>Cancelar</button>'
                        + '<button type="button" class="tralla-btn tralla-btn-primary" data-save-description>'
                        + '<i class="ti ti-device-floppy"></i> Salvar descrição</button></div></div>'
                    : '<div class="tralla-detail-description">' + (card.description ? esc(card.description) : '<span class="tralla-empty-mini">Sem descrição.</span>') + '</div>')
                + '</section>';
        }

        body = renderSplitSnapshotNotice(card) + renderPausedNotice(card) + renderPausedCodes(card) + body;
        body += renderPendingApproval(card);
        body += renderFamily(card);
        body += renderApproval(card);

        var hasLegacyCallMachines = card.workflow_type === 'call' && (
            (card.machines || []).length > 0 || (card.parent && (card.parent.machines || []).length > 0));
        if (isMaintenance && card.workflow_type === 'call' && !hasLegacyCallMachines) {
            var callSource = card;
            var canEditCall = Number(card.stage) === 1 && !!permissions.edit_machines;
            body += '<section class="tralla-detail-section tralla-call-report">'
                + '<h3><i class="ti ti-file-report"></i> Relatório do atendimento'
                + '<button type="button" class="tralla-icon-btn tralla-copy-report" data-copy-call-report title="Copiar o relatório" aria-label="Copiar o relatório">'
                + '<i class="ti ti-copy" aria-hidden="true"></i></button></h3>'
                + (canEditCall
                    ? '<div class="tralla-field"><label for="tralla-call-report">Descreva o atendimento realizado</label>'
                        + '<textarea id="tralla-call-report" rows="7" maxlength="200000" placeholder="Registre o diagnóstico e a solução aplicada...">'
                        + esc(callSource.service_report || '') + '</textarea></div>'
                        + '<button type="button" class="tralla-btn tralla-btn-primary" data-save-call-report><i class="ti ti-device-floppy"></i> Salvar relatório</button>'
                    : '<div class="tralla-detail-description">'
                        + (callSource.service_report ? esc(callSource.service_report) : '<span class="tralla-empty-mini">Ainda não há relatório.</span>')
                        + '</div>')
                + '</section>';
        } else if (isMaintenance) {
            body += renderMachines(card);
        }

        body += renderCallComments(card, permissions);

        if (card.whatsapp_transcript) {
            body += '<section class="tralla-detail-section">'
                + '<h3><i class="ti ti-brand-whatsapp"></i> Conversa do WhatsApp'
                + (Number(card.whatsapp_chats_id) > 0
                    ? ' · WA-' + String(Number(card.whatsapp_chats_id)).padStart(6, '0') : '')
                + (card.whatsapp_previous_chats
                    ? ' <small>(antes: ' + String(card.whatsapp_previous_chats).split(',').map(function (chatId) {
                        return 'WA-' + String(Number(chatId)).padStart(6, '0');
                    }).join(', ') + ')</small>'
                    : '')
                + '</h3>'
                + '<div class="tralla-detail-description tralla-whatsapp-transcript">' + esc(card.whatsapp_transcript) + '</div>'
                + '<small class="tralla-empty-mini">Atualizada sempre que o card é aberto.</small>'
                + (permissions.summarize_report && !hasLegacyCallMachines
                    ? '<div class="tralla-detail-edit-actions"><button type="button" class="tralla-btn tralla-btn-ghost" data-summarize-call-report>'
                        + '<i class="ti ti-sparkles"></i> Formalizar</button></div>'
                    : '')
                + '</section>';
        }

        body += renderAssignature(card);
        body += renderHistory(card);

        var approvalNavigation = renderApprovalNavigation(card) || renderWithdrawalNavigation(card) || renderPendingNavigation(card);
        showModal(approvalNavigation + detailHeader(card)
            + '<div class="tralla-modal-body"><div class="tralla-detail-grid">'
            + '<div class="tralla-detail-main">' + body + '</div>'
            + '<aside class="tralla-detail-side">' + renderSide(card) + '</aside>'
            + '</div></div>', true);
        if (approvalNavigation) {
            modalRoot.querySelector('.tralla-modal').classList.add('has-approval-navigation');
        }
    }

    /* Painel dos técnicos dentro do quadro (só aprovadores). */
    async function fetchTechnicianDashboard(month) {
        var formData = new FormData();
        formData.set('action', 'technician_dashboard');
        formData.set('boards_id', String(state.board ? state.board.id : 0));
        formData.set('month', month || '');
        formData.set('_glpi_csrf_token', state.csrf || '');
        var response = await fetch(state.urls.ajax, {
            method: 'POST', body: formData, credentials: 'same-origin',
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
        });
        var result = await response.json();
        if (!response.ok || !result.ok) {
            throw new Error(result.error || result.message || 'Não foi possível abrir o painel.');
        }
        return String(result.html || '');
    }

    async function openTechnicianDashboard(button) {
        if (document.querySelector('.tralla-tech-layer')) { return; }
        setBusy(button, true);
        var html = '';
        try {
            html = await fetchTechnicianDashboard('');
        } catch (error) {
            toast(error.message, 'error');
            return;
        } finally {
            setBusy(button, false);
        }
        var layer = document.createElement('div');
        layer.className = 'tralla-dialog-layer tralla-tech-layer';
        layer.innerHTML = '<div class="tralla-dialog-backdrop" data-tech-backdrop></div>'
            + '<div class="tralla-modal tralla-tech-modal" role="dialog" aria-modal="true" aria-labelledby="tralla-tech-title">'
            + '<header class="tralla-chat-head"><div><h2 id="tralla-tech-title"><i class="ti ti-users-group"></i> Técnicos</h2>'
            + '<p>Cards de manutenção por técnico, em todos os quadros de manutenção</p></div>'
            + '<button type="button" class="tralla-chat-close" data-tech-close aria-label="Fechar"><i class="ti ti-x"></i></button></header>'
            + '<div class="tralla-tech-body">' + (html || '<p class="tralla-empty-mini">Nenhum técnico configurado.</p>') + '</div></div>';
        document.body.appendChild(layer);
        document.body.classList.add('tralla-dialog-open');
        function close() {
            document.removeEventListener('keydown', onKeydown, true);
            layer.remove();
            if (!document.querySelector('.tralla-dialog-layer')) {
                document.body.classList.remove('tralla-dialog-open');
            }
            button.focus();
        }
        function onKeydown(event) {
            if (event.key === 'Escape' && !document.querySelector('.tralla-user-profile-layer')) {
                event.preventDefault();
                event.stopPropagation();
                close();
            }
        }
        // O conteúdo é trocado a cada mês, então os cliques são tratados no corpo da janela.
        var techBody = layer.querySelector('.tralla-tech-body');
        var monthRequest = 0;
        async function showMonth(month) {
            if (!month) { return; }
            var requestId = ++monthRequest;
            techBody.style.opacity = '0.5';
            try {
                var monthHtml = await fetchTechnicianDashboard(month);
                if (requestId !== monthRequest) { return; }
                techBody.innerHTML = monthHtml;
                var summary = techBody.querySelector('[data-dash-months] summary');
                if (summary) { summary.focus(); }
            } catch (error) {
                if (requestId !== monthRequest) { return; }
                toast(error.message, 'error');
            } finally {
                if (requestId === monthRequest) { techBody.style.opacity = ''; }
            }
        }
        techBody.addEventListener('click', function (event) {
            var target = event.target.closest('[data-dash-go], [data-dash-apply]');
            if (target) { showMonth(dashMonthOf(target)); return; }
            if (event.target.closest('[data-p5-copy]')) { copyP5Report(layer); }
        });
        techBody.addEventListener('keydown', function (event) {
            if ((event.key === 'Enter' || event.key === ' ') && event.target.closest('[data-p5-copy]')) {
                event.preventDefault();
                copyP5Report(layer);
            }
        });
        bindBackdropDismiss(layer.querySelector('[data-tech-backdrop]'), close);
        layer.querySelector('[data-tech-close]').addEventListener('click', close);
        document.addEventListener('keydown', onKeydown, true);
        layer.querySelector('[data-tech-close]').focus();
    }

    /** Copia a mensagem do grupo com os chamados P5 (inventário) de todos os técnicos do painel. */
    function copyP5Report(layer) {
        var source = layer.querySelector('[data-p5-report]');
        var report = [];
        try { report = JSON.parse(source ? source.getAttribute('data-p5-report') : '[]') || []; } catch (error) { report = []; }
        var text = ['Chamados Inventário - Rinha de Júnior'].concat(report.map(function (person) {
            var calls = person.calls || [];
            return '\n' + calls.length + 'X ' + person.name + calls.map(function (call) {
                return '\n' + (String(call.crm || '').trim() || 'Nº do Chamado') + ' - ' + call.school;
            }).join('');
        })).join('\n');
        copyToClipboard(text, function (ok) {
            toast(ok ? 'Mensagem dos chamados P5 copiada.' : 'Não foi possível copiar a mensagem.', ok ? 'success' : 'error');
        });
    }

    /** Trava o card aberto enquanto outro carrega: o conteúdo antigo não pode ser lido nem clicado. */
    function freezeModal(frozen) {
        if (!modalRoot) { return; }
        modalRoot.querySelectorAll('.tralla-approval-navigation, .tralla-modal-head > div, .tralla-modal-body').forEach(function (element) {
            element.inert = frozen;
            element.style.opacity = frozen ? '0.25' : '';
        });
        var note = modalRoot.querySelector('[data-card-loading]');
        if (note) { note.remove(); }
        var title = modalRoot.querySelector('.tralla-modal-head > div');
        if (frozen && title) {
            title.insertAdjacentHTML('afterend', '<strong data-card-loading role="status">'
                + '<i class="ti ti-loader-2"></i> Carregando...</strong>');
        }
    }

    /** true: abriu; false: falhou (o card anterior continua); null: outro card foi pedido ou o modal foi fechado. */
    async function openCard(id, splitView) {
        var requestId = ++openCardRequest;
        var previousCard = activeCard;
        try {
            if (previousCard && Number(previousCard.id) !== Number(id)) {
                freezeModal(true);
                if (isUpdates) {
                    await flushUpdateText();
                }
            }
            var card = await api('card_get', splitView ? { id: id, split_view: 1 } : { id: id });
            if (requestId !== openCardRequest) { return null; }
            activeCard = card;
            renderCardModal(card);
            return true;
        } catch (error) {
            if (requestId !== openCardRequest) { return null; }
            // A tela e o card em uso precisam ser sempre o mesmo.
            activeCard = previousCard;
            freezeModal(false);
            toast(error.message, 'error');
            return false;
        }
    }

    /** Depois de uma decisão: vai para o próximo da fila; com a fila vazia, abre o card de resultado ou fecha. */
    async function openNextApproval(cardId, position, fallbackId) {
        var remaining = approvalCardsInBoard().filter(function (item) { return Number(item.id) !== Number(cardId); });
        var nextId = remaining.length
            ? remaining[Math.min(Math.max(position, 0), remaining.length - 1)].id
            : Number(fallbackId || 0);
        if (!nextId) {
            closeModal();
            return;
        }
        if (await openCard(nextId) === false) {
            closeModal();
            refreshState().catch(function () { /* o quadro atualiza na próxima consulta */ });
        }
    }

    async function uploadFileChunks(cardId, itemId, files, onProgress, onFileComplete) {
        var chunkSize = 1048576;
        var total = files.reduce(function (sum, file) { return sum + file.size; }, 0);
        var sent = 0;
        for (var f = 0; f < files.length; f++) {
            var file = files[f];
            var random = crypto.getRandomValues(new Uint8Array(16));
            var uploadId = Array.prototype.map.call(random, function (byte) {
                return byte.toString(16).padStart(2, '0');
            }).join('');
            var count = Math.ceil(file.size / chunkSize);
            for (var index = 0; index < count; index++) {
                var start = index * chunkSize;
                var chunk = file.slice(start, Math.min(start + chunkSize, file.size));
                await api('call_file_chunk', {
                    id: cardId, upload_id: uploadId, index: index, count: count,
                    file_size: file.size, file_name: file.name, file: chunk, item_id: itemId
                });
                sent += chunk.size;
                if (onProgress) { onProgress(file.name, Math.round(sent / total * 100)); }
            }
            if (onFileComplete) { onFileComplete(); }
        }
    }

    async function uploadCallFiles(form) {
        if (!activeCard || !['call', 'update'].includes(activeCard.workflow_type)) { return; }
        var cardId = Number(activeCard.id);
        var itemId = Number(form.dataset.updateItemId || 0);
        var input = form.querySelector('input[type="file"]');
        var files = Array.prototype.slice.call(input && input.files ? input.files : []);
        if (!files.length) { toast('Selecione ao menos um arquivo.', 'error'); return; }
        var maxSize = 104857600;
        if (files.some(function (file) { return file.size < 1 || file.size > maxSize; })) {
            toast('Cada arquivo deve ter até 100 MB e não pode estar vazio.', 'error');
            return;
        }
        if (itemId && activeCard.workflow_type === 'update') {
            var alreadyAttached = (activeCard.update_files || []).filter(function (file) {
                return Number(file.item_id) === itemId;
            }).length;
            if (alreadyAttached + files.length > 10) {
                toast('Cada item da checklist aceita até 10 arquivos.', 'error');
                return;
            }
        }
        var button = form.querySelector('button[type="submit"]');
        var progress = form.querySelector('.tralla-call-file-progress');
        var uploaded = 0;
        setBusy(button, true);
        progress.hidden = false;
        try {
            await uploadFileChunks(cardId, itemId, files, function (name, percent) {
                progress.textContent = 'Enviando ' + name + ' · ' + percent + '%';
            }, function () { uploaded++; });
            await refreshState();
            await openCard(cardId);
            toast(uploaded === 1 ? 'Arquivo vinculado.' : uploaded + ' arquivos vinculados.', 'success');
        } catch (error) {
            toast(error.message, 'error');
            if (uploaded > 0) {
                await refreshState();
                await openCard(cardId);
            } else {
                setBusy(button, false);
                progress.hidden = true;
            }
        }
    }

    async function deleteCallFile(fileId) {
        if (!activeCard) { return; }
        var cardId = Number(activeCard.id);
        var confirmed = await confirmDialog({
            title: 'Remover arquivo',
            message: 'Remover este arquivo vinculado ao card?',
            icon: 'ti-trash',
            tone: 'danger',
            confirmLabel: 'Remover arquivo'
        });
        if (!confirmed) { return; }
        try {
            var data = await api('call_file_delete', { file_id: fileId });
            applyState(data);
            await openCard(cardId);
            toast('Arquivo removido.', 'success');
        } catch (error) {
            toast(error.message, 'error');
        }
    }

    function setBusy(button, busy) {
        if (!button) {
            return;
        }
        if (busy) {
            button.dataset.previousDisabled = button.disabled ? '1' : '0';
            button.disabled = true;
            button.classList.add('is-busy');
        } else {
            button.disabled = button.dataset.previousDisabled === '1';
            button.classList.remove('is-busy');
        }
    }

    async function saveCard(button) {
        if (!activeCard) {
            return;
        }
        var nameEl = document.getElementById('tralla-detail-name');
        var descriptionEl = document.getElementById('tralla-detail-description');
        var name = nameEl ? nameEl.value.trim() : activeCard.name;
        if (!name) {
            toast('Informe o nome do card.', 'error');
            return;
        }

        setBusy(button, true);
        try {
            var data = await api('card_update', {
                id: activeCard.id,
                name: name,
                description: descriptionEl ? descriptionEl.value : activeCard.description
            });
            applyState(data);
            toast('Card atualizado.', 'success');
            await openCard(activeCard.id);
            shouldRefreshBoard = false;
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    async function saveDescription(button) {
        if (!activeCard) { return; }
        var field = modalRoot.querySelector('#tralla-detail-description');
        if (!field) { return; }
        setBusy(button, true);
        try {
            var data = await api('card_description_update', {
                id: activeCard.id, description: field.value
            });
            applyState(data);
            toast('Descrição atualizada.', 'success');
            await openCard(activeCard.id);
            shouldRefreshBoard = false;
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    async function savePauseCodes(button) {
        if (!activeCard) { return; }
        var crm = modalRoot.querySelector('#tralla-pause-crm');
        var external = modalRoot.querySelector('#tralla-pause-external');
        if (!crm || !external) { return; }
        setBusy(button, true);
        try {
            var data = await api('pause_codes_update', {
                id: activeCard.id,
                crm_code: crm.value.trim(),
                external_ticket_code: external.value.trim()
            });
            applyState(data);
            toast('Códigos salvos.', 'success');
            await openCard(data.card.id);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    // Só preenche o campo: o técnico revisa e clica em Salvar relatório.
    async function summarizeCallReport(button) {
        if (!activeCard) { return; }
        var field = modalRoot.querySelector('#tralla-call-report');
        if (!field) { return; }
        if (field.value.trim() !== '' && !await confirmDialog({
            title: 'Formalizar conversa',
            message: 'O texto que está no relatório será substituído no campo. Ele só é gravado quando você clicar em Salvar relatório.',
            confirmLabel: 'Substituir',
            tone: 'primary'
        })) {
            return;
        }
        setBusy(button, true);
        try {
            var data = await api('call_report_summarize', { id: activeCard.id });
            field.value = data.report;
            field.scrollIntoView({ behavior: 'smooth', block: 'center' });
            field.focus();
            toast('Relatório preenchido. Revise e clique em Salvar relatório.', 'success');
        } catch (error) {
            toast(error.message, 'error');
        }
        setBusy(button, false);
    }

    async function saveCallReport(button) {
        if (!activeCard) { return; }
        var field = modalRoot.querySelector('#tralla-call-report');
        if (!field) { return; }
        setBusy(button, true);
        try {
            var data = await api('call_report_update', { id: activeCard.id, report: field.value });
            applyState(data);
            toast('Relatório do chamado salvo.', 'success');
            await openCard(data.card.id);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    async function handleTake(cardId, button) {
        try {
            setBusy(button, true);
            var data = await api('take_card', { id: cardId });
            applyState(data);
            toast('Card atribuído a você.', 'success');
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    async function handleAssignTechnician(cardId, button) {
        // Clique duplo não abre um segundo diálogo por cima do primeiro.
        if (document.querySelector('[data-assign-dialog]')) {
            return;
        }
        var technicians = (state.technicians || []).filter(function (item) { return Number(item.id) > 0; });
        if (!technicians.length) {
            toast('Adicione um técnico ao quadro antes de atribuir o card.', 'error');
            return;
        }
        // Resumo do card no diálogo: descrição (Chamado) ou quantidades por modelo (Manutenção).
        var assignCard = getCard(cardId) || (activeCard && Number(activeCard.id) === Number(cardId) ? activeCard : null);
        var assignSummary = '';
        if (assignCard) {
            var assignHead = '<span>Card</span><strong><span class="tralla-confirm-code">'
                + esc(displayCardCode(assignCard.code, assignCard.id)) + '</span> ' + esc(assignCard.name) + '</strong>';
            if (assignCard.workflow_type === 'call') {
                var assignDescription = String(assignCard.description || '').trim();
                assignSummary = assignHead + '<div class="tralla-assign-summary-label">Descrição</div>'
                    + '<p class="tralla-assign-description">' + (assignDescription ? esc(assignDescription) : '<em>Sem descrição.</em>') + '</p>';
            } else {
                var assignModels = String(assignCard.machine_summary || '').split(' · ').filter(function (part) { return part.trim(); });
                assignSummary = assignHead + '<div class="tralla-assign-summary-label">Máquinas</div>'
                    + (assignModels.length
                        ? '<ul class="tralla-assign-machines">' + assignModels.map(function (part) {
                            var match = part.match(/^(\d+)x (.*)$/);
                            return '<li>' + (match ? '<b>' + esc(match[1]) + 'x</b> ' + esc(match[2]) : esc(part)) + '</li>';
                        }).join('') + '</ul>'
                        : '<p class="tralla-assign-description"><em>Nenhuma máquina cadastrada.</em></p>');
            }
            assignSummary = '<div class="tralla-confirm-card tralla-assign-summary">' + assignSummary + '</div>';
        }
        var layer = document.createElement('div');
        layer.className = 'tralla-dialog-layer';
        layer.setAttribute('data-assign-dialog', '');
        layer.innerHTML = '<div class="tralla-dialog-backdrop" data-close></div>'
            + '<div class="tralla-modal tralla-dialog" role="dialog" aria-modal="true" aria-label="Atribuir técnico">'
            + '<div class="tralla-dialog-head"><span class="tralla-dialog-icon"><i class="ti ti-user-plus"></i></span>'
            + '<div class="tralla-dialog-copy"><h2 class="tralla-dialog-title">Atribuir técnico</h2>'
            + '<p class="tralla-dialog-message">O card irá para Em Andamento e os prazos seguirão o mesmo fluxo de Pegar.</p></div></div>'
            + assignSummary
            + '<div class="tralla-dialog-field"><label for="tralla-assign-select">Técnico do quadro</label>'
            + '<select id="tralla-assign-select" class="tralla-select"><option value="">Selecione um técnico...</option>'
            + technicians.map(function (item) { return '<option value="' + Number(item.id) + '">' + esc(item.name) + '</option>'; }).join('')
            + '</select></div><p class="tralla-dialog-error" hidden></p>'
            + '<div class="tralla-dialog-actions"><button type="button" class="tralla-btn tralla-btn-ghost" data-close>Cancelar</button>'
            + '<button type="button" class="tralla-btn tralla-btn-primary" data-assign disabled>Atribuir</button></div></div>';
        document.body.appendChild(layer);
        document.body.classList.add('tralla-dialog-open');
        var select = layer.querySelector('select');
        var submit = layer.querySelector('[data-assign]');
        var previousFocus = document.activeElement;
        function close() {
            document.removeEventListener('keydown', onKeydown, true);
            layer.remove();
            document.body.classList.remove('tralla-dialog-open');
            if (previousFocus && document.contains(previousFocus)) previousFocus.focus();
        }
        function onKeydown(event) {
            if (event.key === 'Escape') { event.preventDefault(); close(); }
        }
        document.addEventListener('keydown', onKeydown, true);
        layer.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', close); });
        select.addEventListener('change', function () { submit.disabled = !select.value; });
        submit.addEventListener('click', async function () {
            if (!select.value) return;
            setBusy(submit, true);
            try {
                var data = await api('assign_technician', { id: cardId, technician_id: Number(select.value) });
                close();
                applyState(data);
                toast('Card atribuído a ' + (technicians.find(function (item) { return Number(item.id) === Number(select.value); }) || {}).name + '.', 'success');
                if (activeCard && Number(activeCard.id) === Number(cardId)) await openCard(cardId);
            } catch (error) {
                var errorEl = layer.querySelector('.tralla-dialog-error');
                errorEl.hidden = false;
                errorEl.textContent = error.message;
                setBusy(submit, false);
            }
        });
        select.focus();
    }

    async function toggleWithdrawalNotice(cardId, button) {
        setBusy(button, true);
        try {
            var data = await api('withdrawal_notice_toggle', { id: cardId });
            applyState(data);
            toast(Number(data.card.withdrawal_notice_marked)
                ? 'Aviso de retirada marcado.' : 'Aviso de retirada desmarcado.', 'success');
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    function checkboxConfirmation(options) {
        options = options || {};
        return new Promise(function (resolve) {
            var uid = 'tralla-confirm-' + Date.now();
            var previousFocus = document.activeElement;
            var machineCount = options.card ? (options.card.machines || []).length : 0;
            var layer = document.createElement('div');
            layer.className = 'tralla-dialog-layer';
            layer.innerHTML = '<div class="tralla-dialog-backdrop" data-dialog-backdrop></div>'
                + '<div class="tralla-modal tralla-dialog tralla-dialog-primary tralla-confirm-dialog" role="alertdialog" aria-modal="true"'
                + ' aria-labelledby="' + uid + '-title" aria-describedby="' + uid + '-message">'
                + '<div class="tralla-dialog-head">'
                + '<span class="tralla-dialog-icon" aria-hidden="true"><i class="ti ' + attr(options.icon || 'ti-shield-check') + '"></i></span>'
                + '<div class="tralla-dialog-copy">'
                + '<span class="tralla-confirm-eyebrow">Confirmação da ação</span>'
                + '<h2 class="tralla-dialog-title" id="' + uid + '-title">' + esc(options.title || 'Confirmar ação') + '</h2>'
                + '<p class="tralla-dialog-message" id="' + uid + '-message">' + esc(options.message || 'Deseja confirmar esta ação?') + '</p>'
                + '</div></div>'
                + (options.card ? '<div class="tralla-confirm-card">'
                    + '<span>Card selecionado</span>'
                    + '<strong><span class="tralla-confirm-code">' + esc(displayCardCode(options.card.code, options.card.id)) + '</span> '
                    + esc(options.card.name) + '</strong>'
                    + '<small>' + esc(options.card.workflow_type === 'call' ? 'Chamado' : 'Manutenção')
                    + (machineCount ? ' · ' + machineCount + (machineCount === 1 ? ' máquina' : ' máquinas') : '')
                    + '</small></div>' : '')
                + (options.impact ? '<p class="tralla-confirm-impact"><i class="ti ti-arrow-right" aria-hidden="true"></i><span>'
                    + esc(options.impact) + '</span></p>' : '')
                + '<label class="tralla-confirm-checkbox" for="' + uid + '-check">'
                + '<input id="' + uid + '-check" type="checkbox">'
                + '<span><strong>Confirmo esta ação</strong><small>Revisei as informações acima.</small></span></label>'
                + '<div class="tralla-dialog-actions">'
                + '<button type="button" class="tralla-btn tralla-btn-ghost" data-dialog-cancel>Cancelar</button>'
                + '<button type="button" class="tralla-btn tralla-btn-primary" data-dialog-confirm disabled>'
                + '<i class="ti ti-check" aria-hidden="true"></i> ' + esc(options.confirmLabel || 'Confirmar') + '</button>'
                + '</div></div>';
            document.body.appendChild(layer);
            document.body.classList.add('tralla-dialog-open');
            var inputEl = layer.querySelector('input');
            var confirmEl = layer.querySelector('[data-dialog-confirm]');
            var finished = false;
            function finish(ok) {
                if (finished) return;
                finished = true;
                document.removeEventListener('keydown', onKeydown, true);
                document.body.classList.remove('tralla-dialog-open');
                layer.remove();
                if (previousFocus && document.contains(previousFocus)) { previousFocus.focus(); }
                resolve(ok);
            }
            inputEl.addEventListener('change', function () { confirmEl.disabled = !inputEl.checked; });
            confirmEl.addEventListener('click', function () { if (inputEl.checked) finish(true); });
            layer.querySelector('[data-dialog-backdrop]').addEventListener('click', function () { finish(false); });
            layer.querySelector('[data-dialog-cancel]').addEventListener('click', function () { finish(false); });
            function onKeydown(event) {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); }
                if (event.key === 'Enter' && inputEl.checked
                    && (document.activeElement === inputEl || document.activeElement === confirmEl)) {
                    event.preventDefault(); finish(true);
                }
                if (event.key === 'Tab') {
                    var items = [inputEl, layer.querySelector('[data-dialog-cancel]'), confirmEl]
                        .filter(function (item) { return item && !item.disabled; });
                    if (event.shiftKey && document.activeElement === items[0]) {
                        event.preventDefault(); items[items.length - 1].focus();
                    } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
                        event.preventDefault(); items[0].focus();
                    }
                }
            }
            document.addEventListener('keydown', onKeydown, true);
            window.setTimeout(function () { if (inputEl) inputEl.focus(); }, 30);
        });
    }


    async function handleCardAction(action, button) {
        if (!activeCard) {
            return;
        }

        var cardId = activeCard.id;
        var kind = approvalKind(activeCard);
        var isDeletionApproval = kind === 'deletion';
        var isEditApproval = kind === 'edit';
        var isSplitApproval = kind === 'split';
        var isCallReleaseApproval = kind === 'call_release';
        var chosenPriority = '';
        var chosenCode = '';
        var chosenSeintec = 0;
        var chosenTech = 0;
        var chosenBackup = null;
        var departingCard = Object.assign({}, activeCard);
        var decisionPosition = approvalCardsInBoard().findIndex(function (item) { return Number(item.id) === Number(cardId); });
        var decisionSent = false;
        var decisionDone = false;
        var decisionRequest = 0;

        /** Trava a tela durante a decisão; fechar ou trocar de card nesse meio tempo cancela a ida ao próximo. */
        function beginDecision() {
            decisionSent = true;
            decisionRequest = ++openCardRequest;
            setBusy(button, true);
            freezeModal(true);
        }

        async function afterDecision(fallbackId) {
            decisionDone = true;
            if (decisionRequest === openCardRequest) {
                await openNextApproval(cardId, decisionPosition, fallbackId);
            }
        }

        async function decisionFailed(error) {
            toast(error.message, 'error');
            try { await refreshState(); } catch (ignored) { /* mantém o card na tela */ }
            if (decisionDone || decisionRequest !== openCardRequest) { return; }
            var stillWaiting = approvalCardsInBoard().some(function (item) { return Number(item.id) === Number(cardId); });
            if (decisionPosition >= 0 && !stillWaiting) {
                // Já foi decidido (por outra pessoa, por exemplo): este card não pode ficar na tela.
                await openNextApproval(cardId, decisionPosition, 0);
                return;
            }
            freezeModal(false);
            setBusy(button, false);
        }

        if (action === 'split') {
            openSplitModal(activeCard);
            return;
        }
        if (action === 'edit') {
            openEditModal(activeCard);
            return;
        }
        if (action === 'copy_crm_finished') {
            copyFinishedCrmText(activeCard);
            return;
        }
        if (action === 'copy_crm') {
            copyCrmText(activeCard);
            return;
        }

        if (action === 'whatsapp_ack') {
            try {
                beginDecision();
                var acknowledged = await api('whatsapp_watch_ack', { id: cardId });
                applyState(acknowledged);
                scheduleDepartingCard(departingCard, 'approved');
                toast('Chamado criado. O card sai de Aprovação em 10 segundos.', 'success');
                await afterDecision(0);
            } catch (error) {
                await decisionFailed(error);
            }
            return;
        }

        if (action === 'request_call_release') {
            try {
                setBusy(button, true);
                var releaseRequested = await api('request_call_release', { id: cardId });
                applyState(releaseRequested);
                toast('Liberação enviada para aprovação.', 'success');
                await openCard(cardId);
            } catch (error) {
                toast(error.message, 'error');
                setBusy(button, false);
            }
            return;
        }

        try {
            if (action === 'transfer_direct') {
                var directChoice = await transferDialog(activeCard, true);
                if (!directChoice) {
                    return;
                }
                var directToPending = directChoice.target === 'pending';
                var directUser = (activeCard.transfer_targets || []).filter(function (item) {
                    return Number(item.id) === directChoice.users_id;
                })[0];
                if (!await checkboxConfirmation({
                    title: 'Transferir card',
                    message: directToPending
                        ? 'Devolver o card para Pendente, sem técnico?'
                        : 'Passar o card para ' + (directUser ? directUser.name : 'o técnico escolhido') + '?',
                    card: activeCard,
                    confirmLabel: 'Transferir'
                })) {
                    return;
                }
                setBusy(button, true);
                applyState(await api('transfer_direct', { id: cardId, target: directChoice.target, users_id: directChoice.users_id }));
                toast(directToPending ? 'Card devolvido para Pendente.' : 'Card transferido.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'transfer' || action === 'takeover') {
                var choice = action === 'takeover' ? { target: 'takeover', users_id: 0 } : await transferDialog(activeCard);
                if (!choice) {
                    return;
                }
                if (!await checkboxConfirmation({
                    title: action === 'takeover' ? 'Pegar card' : 'Transferir card',
                    message: action === 'takeover'
                        ? 'Pedir para assumir este card? O pedido vai para aprovação e o técnico atual continua com ele até a decisão.'
                        : 'Enviar a transferência para aprovação? O card fica bloqueado até a decisão.',
                    card: activeCard,
                    confirmLabel: action === 'takeover' ? 'Pedir para pegar' : 'Solicitar transferência'
                })) {
                    return;
                }
                setBusy(button, true);
                var transferResult = await api('request_transfer', { id: cardId, target: choice.target, users_id: choice.users_id });
                applyState(transferResult);
                toast(action === 'takeover' ? 'Pedido para pegar o card enviado para aprovação.' : 'Transferência enviada para aprovação.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'publish_draft' || action === 'make_draft') {
                var publishing = action === 'publish_draft';
                var draftConfirmed = await confirmDialog({
                    title: publishing ? 'Publicar rascunho' : 'Transformar em rascunho',
                    message: publishing
                        ? 'O card passa a aparecer para todos no Pendente. Se ainda não tiver prioridade, vai para Liberação e prioridade; os lembretes e o SLA contam a partir de agora.'
                        : 'O card some para quem não é SuperAdmin do quadro. Uma liberação aguardando aprovação é cancelada e volta a ser pedida na publicação.',
                    confirmLabel: publishing ? 'Publicar' : 'Transformar em rascunho',
                    icon: publishing ? 'ti-eye-check' : 'ti-file-pencil'
                });
                if (!draftConfirmed) {
                    return;
                }
                setBusy(button, true);
                var draftResult = await api('card_draft', { id: cardId, draft: publishing ? 0 : 1 });
                applyState(draftResult);
                toast(publishing ? 'Rascunho publicado.' : 'Card transformado em rascunho.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'revert_finalization') {
                if (!await confirmDialog({
                    title: 'Reverter finalização',
                    message: 'O chamado volta para Em andamento com o mesmo técnico. O SLA continua contando desde o início, sem recomeçar.',
                    confirmLabel: 'Reverter finalização',
                    tone: 'primary'
                })) {
                    return;
                }
                setBusy(button, true);
                var revertResult = await api('card_revert_finalization', { id: cardId });
                applyState(revertResult);
                toast('Finalização revertida. O chamado voltou para Em andamento.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'change_priority') {
                var newPriority = await changePriorityDialog(activeCard);
                if (!newPriority) {
                    return;
                }
                setBusy(button, true);
                var priorityResult = await api('card_change_priority', { id: cardId, priority: newPriority });
                applyState(priorityResult);
                toast('Prioridade alterada para ' + (priorityInfo(newPriority).label || newPriority) + '.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'pause' || action === 'resume') {
                var pausing = action === 'pause';
                var pauseReason = await promptDialog({
                    title: pausing ? 'Pausar card' : 'Despausar card',
                    message: pausing
                        ? 'O pedido vai para aprovação. Depois de aprovado, o card fica parado por completo: ações, lembretes e prazos de SLA.'
                        : 'O pedido vai para aprovação. Depois de aprovado, o card volta ao fluxo e os prazos de SLA são estendidos pelo tempo pausado.',
                    label: pausing ? 'Motivo da pausa' : 'Observação (opcional)',
                    multiline: true,
                    required: pausing,
                    requiredMessage: 'Informe o motivo da pausa.',
                    maxlength: 2000,
                    placeholder: pausing ? 'Ex.: aguardando peça, escola fechada...' : 'Ex.: peça chegou...',
                    icon: pausing ? 'ti-player-pause' : 'ti-player-play',
                    confirmLabel: pausing ? 'Solicitar pausa' : 'Solicitar despausa'
                });
                if (pauseReason === null) {
                    return;
                }
                setBusy(button, true);
                var pauseResult = await api(pausing ? 'request_pause' : 'request_resume', { id: cardId, reason: pauseReason });
                applyState(pauseResult);
                toast(pausing ? 'Pausa enviada para aprovação.' : 'Despausa enviada para aprovação.', 'success');
                await openCard(cardId);
                return;
            }

            if (action === 'delete' && activeCard && Number(activeCard.is_draft) === 1) {
                // Rascunho: some direto (vai para Excluídos), sem aprovação e sem pedir motivo.
                var draftOk = await confirmDialog({
                    title: 'Apagar rascunho',
                    message: 'Este rascunho será movido para Excluídos. Deseja continuar?',
                    icon: 'ti-trash',
                    tone: 'danger',
                    confirmLabel: 'Apagar rascunho'
                });
                if (!draftOk) { return; }
                setBusy(button, true);
                var draftDeleted = await api('card_request_deletion', { id: cardId, reason: 'Rascunho apagado.' });
                applyState(draftDeleted);
                closeModal();
                toast('Rascunho movido para Excluídos.', 'success');
                return;
            }

            if (action === 'delete') {
                var reason = await promptDialog({
                    title: 'Excluir card',
                    message: isMaintenance
                        ? 'A exclusão será enviada para aprovação. Informe o motivo.'
                        : 'O card será movido para Excluídos. Informe o motivo.',
                    label: 'Motivo da exclusão',
                    multiline: true,
                    required: true,
                    requiredMessage: 'Informe o motivo da exclusão.',
                    maxlength: 2000,
                    placeholder: 'Descreva o motivo...',
                    icon: 'ti-trash',
                    tone: 'danger',
                    confirmLabel: 'Solicitar exclusão'
                });
                if (reason === null) {
                    return;
                }
                setBusy(button, true);
                var deleted = await api('card_request_deletion', { id: cardId, reason: reason });
                applyState(deleted);
                closeModal();
                toast(isMaintenance ? 'Exclusão enviada para aprovação.' : 'Card movido para Excluídos.', 'success');
                return;
            }

            if (action === 'reject') {
                var rejectConfig;
                if (isDeletionApproval) {
                    rejectConfig = {
                        title: 'Recusar exclusão',
                        message: 'O card será restaurado ao quadro.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Recusar exclusão'
                    };
                } else if (isEditApproval) {
                    rejectConfig = {
                        title: 'Recusar edição',
                        message: 'As alterações solicitadas serão descartadas.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Recusar edição'
                    };
                } else if (isSplitApproval) {
                    rejectConfig = {
                        title: 'Recusar separação',
                        message: 'Nenhuma máquina será movida; o card de origem será liberado.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Recusar separação'
                    };
                } else if (kind === 'transfer' || kind === 'takeover') {
                    rejectConfig = {
                        title: kind === 'takeover' ? 'Recusar pedido' : 'Recusar transferência',
                        message: 'O card continua com o técnico atual.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Recusar'
                    };
                } else if (kind === 'pause' || kind === 'resume') {
                    rejectConfig = {
                        title: kind === 'pause' ? 'Recusar pausa' : 'Recusar despausa',
                        message: kind === 'pause' ? 'O card continua no fluxo normalmente.' : 'O card continua pausado.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Recusar'
                    };
                } else if (isCallReleaseApproval) {
                    rejectConfig = {
                        title: 'Não liberar chamado',
                        message: 'O card continuará bloqueado. Quem o criou ou um SuperAdmin poderá solicitar a liberação novamente.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Não liberar'
                    };
                } else {
                    rejectConfig = {
                        title: 'Reprovar manutenção',
                        message: 'O card voltará para Em Andamento com este registro no histórico.',
                        label: 'Motivo (opcional)',
                        confirmLabel: 'Reprovar'
                    };
                }
                var rejectReason = await promptDialog(Object.assign({
                    multiline: true,
                    placeholder: isDeletionApproval
                        ? 'Descreva o motivo da recusa...'
                        : (isEditApproval
                            ? 'Descreva o motivo da recusa da edição...'
                            : (isSplitApproval ? 'Descreva o motivo da recusa da separação...'
                                : (isCallReleaseApproval ? 'Descreva o motivo da recusa da liberação...'
                                    : 'Descreva o motivo da reprovação...'))),
                    icon: 'ti-shield-x',
                    tone: 'danger'
                }, rejectConfig));
                if (rejectReason === null) {
                    return;
                }
                if (!await checkboxConfirmation({
                    title: rejectConfig.title,
                    message: 'Confirma esta recusa? O motivo informado será registrado no histórico.',
                    confirmLabel: rejectConfig.confirmLabel
                })) {
                    return;
                }
                beginDecision();
                var rejected = await api('reject_card', { id: cardId, reason: rejectReason });
                applyState(rejected);
                scheduleDepartingCard(departingCard, 'rejected');
                toast(
                    isDeletionApproval
                        ? 'Exclusão recusada. Card restaurado.'
                        : (isEditApproval
                            ? 'Edição recusada. Alterações descartadas.'
                            : (isSplitApproval ? 'Separação recusada. Card liberado.'
                                : isCallReleaseApproval ? 'Liberação recusada. O card continua bloqueado.'
                                : (departingCard.workflow_type === 'call'
                                    ? 'Chamado reprovado. O card voltou para Em Andamento.'
                                    : 'Manutenção reprovada. O card voltou para Em Andamento.'))),
                    'success'
                );
                await afterDecision(rejected.card.id);
                return;
            }

            if (action === 'withdraw') {
                var withdrawConfirmed = await confirmDialog({
                    title: 'Confirmar retirada',
                    message: 'Confirmar a retirada de todas as máquinas deste card?',
                    icon: 'ti-package-export',
                    confirmLabel: 'Confirmar retirada'
                });
                if (!withdrawConfirmed) {
                    return;
                }
            }

            if (action === 'finalize' && activeCard.workflow_type !== 'call') {
                var finalizeMachines = Array.isArray(activeCard.machines) ? activeCard.machines : [];
                var hasPendingMachines = finalizeMachines.some(function (machine) { return machine.status === 'pending'; });
                if (hasPendingMachines && !(await finalizePendingDialog(finalizeMachines))) {
                    return;
                }
            }

            if (action === 'finalize' && activeCard.workflow_type === 'call') {
                var finalizeConfirmed = await checkboxConfirmation({
                    title: 'Finalizar chamado',
                    message: 'Confira as informações antes de finalizar este chamado.',
                    card: activeCard,
                    impact: 'O chamado irá direto para Concluído, sem aprovação.',
                    icon: 'ti-checkup-list',
                    confirmLabel: 'Finalizar'
                });
                if (!finalizeConfirmed) {
                    return;
                }
            }

            if (action === 'approve') {
                var approveConfig;
                if (isDeletionApproval) {
                    approveConfig = {
                        title: 'Aprovar exclusão',
                        message: 'Aprovar a exclusão deste card? Ele será movido para Excluídos.',
                        icon: 'ti-shield-check',
                        confirmLabel: 'Aprovar exclusão'
                    };
                } else if (isEditApproval) {
                    approveConfig = {
                        title: 'Aprovar edição',
                        message: 'Aplicar as alterações solicitadas a este card?',
                        icon: 'ti-shield-check',
                        confirmLabel: 'Aprovar edição'
                    };
                } else if (isSplitApproval) {
                    approveConfig = {
                        title: 'Aprovar separação',
                        message: 'Criar um novo card com as máquinas selecionadas?',
                        icon: 'ti-git-branch',
                        confirmLabel: 'Aprovar separação'
                    };
                } else if (kind === 'transfer' || kind === 'takeover') {
                    var transferInfo = activeCard.transfer_request || {};
                    approveConfig = {
                        title: kind === 'takeover' ? 'Aprovar pedido para pegar' : 'Aprovar transferência',
                        message: transferInfo.target === 'pending'
                            ? 'Devolver o card para Pendente, sem técnico?'
                            : 'Passar o card para ' + (transferInfo.user_name || 'o técnico escolhido') + '?',
                        icon: 'ti-arrows-exchange',
                        confirmLabel: 'Aprovar'
                    };
                } else if (kind === 'pause' || kind === 'resume') {
                    approveConfig = {
                        title: kind === 'pause' ? 'Aprovar pausa' : 'Aprovar despausa',
                        message: kind === 'pause'
                            ? 'Pausar o card? Ações, lembretes e prazos de SLA ficam suspensos até a despausa.'
                            : 'Despausar o card? Ele volta a Pendente sem técnico e inicia um novo ciclo de SLA.',
                        icon: kind === 'pause' ? 'ti-player-pause' : 'ti-player-play',
                        confirmLabel: kind === 'pause' ? 'Aprovar pausa' : 'Aprovar despausa'
                    };
                } else if (isCallReleaseApproval) {
                    approveConfig = null;
                } else {
                    approveConfig = {
                        title: 'Aprovar manutenção',
                        message: 'Aprovar esta manutenção e liberar a retirada?',
                        icon: 'ti-shield-check',
                        confirmLabel: 'Aprovar'
                    };
                }
                if (isCallReleaseApproval) {
                    var releaseChoice = await priorityDialog(activeCard);
                    if (!releaseChoice) {
                        return;
                    }
                    chosenPriority = releaseChoice.priority;
                    chosenCode = releaseChoice.code;
                    chosenSeintec = releaseChoice.seintec ? 1 : 0;
                    chosenBackup = releaseChoice.backup_ids;
                    chosenTech = releaseChoice.technician_id || 0;
                } else if (kind === 'pause' || kind === 'resume' || kind === 'transfer' || kind === 'takeover') {
                    var approvalCodeLabel = kind === 'pause' ? 'Chamado Externo' : 'Código CRM';
                    var savedCode = kind === 'pause' ? '' : currentCrm(activeCard);
                    chosenCode = savedCode ? await crmDialog(activeCard, approveConfig.title) : await promptDialog({
                        title: approveConfig.title,
                        message: 'Informe ' + approvalCodeLabel + ' para concluir a aprovação.',
                        label: approvalCodeLabel,
                        required: true,
                        maxlength: 100,
                        confirmLabel: 'Continuar'
                    });
                    if (!chosenCode) { return; }
                    chosenCode = String(chosenCode).trim();
                    if (chosenCode !== savedCode && (!/^[\p{L}\p{N}][\p{L}\p{N} ._\/-]*$/u.test(chosenCode) || chosenCode.length > 100)) {
                        toast('Informe um código válido com letras e números (até 100 caracteres).', 'error');
                        return;
                    }
                    var approveConfirmed = await checkboxConfirmation(approveConfig);
                    if (!approveConfirmed) { return; }
                } else {
                    var approveConfirmed = await checkboxConfirmation(approveConfig);
                    if (!approveConfirmed) {
                        return;
                    }
                }
            }

            setBusy(button, true);
            var data;

            if (action === 'take') {
                var takeChallenge = await checkboxConfirmation({
                    title: 'Pegar card',
                    message: 'Confirma que deseja assumir este card?',
                    confirmLabel: 'Pegar card'
                });
                if (!takeChallenge) {
                    return;
                }
                data = await api('take_card', { id: cardId });
                applyState(data);
                toast('Card atribuído a você.', 'success');
                await openCard(cardId);
            } else if (action === 'assign_technician') {
                setBusy(button, false);
                await handleAssignTechnician(cardId, button);
                return;
            } else if (action === 'finalize') {
                data = await api('finalize_card', { id: cardId });
                applyState(data);
                toast(departingCard.workflow_type === 'call'
                    ? (data.approval ? 'Chamado finalizado e enviado para aprovação.' : 'Chamado finalizado e concluído.')
                    : (data.family_ready ? (data.card && data.card.status === 'done' ? 'Manutenção finalizada e concluída (URE, sem retirada).' : 'Manutenção finalizada e enviada para Retirada.') : 'Manutenção finalizada; aguardando os demais cards da família.')
                        + (data.pending_card ? ' Máquinas pendentes no card ' + displayCardCode(data.pending_card.code, data.pending_card.id) + '.' : ''), 'success');
                await openCard(data.approval ? data.approval.id : data.card.id);
            } else if (action === 'approve') {
                beginDecision();
                data = await api('approve_card', { id: cardId, priority: chosenPriority, code: chosenCode, seintec: chosenSeintec, technician_id: chosenTech || undefined,
                    backup_ids: chosenBackup ? JSON.stringify(chosenBackup) : undefined });
                applyState(data);
                scheduleDepartingCard(departingCard, 'approved');
                if (isDeletionApproval) {
                    toast('Exclusão aprovada. Card movido para Excluídos.', 'success');
                    await afterDecision(0);
                } else if (isEditApproval) {
                    toast('Edição aprovada e aplicada.', 'success');
                    await afterDecision(data.card.id);
                } else if (isSplitApproval) {
                    toast('Separação aprovada. Novo card criado.', 'success');
                    await afterDecision(data.card.id);
                } else if (kind === 'transfer' || kind === 'takeover') {
                    toast('Transferência aprovada.', 'success');
                    await afterDecision(data.card.id);
                } else if (kind === 'pause' || kind === 'resume') {
                    toast(kind === 'pause' ? 'Card pausado.' : 'Card despausado.', 'success');
                    await afterDecision(data.card.id);
                } else if (isCallReleaseApproval && data.assigned_to) {
                    toast('Card liberado como ' + (priorityInfo(chosenPriority).label || chosenPriority) + ' e encaminhado para ' + data.assigned_to + '.', 'success');
                    await afterDecision(0);
                } else if (isCallReleaseApproval) {
                    toast('Card liberado como ' + (priorityInfo(chosenPriority).label || chosenPriority) + '. '
                        + (data.assign_error ? 'Não foi encaminhado: ' + data.assign_error : 'Um técnico já pode clicar em Pegar.'),
                        data.assign_error ? 'error' : 'success');
                    await afterDecision(0);
                } else {
                    toast(departingCard.workflow_type === 'call'
                        ? 'Chamado aprovado e concluído.' : data.card.family_ready
                        ? (data.card.status === 'done' ? 'Manutenção aprovada e concluída (URE, sem retirada).' : 'Manutenção aprovada. Família reunida para retirada.')
                        : 'Manutenção aprovada. Aguardando os demais cards da família.', 'success');
                    await afterDecision(data.card.id);
                }
            } else if (action === 'withdraw') {
                data = await api('confirm_withdrawal', { id: cardId });
                applyState(data);
                toast('Retirada confirmada. Manutenção concluída.', 'success');
                await openCard(data.card.id);
            }
        } catch (error) {
            if (decisionSent) {
                await decisionFailed(error);
                return;
            }
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    function openSplitModal(card) {
        var machines = Array.isArray(card.machines) ? card.machines : [];
        if (machines.length < 2) {
            toast('O card precisa ter ao menos duas máquinas para ser separado.', 'error');
            return;
        }

        var rows = machines.map(function (machine, index) {
            return '<label class="tralla-split-row">'
                + '<input type="checkbox" data-split-machine value="' + Number(machine.id) + '">'
                + '<span class="tralla-split-machine">'
                + '<strong>' + esc(machineDisplayTitle(machine, index + 1)) + '</strong>'
                + '<small>' + esc(machine.status_label || '') + '</small>'
                + '</span></label>';
        }).join('');

        showModal('<form id="tralla-split-form" class="tralla-form" novalidate>'
            + '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-git-branch"></i> Separar card</h2>'
            + '<p>' + esc(displayCardCode(card.code, card.id)) + ' · ' + esc(card.name) + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">'
            + '<p class="tralla-muted">Selecione as máquinas e envie para aprovação. Após aprovada, a separação criará um novo card. Quando os dois forem finalizados e aprovados, as máquinas voltarão ao card de origem para a retirada.</p>'
            + '<div class="tralla-split-list">' + rows + '</div>'
            + '</div>'
            + '<div class="tralla-modal-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-tralla-close>Cancelar</button>'
            + '<button type="submit" class="tralla-btn tralla-btn-primary">'
            + '<i class="ti ti-git-branch"></i> Solicitar separação</button>'
            + '</div></form>');
    }

    async function submitSplitCard(form) {
        if (!activeCard) {
            return;
        }
        var ids = Array.prototype.slice.call(form.querySelectorAll('[data-split-machine]:checked')).map(function (input) {
            return Number(input.value);
        });
        var total = Number(activeCard.machine_count || (activeCard.machines || []).length || 0);
        if (!ids.length) {
            toast('Selecione ao menos uma máquina.', 'error');
            return;
        }
        if (ids.length >= total) {
            toast('Selecione menos máquinas do que o total do card.', 'error');
            return;
        }

        var submit = form.querySelector('button[type="submit"]');
        setBusy(submit, true);
        try {
            var data = await api('split_card', { id: activeCard.id, machine_ids: ids });
            var approval = data.approval;
            applyState(data);
            closeModal();
            toast('Separação enviada para aprovação em ' + displayCardCode(approval.code, approval.id) + '.', 'success');
            await openCard(data.card.id);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(submit, false);
        }
    }

    /** Vínculo com ativo do GLPI dentro do formulário de edição (só vale ao salvar/aprovar). */
    function editAssetHtml(asset) {
        if (Object.keys(assetTypes()).length === 0 && !asset) { return ''; }
        if (!asset) {
            return '<button type="button" class="tralla-btn tralla-btn-ghost" data-edit-asset-pick>'
                + '<i class="ti ti-link" aria-hidden="true"></i> Vincular ativo do GLPI</button>';
        }
        return '<span class="tralla-edit-asset-chip"><i class="ti ti-device-laptop" aria-hidden="true"></i>'
            + '<span><strong>' + esc(asset.name || ('#' + asset.id)) + '</strong>'
            + (assetSummary(asset) ? ' <small>' + esc(assetSummary(asset)) + '</small>' : '') + '</span></span>'
            + '<button type="button" class="tralla-icon-btn" data-edit-asset-pick title="Trocar ativo"><i class="ti ti-replace"></i></button>'
            + '<button type="button" class="tralla-icon-btn" data-edit-asset-clear title="Desvincular"><i class="ti ti-unlink"></i></button>';
    }

    function editMachineRow(machine, sequence) {
        var id = Number(machine.id);
        var linked = machine.asset || null;
        var assetBlock = editAssetHtml(linked);
        return '<div class="tralla-edit-machine" data-edit-machine data-machine-id="' + id + '"'
            + ' data-asset-type="' + attr(linked ? (linked.itemtype || '') : '') + '" data-asset-id="' + (linked ? Number(linked.id) : 0) + '">'
            + '<div class="tralla-edit-machine-head">'
            + '<strong>' + esc(machineDisplayTitle(machine, sequence)) + '</strong>'
            + '<button type="button" class="tralla-icon-btn" data-remove-edit-machine title="Remover do card">'
            + '<i class="ti ti-trash"></i></button></div>'
            + '<div class="tralla-machine-grid">'
            + '<div class="tralla-field"><label>Modelo</label>'
            + '<select data-edit-field="model_id">'
            + modelOptions(machine.plugin_tralla_machine_models_id || '').replace(/<option value="__new">[^<]*<\/option>/, '') + '</select></div>'
            + '<div class="tralla-field"><label>Status</label>'
            + '<select data-edit-field="status">' + machineStatusOptions(machine.status || '') + '</select></div>'
            + '<div class="tralla-field"><label>Avaliação Técnica</label>'
            + '<select data-edit-field="technical_rating">' + technicalRatingOptions(machine.technical_rating || '') + '</select></div>'
            + '</div>'
            + (assetBlock ? '<div class="tralla-edit-asset" data-edit-asset>' + assetBlock + '</div>' : '')
            + '<div class="tralla-field" style="margin-top:9px"><label>Relatório técnico</label>'
            + '<textarea data-edit-field="report" maxlength="200000" placeholder="Descreva o diagnóstico e o serviço executado...">'
            + esc(machine.report || '') + '</textarea></div>'
            + '<div class="tralla-machine-flags">'
            + serviceDoneCheck('data-edit-field', machine, '')
            + '<label class="tralla-check"><input type="checkbox" data-edit-field="needs_inventory" value="1"'
            + (Number(machine.needs_inventory) ? ' checked' : '') + '> Necessita inventariar</label>'
            + (isMaintenance ? '<label class="tralla-check tralla-check-backup"><input type="checkbox" data-edit-field="needs_backup" value="1"'
                + (Number(machine.needs_backup) ? ' checked' : '') + '> Precisa de backup</label>' : '')
            + '</div></div>';
    }

    function editNewMachineRow() {
        return '<div class="tralla-edit-new-machine" data-edit-new-machine>'
            + '<div class="tralla-edit-new-head">'
            + '<strong><i class="ti ti-device-laptop"></i> Nova máquina</strong>'
            + '<button type="button" class="tralla-icon-btn" data-remove-edit-new title="Remover">'
            + '<i class="ti ti-trash"></i></button></div>'
            + '<div class="tralla-add-machine-grid">'
            + '<div class="tralla-field"><label>Quantidade</label>'
            + '<input type="number" data-edit-new-quantity min="1" max="' + quantityMax() + '" step="1" value="1" inputmode="numeric"></div>'
            + '<div class="tralla-field"><label>Modelo</label><select data-edit-new-model>'
            + modelOptions('') + '</select></div>'
            + '</div>'
            + '</div>';
    }

    function openEditModal(card) {
        var machines = Array.isArray(card.machines) ? card.machines : [];
        var entities = Array.isArray(state.entities) ? state.entities : [];
        var hasEntities = entities.length > 0;

        var nameField = '<div class="tralla-field tralla-combobox-field">'
            + '<label for="tralla-edit-name">Nome do card *</label>'
            + '<div class="tralla-combobox">'
            + '<input id="tralla-edit-name" type="text" maxlength="255" value="' + attr(card.name) + '" required autocomplete="off"'
            + (hasEntities
                ? ' role="combobox" aria-autocomplete="list" aria-expanded="false"'
                    + ' aria-controls="tralla-edit-name-list" aria-haspopup="listbox"'
                : '')
            + '>'
            + (hasEntities
                ? '<div id="tralla-edit-name-list" class="tralla-combobox-list" role="listbox" hidden></div>'
                : '')
            + '</div></div>';

        var machineRows = machines.map(function (machine, index) {
            return editMachineRow(machine, index + 1);
        }).join('');

        var direct = !!(card.permissions || {}).tablet_edit;
        showModal('<form id="tralla-edit-form" class="tralla-form" novalidate>'
            + '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-pencil"></i> ' + (direct ? 'Editar card' : 'Solicitar edição') + '</h2>'
            + '<p>' + esc(displayCardCode(card.code, card.id)) + ' · ' + esc(card.name) + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">'
            + nameField
            + '<div class="tralla-field"><label for="tralla-edit-description">Descrição</label>'
            + '<textarea id="tralla-edit-description" rows="3" maxlength="2000">' + esc(card.description || '') + '</textarea></div>'
            + '<section class="tralla-detail-section">'
            + '<h3><i class="ti ti-device-desktop"></i> Máquinas</h3>'
            + '<div id="tralla-edit-machines">'
            + (machineRows || '<p class="tralla-empty-mini">Nenhuma máquina cadastrada.</p>')
            + '</div>'
            + '<button type="button" class="tralla-add-card" data-add-edit-machine>'
            + '<i class="ti ti-plus"></i> Adicionar modelo</button>'
            + '</section></div>'
            + '<div class="tralla-modal-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-tralla-close>Cancelar</button>'
            + '<button type="submit" class="tralla-btn tralla-btn-primary">'
            + (direct ? '<i class="ti ti-device-floppy"></i> Salvar alterações</button>'
                : '<i class="ti ti-send"></i> Solicitar aprovação</button>')
            + '</div></form>', true);

        if (hasEntities) {
            setupEntityCombobox('tralla-edit-name', 'tralla-edit-name-list');
        }
    }

    async function submitEditRequest(form) {
        if (!activeCard) {
            return;
        }
        var nameEl = form.querySelector('#tralla-edit-name');
        var name = nameEl ? nameEl.value.trim() : '';
        if (!name) {
            toast('Informe o nome do card.', 'error');
            if (nameEl) {
                nameEl.focus();
            }
            return;
        }

        var descriptionEl = form.querySelector('#tralla-edit-description');
        var description = descriptionEl ? descriptionEl.value : '';

        var machines = [];
        Array.prototype.forEach.call(form.querySelectorAll('[data-edit-machine]'), function (row) {
            var id = Number(row.dataset.machineId || 0);
            if (!id) {
                return;
            }
            var status = row.querySelector('[data-edit-field="status"]');
            var report = row.querySelector('[data-edit-field="report"]');
            var service = row.querySelector('[data-edit-field="service_done"]');
            var inventory = row.querySelector('[data-edit-field="needs_inventory"]');
            var backupField = row.querySelector('[data-edit-field="needs_backup"]');
            var modelField = row.querySelector('[data-edit-field="model_id"]');
            var entry = {
                id: id,
                status: status ? status.value : '',
                report: report ? report.value : '',
                service_done: service && service.checked ? 1 : 0,
                needs_inventory: inventory && inventory.checked ? 1 : 0
            };
            var ratingField = row.querySelector('[data-edit-field="technical_rating"]');
            if (ratingField && ratingField.value) { entry.technical_rating = ratingField.value; }
            if (backupField) { entry.needs_backup = backupField.checked ? 1 : 0; }
            if (modelField && Number(modelField.value) > 0) { entry.model_id = Number(modelField.value); }
            if (row.dataset.assetChanged === '1') {
                entry.asset_id = Number(row.dataset.assetId || 0);
                entry.asset_itemtype = entry.asset_id > 0 ? String(row.dataset.assetType || '') : '';
            }
            machines.push(entry);
        });

        var newMachines = [];
        var invalidQuantity = false;
        Array.prototype.forEach.call(form.querySelectorAll('[data-edit-new-machine]'), function (row) {
            var model = row.querySelector('[data-edit-new-model]');
            var quantityEl = row.querySelector('[data-edit-new-quantity]');
            var modelId = model ? Number(model.value) : 0;
            if (modelId <= 0) {
                return;
            }
            var quantity = quantityEl ? Number(quantityEl.value) : 1;
            if (!Number.isInteger(quantity) || quantity < 1 || quantity > quantityMax()) {
                invalidQuantity = true;
                return;
            }
            newMachines.push({ model_id: modelId, quantity: quantity });
        });
        if (invalidQuantity) {
            toast('Informe uma quantidade entre 1 e ' + quantityMax() + '.', 'error');
            return;
        }

        // Troca de modelo em máquina com ativo vinculado: o vínculo continua, então pede confirmação explícita.
        var linkedModelChanges = [];
        Array.prototype.forEach.call(form.querySelectorAll('[data-edit-machine]'), function (row) {
            var modelField = row.querySelector('[data-edit-field="model_id"]');
            var original = (activeCard.machines || []).filter(function (item) {
                return Number(item.id) === Number(row.dataset.machineId || 0);
            })[0];
            if (modelField && original && original.asset
                && Number(modelField.value) > 0
                && Number(modelField.value) !== Number(original.plugin_tralla_machine_models_id || 0)) {
                linkedModelChanges.push(machineDisplayTitle(original, 0) + ' (ativo: ' + (original.asset.name || ('#' + original.asset.id)) + ')');
            }
        });
        if (linkedModelChanges.length && !await checkboxConfirmation({
            title: 'Modelo com ativo vinculado',
            message: 'Estas máquinas já estão vinculadas a um ativo do GLPI e o vínculo será mantido: '
                + linkedModelChanges.join('; ') + '. Confirme que o ativo vinculado é mesmo desta máquina com o novo modelo.',
            confirmLabel: 'Manter vínculo e continuar'
        })) {
            return;
        }

        var submit = form.querySelector('button[type="submit"]');
        setBusy(submit, true);
        if ((activeCard.permissions || {}).tablet_edit) {
            try {
                if (!await checkboxConfirmation({
                    title: 'Editar card',
                    message: 'As alterações serão aplicadas agora, sem aprovação, e ficarão registradas no histórico do card.',
                    confirmLabel: 'Salvar alterações'
                })) {
                    setBusy(submit, false);
                    return;
                }
                var edited = await api('tablet_edit', {
                    id: activeCard.id,
                    name: name,
                    description: description,
                    machines: machines,
                    new_machines: newMachines
                });
                applyState(edited);
                closeModal();
                toast('Card editado.', 'success');
                await openCard(edited.card.id);
            } catch (error) {
                toast(error.message, 'error');
                setBusy(submit, false);
            }
            return;
        }
        try {
            if (!await checkboxConfirmation({
                title: 'Solicitar edição',
                message: 'Confirma o envio das alterações para aprovação?',
                confirmLabel: 'Solicitar edição'
            })) {
                setBusy(submit, false);
                return;
            }
            var data = await api('edit_request', {
                id: activeCard.id,
                name: name,
                description: description,
                machines: machines,
                new_machines: newMachines
            });
            applyState(data);
            closeModal();
            toast('Edição solicitada. Aguardando aprovação.', 'success');
            await openCard(data.card.id);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(submit, false);
        }
    }

    function renderDeletedCardsModal(data) {
        var cards = Array.isArray(data.cards) ? data.cards : [];
        var body;

        if (!cards.length) {
            body = '<p class="tralla-empty-mini tralla-table-empty">Nenhum card excluído neste quadro.</p>';
        } else {
            body = '<div class="tralla-table-scroll">'
                + '<table class="tralla-data-table tralla-deleted-table">'
                + '<thead><tr>'
                + '<th>Código</th><th>Nome</th><th>Motivo</th>'
                + '<th>Solicitado em</th><th>Excluído em</th>'
                + '<th>Solicitante</th><th>Aprovador</th><th>Lista anterior</th><th></th>'
                + '</tr></thead><tbody>'
                + cards.map(function (card) {
                    var cardId = Number(card.id);
                    return '<tr>'
                        + '<td><span class="tralla-cell-title">' + esc(displayCardCode(card.code, cardId)) + '</span></td>'
                        + '<td>' + esc(card.name || '—') + '</td>'
                        + '<td><span class="tralla-cell-details">' + esc(card.deletion_reason || '—') + '</span></td>'
                        + '<td>' + esc(card.requested_at_formatted || '—') + '</td>'
                        + '<td>' + esc(card.deleted_at_formatted || '—') + '</td>'
                        + '<td>' + esc(card.requester_name || '—') + '</td>'
                        + '<td>' + esc(card.decider_name || '—') + '</td>'
                        + '<td>' + esc(card.previous_list_name || '—') + '</td>'
                        + '<td class="tralla-table-actions">'
                        + '<button type="button" class="tralla-btn tralla-btn-ghost" data-restore-card="' + cardId + '">'
                        + '<i class="ti ti-arrow-back-up"></i> Restaurar</button></td>'
                        + '</tr>';
                }).join('')
                + '</tbody></table></div>';
        }

        return '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-trash"></i> Cards excluídos</h2>'
            + '<p>' + esc(state.board.name) + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">' + body + '</div>';
    }

    async function openDeletedModal() {
        try {
            var data = await api('deleted_cards', { boards_id: state.board.id });
            showModal(renderDeletedCardsModal(data), true);
            return true;
        } catch (error) {
            toast(error.message, 'error');
            return false;
        }
    }

    async function restoreDeletedCard(cardId, button) {
        var restoreConfirmed = await confirmDialog({
            title: 'Restaurar card',
            message: 'Restaurar este card ao quadro?',
            icon: 'ti-arrow-back-up',
            confirmLabel: 'Restaurar'
        });
        if (!restoreConfirmed) {
            return;
        }

        setBusy(button, true);
        try {
            var data = await api('restore_card', { id: cardId });
            applyState(data);
            toast('Card restaurado.', 'success');
            var refreshed = await openDeletedModal();
            if (!refreshed) {
                closeModal();
            }
        } catch (error) {
            toast(error.message, 'error');
            setBusy(button, false);
        }
    }

    function historyFilterOptions(items, selected, placeholder) {
        return '<option value="">' + esc(placeholder) + '</option>'
            + (items || []).map(function (item) {
                var value = String(item.value !== undefined ? item.value : item.id);
                return '<option value="' + attr(value) + '"' + (value === String(selected) ? ' selected' : '') + '>'
                    + esc(item.label !== undefined ? item.label : item.name) + '</option>';
            }).join('');
    }

    function renderHistoryModal(data) {
        var rows = Array.isArray(data.rows) ? data.rows : [];
        var options = data.options || {};
        var page = Math.max(1, Number(data.page) || 1);
        var pages = Math.max(1, Number(data.pages) || 0);
        var table;

        if (!rows.length) {
            table = '<p class="tralla-empty-mini tralla-table-empty">Nenhum evento encontrado.</p>';
        } else {
            table = '<div class="tralla-table-scroll">'
                + '<table class="tralla-data-table tralla-history-table">'
                + '<thead><tr>'
                + '<th>Data/hora</th><th>Card</th><th>Ação</th><th>Usuário</th><th>Detalhes</th>'
                + '</tr></thead><tbody>'
                + rows.map(function (row) {
                    return '<tr>'
                        + '<td>' + esc(row.date_formatted || '—') + '</td>'
                        + '<td><span class="tralla-cell-title">' + esc(displayCardCode(row.card_code, row.card_id)) + '</span>'
                        + (row.card_name ? '<span class="tralla-cell-sub">' + esc(row.card_name) + '</span>' : '')
                        + '</td>'
                        + '<td>' + esc(row.action_label || row.action || '—') + '</td>'
                        + '<td>' + esc(row.user_name || '—') + '</td>'
                        + '<td><span class="tralla-cell-details">' + esc(row.details || '—') + '</span></td>'
                        + '</tr>';
                }).join('')
                + '</tbody></table></div>';
        }

        var filters = '<form id="tralla-history-form" class="tralla-history-filters" novalidate>'
            + '<div class="tralla-field"><label for="tralla-history-card">Card</label>'
            + '<input id="tralla-history-card" type="text" name="card_id" value="' + attr(historyFilters.card_id) + '"'
            + ' placeholder="ID, #ID ou ID/etapa"></div>'
            + '<div class="tralla-field"><label for="tralla-history-user">Usuário do quadro</label>'
            + '<select id="tralla-history-user" name="users_id">'
            + historyFilterOptions(options.users, historyFilters.users_id, 'Todos os usuários') + '</select></div>'
            + '<div class="tralla-field tralla-history-machine-filter"><label for="tralla-history-machine">Máquina</label>'
            + '<input id="tralla-history-machine" type="text" name="machine_query" maxlength="255"'
            + ' value="' + attr(historyFilters.machine_query) + '" placeholder="Nome, série ou ID da máquina"></div>'
            + '<div class="tralla-field"><label for="tralla-history-model">Modelo</label>'
            + '<select id="tralla-history-model" name="model_id">'
            + historyFilterOptions(options.models, historyFilters.model_id, 'Todos os modelos') + '</select></div>'
            + '<div class="tralla-field"><label for="tralla-history-action">Tipo de atualização</label>'
            + '<select id="tralla-history-action" name="history_action">'
            + historyFilterOptions(options.actions, historyFilters.history_action, 'Todas as ações') + '</select></div>'
            + '<div class="tralla-field"><label for="tralla-history-date-from">Data inicial</label>'
            + '<input id="tralla-history-date-from" type="date" name="date_from" value="' + attr(historyFilters.date_from) + '"></div>'
            + '<div class="tralla-field"><label for="tralla-history-date-to">Data final</label>'
            + '<input id="tralla-history-date-to" type="date" name="date_to" value="' + attr(historyFilters.date_to) + '"></div>'
            + '<div class="tralla-history-filter-actions">'
            + '<button type="submit" class="tralla-btn tralla-btn-primary"><i class="ti ti-filter"></i> Filtrar</button>'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-history-clear>Limpar</button>'
            + '</div></form>';

        var pagination = '<div class="tralla-history-pagination">'
            + '<span class="tralla-history-page-label">Página ' + page + ' de ' + pages + '</span>'
            + '<div class="tralla-history-pagination-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-history-page="prev"'
            + (page <= 1 ? ' disabled' : '') + '>'
            + '<i class="ti ti-chevron-left"></i> Anterior</button>'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-history-page="next"'
            + (page >= pages ? ' disabled' : '') + '>'
            + 'Próxima <i class="ti ti-chevron-right"></i></button>'
            + '</div></div>';

        return '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-history"></i> Histórico do quadro</h2>'
            + '<p>' + esc(state.board.name) + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">' + filters + table + pagination + '</div>';
    }

    async function openHistoryModal() {
        try {
            var data = await api('board_history', {
                boards_id: state.board.id,
                card_id: historyFilters.card_id,
                date_from: historyFilters.date_from,
                date_to: historyFilters.date_to,
                users_id: historyFilters.users_id,
                machine_query: historyFilters.machine_query,
                model_id: historyFilters.model_id,
                history_action: historyFilters.history_action,
                page: historyPage
            });
            historyPages = Math.max(1, Number(data.pages) || 0);
            showModal(renderHistoryModal(data), true);
        } catch (error) {
            toast(error.message, 'error');
        }
    }

    function setSaveState(machineEl, statusText) {
        var stateEl = machineEl ? machineEl.querySelector('[data-machine-state]') : null;
        if (!stateEl) {
            return;
        }
        stateEl.className = 'tralla-save-state is-' + statusText;
        stateEl.textContent = statusText === 'saving' ? 'Salvando...' : (statusText === 'saved' ? 'Salvo' : 'Erro ao salvar');
    }

    function collectMachineFields(machineEl) {
        var payload = { machine_id: Number(machineEl.dataset.machineId) };
        Array.prototype.forEach.call(machineEl.querySelectorAll('[data-machine-field]'), function (field) {
            var name = field.dataset.machineField;
            if (!name) {
                return;
            }
            if (field.type === 'checkbox') {
                payload[name] = field.checked ? 1 : 0;
            } else {
                payload[name] = field.value;
            }
        });
        return payload;
    }

    function updateProgressDom(progress) {
        var summary = modalRoot.querySelector('[data-progress-summary]');
        if (!summary) {
            return;
        }
        var bar = summary.querySelector('[data-progress-bar]');
        var label = summary.querySelector('[data-progress-label]');
        var track = summary.querySelector('.tralla-progress');
        if (bar) {
            bar.style.width = progress.percent + '%';
        }
        if (track) {
            track.classList.toggle('is-complete', progress.percent >= 100);
        }
        if (label) {
            label.textContent = progress.filled + '/' + progress.total;
        }
    }

    function applyMachineResponse(machineEl, data) {
        var machineId = Number(machineEl.dataset.machineId);
        var machines = activeCard
            ? (Number(activeCard.stage) === 2 && activeCard.parent ? activeCard.parent.machines : activeCard.machines)
            : null;
        if (Array.isArray(machines)) {
            var local = machines.find(function (machine) {
                return Number(machine.id) === machineId;
            });
            if (local) {
                if (data.machine) {
                    Object.keys(data.machine).forEach(function (key) {
                        local[key] = data.machine[key];
                    });
                }
                local.is_filled = String(local.report || '').trim() !== ''
                    && !!local.service_done && (local.status === 'done' || local.status === 'not_repairable' || local.status === 'warranty' || local.status === 'damaged' || local.status === 'pending');
            }
            var pill = machineEl.querySelector('.tralla-pill');
            if (pill) {
                pill.className = 'tralla-pill ' + (local && local.is_filled ? 'done' : 'pending');
                pill.textContent = (local && local.is_filled) ? 'Preenchida' : 'Pendente';
            }
            var progress = data.progress || machineProgress(machines);
            updateProgressDom(progress);
        }
    }

    function saveMachine(machineEl) {
        if (!machineEl || !machineEl.isConnected) {
            return Promise.resolve();
        }
        var machineId = Number(machineEl.dataset.machineId);
        if (!machineId) {
            return Promise.resolve();
        }
        var cardId = activeCard && Number(activeCard.id);
        setSaveState(machineEl, 'saving');
        machineSaveQueue = machineSaveQueue.then(async function () {
            if (!machineEl.isConnected || !activeCard || Number(activeCard.id) !== cardId) {
                return;
            }
            var data = await api('machine_update', collectMachineFields(machineEl));
            if (!machineEl.isConnected || !activeCard || Number(activeCard.id) !== cardId) {
                return;
            }
            applyMachineResponse(machineEl, data);
            if (activeCard && activeCard.permissions) {
                activeCard.permissions.finalize = !!data.can_finalize && !!activeCard.permissions.edit_machines;
            }
            refreshSideActions();
            setSaveState(machineEl, 'saved');
            shouldRefreshBoard = true;
        }).catch(function (error) {
            setSaveState(machineEl, 'error');
            toast(error.message, 'error');
        });
        return machineSaveQueue;
    }

    function scheduleMachineSave(machineEl) {
        var machineId = Number(machineEl.dataset.machineId);
        if (!machineId) {
            return;
        }
        setSaveState(machineEl, 'saving');
        if (saveTimers[machineId]) {
            window.clearTimeout(saveTimers[machineId]);
        }
        saveTimers[machineId] = window.setTimeout(function () {
            delete saveTimers[machineId];
            saveMachine(machineEl);
        }, 700);
    }

    function flushMachineSave(machineEl) {
        var machineId = Number(machineEl.dataset.machineId);
        if (saveTimers[machineId]) {
            window.clearTimeout(saveTimers[machineId]);
            delete saveTimers[machineId];
            saveMachine(machineEl);
        }
    }

    function updateBulkSelection() {
        var all = Array.prototype.slice.call(modalRoot.querySelectorAll('[data-select-machine]'));
        var selected = all.filter(function (checkbox) { return checkbox.checked; });
        var selectAll = modalRoot.querySelector('[data-select-all-machines]');
        var count = modalRoot.querySelector('[data-bulk-count]');
        var editor = modalRoot.querySelector('[data-bulk-editor]');

        if (selectAll) {
            selectAll.checked = all.length > 0 && selected.length === all.length;
            selectAll.indeterminate = selected.length > 0 && selected.length < all.length;
        }
        if (count) {
            count.textContent = selected.length + (selected.length === 1 ? ' selecionada' : ' selecionadas');
        }
        if (editor) {
            editor.hidden = selected.length === 0;
        }
        all.forEach(function (checkbox) {
            checkbox.closest('.tralla-machine').classList.toggle('is-selected', checkbox.checked);
        });
    }

    async function applyBulkMachines(button) {
        if (!activeCard || !activeCard.permissions || !activeCard.permissions.edit_machines) {
            return;
        }
        var cardId = Number(activeCard.id);
        var machineIds = Array.prototype.slice.call(modalRoot.querySelectorAll('[data-select-machine]:checked'))
            .map(function (checkbox) { return Number(checkbox.dataset.selectMachine); });
        if (!machineIds.length) {
            toast('Selecione as máquinas que deseja editar.', 'error');
            return;
        }

        var changes = {};
        Array.prototype.forEach.call(modalRoot.querySelectorAll('[data-bulk-use]:checked'), function (checkbox) {
            var field = checkbox.dataset.bulkUse;
            var input = modalRoot.querySelector('[data-bulk-value="' + field + '"]');
            if (input) {
                changes[field] = input.value;
            }
        });
        if (!Object.keys(changes).length) {
            toast('Marque ao menos um campo para alterar.', 'error');
            return;
        }
        if (changes.technical_rating === '') {
            toast('Selecione a avaliação técnica.', 'error');
            return;
        }
        if (changes.status === '__select') {
            toast('Selecione o novo status.', 'error');
            return;
        }

        var confirmed = await confirmDialog({
            title: 'Aplicar edição em massa',
            message: 'Atualizar ' + machineIds.length + (machineIds.length === 1 ? ' máquina' : ' máquinas')
                + ' deste card?' + (Object.prototype.hasOwnProperty.call(changes, 'report')
                    ? ' O relatório atual das selecionadas será substituído.' : ''),
            confirmLabel: 'Aplicar alterações',
            icon: 'ti-device-floppy'
        });
        if (!confirmed || !activeCard || Number(activeCard.id) !== cardId) {
            return;
        }

        setBusy(button, true);
        try {
            Array.prototype.forEach.call(modalRoot.querySelectorAll('[data-machine-id]'), flushMachineSave);
            await machineSaveQueue;
            if (!activeCard || Number(activeCard.id) !== cardId) {
                return;
            }
            var data = await api('machine_bulk_update', Object.assign({
                card_id: cardId,
                machine_ids: machineIds
            }, changes));
            applyState(data);
            if (activeCard && Number(activeCard.id) === cardId) {
                activeCard = data.card;
                renderCardModal(data.card);
            }
            shouldRefreshBoard = false;
            toast('Máquinas atualizadas.', 'success');
        } catch (error) {
            setBusy(button, false);
            toast(error.message, 'error');
        }
    }

    /* ------------------------------------------------------------- models */

    function modelOptions(selected) {
        var options = '<option value="">Selecione um modelo...</option>';
        (state.models || []).slice().sort(function (left, right) {
            return String(left.name || '').localeCompare(String(right.name || ''), 'pt-BR', {
                sensitivity: 'base', numeric: true
            }) || Number(left.id) - Number(right.id);
        }).forEach(function (model) {
            options += '<option value="' + Number(model.id) + '"'
                + (String(model.id) === String(selected) ? ' selected' : '') + '>'
                + esc(model.name) + '</option>';
        });
        if (can.create_card) {
            options += '<option value="__new">+ Cadastrar novo modelo...</option>';
        }
        return options;
    }

    async function createModel(name) {
        var data = await api('model_add', {
            name: name,
            entities_id: state.board.entities_id
        });
        state.models = state.models || [];
        state.models.push(data.model);
        return data.model;
    }

    function normalizeSearchText(value) {
        return String(value === null || value === undefined ? '' : value)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function entityMatches(entity, query) {
        var terms = normalizeSearchText(query).split(/\s+/).filter(function (term) {
            return term !== '';
        });
        if (!terms.length) {
            return true;
        }
        var haystack = normalizeSearchText((entity.name || '') + ' ' + (entity.completename || ''));
        return terms.every(function (term) {
            return haystack.indexOf(term) !== -1;
        });
    }

    function renderEntityOptions(query, list) {
        if (!list) {
            return;
        }
        var entities = Array.isArray(state.entities) ? state.entities : [];
        var matches = entities.filter(function (entity) {
            return entityMatches(entity, query);
        }).slice(0, 60);

        if (!matches.length) {
            list.innerHTML = '<div class="tralla-combobox-empty">Nenhuma entidade encontrada.</div>';
            list.hidden = false;
            return;
        }

        list.innerHTML = matches.map(function (entity, index) {
            var name = String(entity.name || '');
            return '<button type="button" class="tralla-combobox-option" role="option"'
                + ' id="' + attr(list.id) + '-entity-' + index + '" aria-selected="false"'
                + ' data-entity-name="' + attr(name) + '" data-entity-id="' + Number(entity.id) + '">'
                + '<span>' + esc(name) + '</span></button>';
        }).join('');
        list.hidden = false;
    }

    function closeEntityOptions(input) {
        if (!input) {
            return;
        }
        var listId = input.getAttribute('aria-controls');
        var list = listId ? document.getElementById(listId) : null;
        if (list) {
            list.hidden = true;
        }
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }

    function selectEntityOption(input, option) {
        if (!input || !option) {
            return;
        }
        input.value = option.dataset.entityName || '';
        input.classList.remove('is-entity-invalid');
        input.classList.add('is-entity-selected');
        var entityId = document.getElementById(input.id + '-entity-id');
        if (entityId) {
            entityId.value = option.dataset.entityId || '';
        }
        closeEntityOptions(input);
    }

    function setupEntityCombobox(inputId, listId) {
        inputId = inputId || 'tralla-create-name';
        listId = listId || 'tralla-create-name-list';
        var input = document.getElementById(inputId);
        var list = document.getElementById(listId);
        if (!input || !list) {
            return;
        }

        function openList() {
            renderEntityOptions(input.value, list);
            input.setAttribute('aria-expanded', 'true');
        }

        input.addEventListener('click', openList);
        input.addEventListener('input', function () {
            input.classList.remove('is-entity-selected', 'is-entity-invalid');
            var entityId = document.getElementById(input.id + '-entity-id');
            if (entityId) {
                entityId.value = '';
            }
            openList();
        });
        input.addEventListener('keydown', function (event) {
            var options = Array.prototype.slice.call(list.querySelectorAll('[role="option"]'));
            var active = list.querySelector('[role="option"].is-active');
            var index = options.indexOf(active);

            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (list.hidden) {
                    openList();
                    return;
                }
                if (!options.length) {
                    return;
                }
                event.preventDefault();
                if (event.key === 'ArrowDown') {
                    index = index < 0 ? 0 : (index + 1) % options.length;
                } else {
                    index = index <= 0 ? options.length - 1 : index - 1;
                }
                options.forEach(function (option) {
                    option.classList.remove('is-active');
                    option.setAttribute('aria-selected', 'false');
                });
                options[index].classList.add('is-active');
                options[index].setAttribute('aria-selected', 'true');
                input.setAttribute('aria-activedescendant', options[index].id);
                return;
            }

            if (event.key === 'Enter' && !list.hidden && active) {
                event.preventDefault();
                selectEntityOption(input, active);
                return;
            }

            if (event.key === 'Escape' && !list.hidden) {
                event.preventDefault();
                event.stopPropagation();
                closeEntityOptions(input);
            }
        });
        input.addEventListener('blur', function () {
            window.setTimeout(function () {
                closeEntityOptions(input);
            }, 120);
        });
        list.addEventListener('mousedown', function (event) {
            event.preventDefault();
        });
        list.addEventListener('click', function (event) {
            var option = event.target.closest('[role="option"]');
            if (option) {
                event.preventDefault();
                selectEntityOption(input, option);
            }
        });
    }

    function quantityMax() {
        return Math.max(1, Number(state.machine_quantity_max || 999));
    }

    function updateCreateMachineSummary(row) {
        var model = row.querySelector('[data-create-model]');
        var quantity = row.querySelector('[data-create-quantity]');
        var summary = row.querySelector('[data-create-summary]');
        if (!model || !quantity || !summary) {
            return;
        }
        // Ativo do GLPI só para uma máquina avulsa (quantidade 1).
        var assetHolder = row.querySelector('[data-create-asset]');
        if (assetHolder) {
            var single = Number(quantity.value) === 1 && Number(model.value) > 0;
            assetHolder.hidden = !single;
            if (!single) {
                delete row.dataset.assetId;
                delete row.dataset.assetType;
                var chip = assetHolder.querySelector('[data-create-asset-chip]');
                if (chip) { chip.hidden = true; chip.textContent = ''; }
            }
        }
        var option = model.options[model.selectedIndex];
        var modelName = option && option.value && option.value !== '__new'
            ? option.textContent.trim()
            : '';
        var count = Number(quantity.value || 0);
        if (modelName && count > 0) {
            summary.textContent = count + 'x ' + modelName;
            summary.hidden = false;
        } else {
            summary.textContent = '';
            summary.hidden = true;
        }
    }

    function addCreateMachineRow() {
        var container = document.getElementById('tralla-create-machines');
        if (!container) {
            return;
        }
        var row = document.createElement('div');
        row.className = 'tralla-create-machine';
        row.setAttribute('data-create-machine', '');
        row.innerHTML = '<div class="tralla-add-machine-grid tralla-create-machine-grid">'
            + '<div class="tralla-field"><label>Quantidade *</label>'
            + '<input type="number" data-create-quantity min="1" max="' + quantityMax()
            + '" step="1" value="1" inputmode="numeric"></div>'
            + '<div class="tralla-field"><label>Modelo *</label><select data-create-model>'
            + modelOptions('') + '</select></div>'
            + '</div>'
            + '<div class="tralla-create-machine-summary" data-create-summary aria-live="polite" hidden></div>'
            + (Object.keys(assetTypes()).length
                ? '<div class="tralla-asset-link tralla-create-asset" data-create-asset hidden>'
                    + '<button type="button" class="tralla-btn tralla-btn-ghost" data-create-asset-pick><i class="ti ti-link"></i> Vincular ativo do GLPI (opcional)</button>'
                    + '<span class="tralla-create-asset-chip" data-create-asset-chip hidden></span></div>'
                : '')
            + '<button type="button" class="tralla-icon-btn" data-remove-create-machine title="Remover modelo">'
            + '<i class="ti ti-x"></i></button>';
        container.appendChild(row);
        updateCreateMachineSummary(row);
    }

    /* ------------------------------------------------------- create card */

    function inlineComposerInput(form) {
        return form ? form.querySelector('textarea[name="name"]') : null;
    }

    function resizeInlineComposer(input) {
        if (!input) {
            return;
        }
        input.style.height = 'auto';
        input.style.height = Math.max(56, Math.min(160, input.scrollHeight)) + 'px';
    }

    function syncInlineComposerSubmit(form) {
        if (!form) {
            return;
        }
        var input = inlineComposerInput(form);
        var submit = form.querySelector('button[type="submit"]');
        if (input && submit) {
            submit.disabled = !input.value.trim();
        }
    }

    function focusInlineComposer() {
        var form = document.querySelector('[data-inline-card-form]');
        if (!form) {
            return;
        }
        var input = inlineComposerInput(form);
        if (!input) {
            return;
        }
        input.focus();
        resizeInlineComposer(input);
        input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function openInlineCardComposer(listId) {
        if (isMaintenance || !can.create_card) {
            return;
        }
        inlineComposerListId = Number(listId);
        renderBoard();
        focusInlineComposer();
    }

    function closeInlineCardComposer() {
        var listId = inlineComposerListId;
        inlineComposerListId = null;
        renderBoard();
        if (listId) {
            var button = document.querySelector('[data-add-card="' + listId + '"]');
            if (button) {
                button.focus();
            }
        }
    }

    function renderInlineCardComposer(listId) {
        var inputId = 'tralla-inline-card-' + listId;
        return '<form class="tralla-inline-card-form" data-inline-card-form data-list-id="' + listId + '" novalidate>'
            + '<label class="tralla-visually-hidden" for="' + inputId + '">Título do card</label>'
            + '<textarea id="' + inputId + '" name="name" rows="1" maxlength="255"'
            + ' placeholder="Insira um título ou cole um link" autocomplete="off"></textarea>'
            + '<div class="tralla-inline-card-actions">'
            + '<button type="submit" class="tralla-btn tralla-btn-primary" disabled>Adicionar card</button>'
            + '<button type="button" class="tralla-icon-btn tralla-inline-card-cancel" data-inline-card-cancel'
            + ' aria-label="Cancelar" title="Cancelar"><i class="ti ti-x" aria-hidden="true"></i></button>'
            + '</div></form>';
    }

    function createUpdateItemRow(first) {
        return '<div class="tralla-update-create-item">'
            + '<input class="tralla-update-create-title" type="text" maxlength="500" placeholder="'
            + (first ? 'Primeiro item' : 'Novo item') + '">'
            + '<label class="tralla-update-create-attach" title="Anexar até 10 arquivos de 100 MB">'
            + '<i class="ti ti-paperclip" aria-hidden="true"></i><span>Anexar</span>'
            + '<input type="file" multiple data-update-create-files></label>'
            + (first ? '' : '<button type="button" class="tralla-icon-btn" data-update-remove-create-item'
                + ' aria-label="Remover item" title="Remover item"><i class="ti ti-x"></i></button>')
            + '<small class="tralla-update-create-file-count">Nenhum arquivo selecionado</small></div>';
    }

    function openCreateUpdateCard(list) {
        if (addCardBlockedCategories[list.category]) { return; }
        showModal('<form id="tralla-create-update-form" class="tralla-form" data-list-id="'
            + Number(list.id) + '">'
            + '<div class="tralla-modal-head"><div><h2><i class="ti ti-refresh"></i> Nova atualização</h2>'
            + '<p>' + esc(list.name) + '</p></div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">'
            + '<div class="tralla-field"><label for="tralla-update-title">Título *</label>'
            + '<input id="tralla-update-title" name="name" type="text" maxlength="255" required autofocus></div>'
            + '<fieldset class="tralla-card-workflow-choice"><legend>Como deseja organizar?</legend>'
            + '<div class="tralla-card-workflow-options">'
            + '<label class="tralla-card-workflow-option"><input type="radio" name="mode" value="description" checked>'
            + '<span><i class="ti ti-file-text"></i><strong>Descrição</strong><small>Explique a atualização em texto e anexe arquivos depois</small></span></label>'
            + '<label class="tralla-card-workflow-option"><input type="radio" name="mode" value="checklist">'
            + '<span><i class="ti ti-list-check"></i><strong>Checklist</strong><small>Adicione itens e arquivos a cada etapa</small></span></label>'
            + '</div></fieldset>'
            + '<div class="tralla-field" data-update-description><label for="tralla-update-description">Descrição</label>'
            + '<textarea id="tralla-update-description" name="description" rows="7" maxlength="200000"'
            + ' placeholder="Descreva a situação ou o que precisa ser atualizado..."></textarea></div>'
            + '<div class="tralla-field" data-update-checklist hidden><label>Itens da checklist</label>'
            + '<div id="tralla-update-create-items">' + createUpdateItemRow(true) + '</div>'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-update-add-create-item>'
            + '<i class="ti ti-plus"></i> Adicionar item</button>'
            + '<small>Até 10 arquivos de 100 MB por item. Você também poderá adicionar arquivos depois.</small></div>'
            + '<div class="tralla-call-file-progress" data-update-create-progress role="status" hidden></div>'
            + '</div><div class="tralla-modal-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-tralla-close>Cancelar</button>'
            + '<button type="submit" class="tralla-btn tralla-btn-primary">Criar card</button></div></form>');
    }

    async function submitCreateUpdate(form) {
        var name = form.querySelector('[name="name"]').value.trim();
        var mode = form.querySelector('[name="mode"]:checked').value;
        var rows = Array.prototype.map.call(form.querySelectorAll('.tralla-update-create-item'), function (row) {
            var files = Array.prototype.slice.call(row.querySelector('[data-update-create-files]').files || []);
            return { title: row.querySelector('.tralla-update-create-title').value.trim(), files: files };
        });
        var items = rows.filter(function (row) { return row.title; });
        if (!name) { toast('Informe o título da atualização.', 'error'); return; }
        if (mode === 'checklist' && rows.some(function (row) { return !row.title && row.files.length; })) {
            toast('Dê um nome a cada item que contém arquivos.', 'error'); return;
        }
        if (mode === 'checklist' && items.some(function (row) { return row.files.length > 10; })) {
            toast('Cada item aceita até 10 arquivos.', 'error'); return;
        }
        if (mode === 'checklist' && items.some(function (row) {
            return row.files.some(function (file) { return file.size < 1 || file.size > 104857600; });
        })) { toast('Cada arquivo deve ter até 100 MB e não pode estar vazio.', 'error'); return; }
        var button = form.querySelector('button[type="submit"]');
        var progress = form.querySelector('[data-update-create-progress]');
        setBusy(button, true);
        var createdCardId = 0;
        var uploadError = null;
        try {
            var data = await api('update_create', {
                boards_id: state.board.id, list_id: Number(form.dataset.listId), name: name,
                mode: mode, description: form.querySelector('[name="description"]').value,
                items: mode === 'checklist' ? items.map(function (row) { return row.title; }) : []
            });
            createdCardId = Number(data.card.id);
            applyState(data);
            if (mode === 'checklist' && items.some(function (row) { return row.files.length; })) {
                var savedItems = data.card.update_items || [];
                if (savedItems.length !== items.length) {
                    throw new Error('O card foi criado, mas não foi possível associar os arquivos aos itens.');
                }
                progress.hidden = false;
                for (var i = 0; i < items.length; i++) {
                    if (!items[i].files.length) { continue; }
                    var itemTitle = items[i].title;
                    await uploadFileChunks(createdCardId, Number(savedItems[i].id), items[i].files,
                        function (fileName, percent) {
                            progress.textContent = 'Item ' + (i + 1) + '/' + items.length + ': '
                                + itemTitle + ' · ' + fileName + ' · ' + percent + '%';
                        });
                }
            }
        } catch (error) {
            if (!createdCardId) {
                toast(error.message, 'error');
                setBusy(button, false);
                return;
            }
            uploadError = error;
        }
        closeModal();
        try {
            await refreshState();
            await openCard(createdCardId);
        } catch (error) {
            toast('Card criado. Atualize a página para ver todos os arquivos: ' + error.message, 'error');
            return;
        }
        toast(uploadError
            ? 'Card criado, mas nem todos os arquivos foram enviados: ' + uploadError.message
            : 'Atualização criada.', uploadError ? 'error' : 'success');
    }

    var updateTextTimers = {};
    var updateTextQueue = Promise.resolve();

    function queueUpdateText(input) {
        var field = input.dataset.updateText;
        if (!activeCard || !field) { return; }
        var id = Number(activeCard.id);
        var value = input.value;
        input.dataset.saveState = 'Salvando...';
        window.clearTimeout(updateTextTimers[field]);
        updateTextTimers[field] = window.setTimeout(function () {
            delete updateTextTimers[field];
            updateTextQueue = updateTextQueue.catch(function () { }).then(async function () {
                var data = await api('update_text', { id: id, field: field, value: value });
                if (activeCard && Number(activeCard.id) === id) {
                    activeCard[field] = data.card[field];
                    input.dataset.saveState = 'Salvo';
                }
                applyState(data);
            }).catch(function (error) {
                input.dataset.saveState = 'Falha ao salvar';
                toast(error.message, 'error');
            });
        }, 600);
    }

    async function flushUpdateText() {
        Object.keys(updateTextTimers).forEach(function (field) {
            window.clearTimeout(updateTextTimers[field]);
            delete updateTextTimers[field];
        });
        if (!activeCard) { return; }
        var card = activeCard;
        var id = Number(card.id);
        var inputs = Array.prototype.slice.call(modalRoot.querySelectorAll('[data-update-text]'));
        await updateTextQueue;
        for (var i = 0; i < inputs.length; i++) {
            var input = inputs[i];
            if (input.value !== String(card[input.dataset.updateText] || '')) {
                var data = await api('update_text', { id: id, field: input.dataset.updateText, value: input.value });
                card[input.dataset.updateText] = data.card[input.dataset.updateText];
                applyState(data);
            }
        }
    }

    async function updateTransition(action, cardId) {
        var id = Number(cardId || (activeCard && activeCard.id));
        if (!id) { return; }
        try {
            if (activeCard && Number(activeCard.id) === id) { await flushUpdateText(); }
            var data = await api('update_transition', { id: id, transition: action });
            applyState(data);
            if (activeCard && Number(activeCard.id) === id) { await openCard(id); }
            toast(action === 'take' ? 'Atualização assumida.'
                : (action === 'schedule' ? 'Movida para Pendente.' : 'Atualização concluída.'), 'success');
        } catch (error) { toast(error.message, 'error'); }
    }

    async function updateItem(action, itemId, title) {
        if (!activeCard) { return; }
        var id = Number(activeCard.id);
        try {
            await flushUpdateText();
            var data = await api('update_item', {
                id: id, item_id: Number(itemId || 0), item_action: action, title: title || ''
            });
            applyState(data);
            await openCard(id);
        } catch (error) { toast(error.message, 'error'); }
    }

    function openCreateCard(listId) {
        var list = state.lists.find(function (item) {
            return Number(item.id) === Number(listId);
        });
        if (!list) {
            return;
        }

        if (isUpdates) {
            openCreateUpdateCard(list);
            return;
        }

        if (!isMaintenance) {
            openInlineCardComposer(listId);
            return;
        }

        if (addCardBlockedCategories[list.category]) {
            return;
        }

        var machinesSection = isMaintenance
            ? '<section class="tralla-detail-section" data-create-machines-section>'
                + '<h3><i class="ti ti-device-desktop"></i> Máquinas *</h3>'
                + '<div id="tralla-create-machines"></div>'
                + '<button type="button" class="tralla-add-card" data-add-create-machine style="margin:0;padding-left:0">'
                + '<i class="ti ti-plus"></i> Adicionar outro modelo</button>'
                + '</section>'
            : '';

        var entities = Array.isArray(state.entities) ? state.entities : [];
        var hasEntities = entities.length > 0;
        var callCategories = state.call_categories || {};
        var categoryOptions = Object.keys(callCategories).map(function (category) {
            return '<option value="' + attr(category) + '">' + esc(category) + '</option>';
        }).join('');
        var categoryFields = isMaintenance
            ? '<div class="tralla-form-row" data-create-category-section hidden>'
                + '<div class="tralla-field"><label for="tralla-create-category">Categoria *</label>'
                + '<select id="tralla-create-category" name="call_category" required>'
                + '<option value="">Selecione uma categoria...</option>' + categoryOptions + '</select></div>'
                + '<div class="tralla-field"><label for="tralla-create-subcategory">Subcategoria *</label>'
                + '<select id="tralla-create-subcategory" name="call_subcategory" required disabled>'
                + '<option value="">Selecione a categoria primeiro...</option></select></div></div>'
            : '';
        var nameField = '<div class="tralla-field tralla-combobox-field">'
            + '<label for="tralla-create-name">Nome do card *</label>'
            + '<div class="tralla-combobox">'
            + '<input id="tralla-create-name" type="text" name="name" maxlength="255" required autocomplete="off"'
            + ' placeholder="Busque e selecione uma entidade..."'
            + (hasEntities
                ? ' role="combobox" aria-autocomplete="list" aria-expanded="false"'
                    + ' aria-controls="tralla-create-name-list" aria-haspopup="listbox"'
                : '')
            + '>'
            + '<input id="tralla-create-name-entity-id" type="hidden" name="entity_id" value="">'
            + (hasEntities
                ? '<div id="tralla-create-name-list" class="tralla-combobox-list" role="listbox" hidden></div>'
                : '')
            + '</div><small>Digite para buscar e clique em uma entidade da lista.</small></div>';

        showModal('<form id="tralla-create-card-form" class="tralla-form" data-list-id="' + Number(listId) + '" novalidate>'
            + '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-plus"></i> Novo card</h2>'
            + '<p>' + esc(list.name) + ' · ' + (isMaintenance ? 'Fluxo de manutenção' : 'Quadro normal') + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">'
            + '<fieldset class="tralla-card-workflow-choice"><legend>Qual tipo de card?</legend>'
            + '<div class="tralla-card-workflow-options">'
            + '<label class="tralla-card-workflow-option"><input type="radio" name="workflow_type" value="maintenance" checked>'
            + '<span><i class="ti ti-tool"></i><strong>Manutenção</strong><small>Equipamentos, aprovação e retirada</small></span></label>'
            + '<label class="tralla-card-workflow-option"><input type="radio" name="workflow_type" value="call">'
            + '<span><i class="ti ti-headset"></i><strong>Chamado</strong><small>Situação, atendimento e aprovação</small></span></label>'
            + '</div>'
            + '</fieldset>'
            + '<section class="tralla-create-basics">'
            + '<h3><i class="ti ti-list-details"></i> Dados do atendimento</h3>'
            + nameField
            + categoryFields
            + '</section>'
            + machinesSection
            + '<section class="tralla-detail-section tralla-create-call-description" data-create-call-section hidden>'
            + '<div class="tralla-field"><label for="tralla-create-description">Descrição da situação *</label>'
            + '<textarea id="tralla-create-description" name="description" rows="6" maxlength="200000"'
            + ' placeholder="Descreva o que aconteceu, o impacto e as informações necessárias para o atendimento..."></textarea>'
            + '<small>O técnico poderá registrar o relatório do atendimento ao assumir o chamado.</small></div></section>'
            + (state.board && state.board.can_defer_call
                ? '<fieldset class="tralla-card-workflow-choice tralla-call-release-choice" data-call-release-section hidden>'
                    + '<legend>Quando disponibilizar o chamado?</legend>'
                    + '<div class="tralla-card-workflow-options">'
                    + '<label class="tralla-card-workflow-option"><input type="radio" name="release_mode" value="later" checked>'
                    + '<span><i class="ti ti-lock"></i><strong>Disponibilizar depois</strong><small>Bloqueia o chamado e envia para Manutenção Aprovação, onde a prioridade é definida</small></span></label>'
                    + '<label class="tralla-card-workflow-option"><input type="radio" name="release_mode" value="now">'
                    + '<span><i class="ti ti-lock-open"></i><strong>Disponibilizar agora</strong><small>Somente chamados P1 (Alta). O botão Pegar fica disponível imediatamente</small></span></label>'
                    + '</div>'
                    + '<div class="tralla-p1-confirm" data-p1-confirm hidden role="alert">'
                    + '<div class="tralla-p1-confirm-head"><i class="ti ti-alert-triangle" aria-hidden="true"></i>'
                    + '<strong>ATENÇÃO: este chamado será tratado como P1 · PRIORIDADE ALTA</strong></div>'
                    + '<p>Disponibilizar agora pula a aprovação e define a prioridade <b>P1 (ALTA)</b> automaticamente. '
                    + 'Os prazos começam a contar agora: <b>1º atendimento em ' + esc(priorityInfo('P1').first || '30 min') + '</b>, '
                    + '<b>resposta paliativa em ' + esc(priorityInfo('P1').palliative || '4 h') + '</b> e '
                    + '<b>resposta definitiva em ' + esc(priorityInfo('P1').definitive || '8 h') + '</b>.</p>'
                    + '<p>Use somente para situações críticas, que param o atendimento. Se não for urgente, escolha <b>Disponibilizar depois</b>.</p>'
                    + '<label class="tralla-p1-confirm-check"><input type="checkbox" name="confirm_p1" value="1">'
                    + '<span>Tenho certeza de que este chamado é <b>NÍVEL P1 (ALTO)</b></span></label>'
                    + '</div></fieldset>'
                : '')
            + (isMaintenance && state.board && state.board.can_defer_call
                ? '<label class="tralla-create-draft-check"><input type="checkbox" name="is_draft" value="1">'
                    + '<span><i class="ti ti-file-pencil" aria-hidden="true"></i><strong>Criar como rascunho</strong>'
                    + '<small>Só os SuperAdmins do quadro veem o card até ele ser publicado. Liberação, lembretes e SLA começam na publicação.</small></span></label>'
                : '')
            + (isMaintenance ? '<p class="tralla-create-approval-note" data-approval-note>'
                + '<i class="ti ti-info-circle" aria-hidden="true"></i>'
                + '<span>O card será criado <b>bloqueado</b> em Manutenção Pendente e enviado para <b>Manutenção Aprovação</b>, '
                + 'onde o aprovador define a prioridade (P1 a P5) e os prazos de SLA.</span></p>' : '')
            + '</div>'
            + '<div class="tralla-modal-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-tralla-close>Cancelar</button>'
            + '<button type="submit" class="tralla-btn tralla-btn-primary">'
            + '<i class="ti ti-check"></i> Criar card</button>'
            + '</div></form>');

        if (isMaintenance) {
            addCreateMachineRow();
        }
        var createForm = modalRoot.querySelector('#tralla-create-card-form');
        var categorySelect = createForm.querySelector('#tralla-create-category');
        var subcategorySelect = createForm.querySelector('#tralla-create-subcategory');
        if (categorySelect && subcategorySelect) {
            categorySelect.addEventListener('change', function () {
                var choices = callCategories[categorySelect.value] || [];
                subcategorySelect.innerHTML = '<option value="">Selecione uma subcategoria...</option>'
                    + choices.map(function (value) {
                        return '<option value="' + attr(value) + '">' + esc(value) + '</option>';
                    }).join('');
                subcategorySelect.disabled = !choices.length;
            });
        }
        function syncReleaseUi() {
            var typeField = createForm.querySelector('[name="workflow_type"]:checked');
            var call = !!typeField && typeField.value === 'call';
            var releaseSection = createForm.querySelector('[data-call-release-section]');
            var modeField = createForm.querySelector('[name="release_mode"]:checked');
            var now = call && !!releaseSection && !!modeField && modeField.value === 'now';
            var p1Box = createForm.querySelector('[data-p1-confirm]');
            if (p1Box) {
                p1Box.hidden = !now;
                if (!now) {
                    var p1Check = p1Box.querySelector('[name="confirm_p1"]');
                    if (p1Check) { p1Check.checked = false; }
                }
            }
            var note = createForm.querySelector('[data-approval-note]');
            if (note) { note.hidden = now; }
        }
        createForm.querySelectorAll('[name="workflow_type"]').forEach(function (radio) {
            radio.addEventListener('change', function () {
                var call = radio.value === 'call' && radio.checked;
                if (!radio.checked) { return; }
                createForm.querySelector('[data-create-machines-section]').hidden = call;
                createForm.querySelector('[data-create-call-section]').hidden = !call;
                var categorySection = createForm.querySelector('[data-create-category-section]');
                if (categorySection) { categorySection.hidden = !call; }
                var releaseSection = createForm.querySelector('[data-call-release-section]');
                if (releaseSection) { releaseSection.hidden = !call; }
                syncReleaseUi();
            });
        });
        createForm.querySelectorAll('[name="release_mode"]').forEach(function (radio) {
            radio.addEventListener('change', syncReleaseUi);
        });
        var p1CheckField = createForm.querySelector('[name="confirm_p1"]');
        if (p1CheckField) {
            p1CheckField.addEventListener('change', function () {
                var box = p1CheckField.closest('[data-p1-confirm]');
                if (box) { box.classList.toggle('is-confirmed', p1CheckField.checked); box.classList.remove('is-invalid'); }
            });
        }
        syncReleaseUi();
        if (hasEntities) {
            setupEntityCombobox('tralla-create-name', 'tralla-create-name-list');
        }
    }

    async function submitCreateCard(form) {
        var inline = form.hasAttribute('data-inline-card-form');
        var nameEl = form.querySelector('[name="name"]');
        var name = nameEl ? nameEl.value.trim() : '';

        if (!name) {
            toast('Informe o nome do card.', 'error');
            if (nameEl) {
                nameEl.focus();
            }
            return;
        }

        var machines = [];
        var workflowType = form.querySelector('[name="workflow_type"]:checked')
            ? form.querySelector('[name="workflow_type"]:checked').value : 'maintenance';
        var releaseModeField = form.querySelector('[name="release_mode"]:checked');
        var releaseMode = workflowType === 'call' && releaseModeField ? releaseModeField.value : 'later';
        var confirmP1Field = form.querySelector('[name="confirm_p1"]');
        var confirmP1 = !!(confirmP1Field && confirmP1Field.checked);
        var draftField = form.querySelector('[name="is_draft"]');
        var isDraft = !!(draftField && draftField.checked);
        if (!inline && isMaintenance && releaseMode === 'now' && !confirmP1) {
            toast('Para disponibilizar agora, marque a confirmação de que o chamado é P1 (ALTO).', 'error');
            if (confirmP1Field) {
                var p1Box = confirmP1Field.closest('[data-p1-confirm]');
                if (p1Box) { p1Box.classList.add('is-invalid'); }
                confirmP1Field.focus();
            }
            return;
        }
        var descriptionField = form.querySelector('[name="description"]');
        var description = descriptionField ? descriptionField.value.trim() : '';
        var categoryField = form.querySelector('[name="call_category"]');
        var subcategoryField = form.querySelector('[name="call_subcategory"]');
        var callCategory = categoryField && workflowType === 'call' ? categoryField.value : '';
        var callSubcategory = subcategoryField && workflowType === 'call' ? subcategoryField.value : '';
        var validSubcategories = (state.call_categories || {})[callCategory] || [];
        if (!inline && isMaintenance && workflowType === 'call' && !validSubcategories.includes(callSubcategory)) {
            toast('Selecione uma categoria e subcategoria.', 'error');
            if (!callCategory && categoryField) { categoryField.focus(); }
            else if (subcategoryField) { subcategoryField.focus(); }
            return;
        }
        var entityIdField = form.querySelector('[name="entity_id"]');
        var entityId = entityIdField ? entityIdField.value : '';
        if (!inline && isMaintenance && entityId === '') {
            toast('Selecione uma entidade da lista para o nome do card.', 'error');
            nameEl.classList.add('is-entity-invalid');
            nameEl.focus();
            return;
        }
        if (workflowType === 'call' && !description) {
            toast('Descreva a situação do chamado.', 'error');
            descriptionField.focus();
            return;
        }
        var invalidQuantity = false;
        Array.prototype.forEach.call(workflowType === 'call' ? [] : form.querySelectorAll('[data-create-machine]'), function (row) {
            var model = row.querySelector('[data-create-model]');
            var quantityEl = row.querySelector('[data-create-quantity]');
            var modelId = model ? Number(model.value) : 0;
            if (modelId > 0) {
                var quantity = quantityEl ? Number(quantityEl.value) : 1;
                if (!Number.isInteger(quantity) || quantity < 1 || quantity > quantityMax()) {
                    invalidQuantity = true;
                    return;
                }
                var created = { model_id: modelId, quantity: quantity };
                if (quantity === 1 && row.dataset.assetId) {
                    created.asset_itemtype = row.dataset.assetType;
                    created.asset_id = Number(row.dataset.assetId);
                }
                machines.push(created);
            }
        });

        if (invalidQuantity) {
            toast('Informe uma quantidade entre 1 e ' + quantityMax() + '.', 'error');
            return;
        }

        if (!inline && isMaintenance && workflowType !== 'call' && !machines.length) {
            toast('Adicione ao menos uma máquina com modelo selecionado.', 'error');
            return;
        }

        var submit = form.querySelector('button[type="submit"]');
        setBusy(submit, true);

        try {
            var data = await api('card_add', {
                boards_id: state.board.id,
                list_id: Number(form.dataset.listId || 0),
                name: name,
                entity_id: entityId,
                description: description,
                call_category: callCategory,
                call_subcategory: callSubcategory,
                source: 'manual',
                workflow_type: workflowType,
                release_mode: releaseMode,
                confirm_p1: confirmP1 ? 1 : 0,
                is_draft: isDraft ? 1 : 0,
                machines: machines
            });

            if (inline) {
                inlineComposerListId = Number(form.dataset.listId || 0);
                applyState(data);
                toast('Card criado.', 'success');
                focusInlineComposer();
                return;
            }

            var returnTo = pendingReturn;
            pendingReturn = null;
            closeModal();
            applyState(data);
            if (returnTo) {
                // Criado pela lateral: volta ao card em que estava, com a lista na mesma posição.
                toast('Card criado.', 'success');
                navScroll = returnTo.scroll;
                await openCard(returnTo.cardId);
                return;
            }
            toast(isMaintenance
                ? (releaseMode === 'now'
                    ? 'Chamado P1 (Alta) criado e disponível para Pegar.'
                    : 'Card criado bloqueado e enviado para Manutenção Aprovação.')
                : 'Card criado.', 'success');
            await openCard(data.card.id);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(submit, false);
            if (inline) {
                focusInlineComposer();
            }
        }
    }

    /* -------------------------------------------------------------- lists */

    function openListModal(existing) {
        var used = {};
        state.lists.forEach(function (list) {
            if (!existing || Number(list.id) !== Number(existing.id)) {
                if (list.category) {
                    used[list.category] = true;
                }
            }
        });

        var categoryOptions = '';
        Object.keys(labels.categories || {}).forEach(function (value) {
            if (value === '' || !used[value] || (existing && existing.category === value)) {
                categoryOptions += '<option value="' + attr(value) + '"'
                    + (existing && existing.category === value ? ' selected' : '') + '>'
                    + esc(labels.categories[value]) + '</option>';
            }
        });

        var isFlowList = existing && existing.category;
        var categoryField = isMaintenance
            ? '<div class="tralla-field"><label for="tralla-list-category">Categoria do fluxo</label>'
                + (isFlowList
                    ? '<input type="text" value="' + attr(existing.category_label || existing.category) + '" disabled>'
                        + '<input type="hidden" name="category" value="' + attr(existing.category) + '">'
                        + '<small>A categoria de uma lista do fluxo não pode ser alterada.</small>'
                    : '<select id="tralla-list-category" name="category">' + categoryOptions + '</select>'
                        + '<small>Deixe em branco para uma lista normal dentro do quadro de manutenção.</small>')
                + '</div>'
            : '';

        var color = safeColor(existing && existing.color, palette[existing && existing.category] || '#97a0af');

        showModal('<form id="tralla-list-form" class="tralla-form" data-list-id="'
            + (existing ? Number(existing.id) : '') + '" novalidate>'
            + '<div class="tralla-modal-head"><div>'
            + '<h2><i class="ti ti-list"></i> ' + (existing ? 'Editar lista' : 'Nova lista') + '</h2>'
            + '<p>' + esc(state.board.name) + '</p>'
            + '</div>' + modalCloseButton() + '</div>'
            + '<div class="tralla-modal-body">'
            + '<div class="tralla-field"><label for="tralla-list-name">Nome da lista *</label>'
            + '<input id="tralla-list-name" type="text" name="name" maxlength="255" required autofocus value="'
            + attr(existing ? existing.name : '') + '"'
            + (existing && !(state.board && state.board.can_rename_lists) ? ' readonly' : '') + '>'
            + (existing && !(state.board && state.board.can_rename_lists)
                ? '<small>Somente SuperAdmin deste quadro pode alterar o título da lista.</small>' : '')
            + '</div>'
            + categoryField
            + '<div class="tralla-field"><label for="tralla-list-color">Cor</label>'
            + '<input id="tralla-list-color" type="color" name="color" value="' + attr(color) + '"></div>'
            + '</div>'
            + '<div class="tralla-modal-actions">'
            + '<button type="button" class="tralla-btn tralla-btn-ghost" data-tralla-close>Cancelar</button>'
            + '<button type="submit" class="tralla-btn tralla-btn-primary">'
            + '<i class="ti ti-check"></i> ' + (existing ? 'Salvar' : 'Criar lista') + '</button>'
            + '</div></form>');
    }

    async function submitList(form, existing) {
        var nameEl = form.querySelector('[name="name"]');
        var categoryEl = form.querySelector('[name="category"]');
        var colorEl = form.querySelector('[name="color"]');
        var name = nameEl ? nameEl.value.trim() : '';

        if (!name) {
            toast('Informe o nome da lista.', 'error');
            return;
        }

        var payload = {
            name: name,
            color: colorEl ? colorEl.value : '#97a0bf',
            category: categoryEl ? categoryEl.value : ''
        };
        var submit = form.querySelector('button[type="submit"]');
        setBusy(submit, true);

        try {
            var data;
            if (existing) {
                payload.id = existing.id;
                data = await api('list_update', payload);
                toast('Lista atualizada.', 'success');
            } else {
                payload.boards_id = state.board.id;
                data = await api('list_add', payload);
                toast('Lista criada.', 'success');
            }
            closeModal();
            applyState(data);
        } catch (error) {
            toast(error.message, 'error');
            setBusy(submit, false);
        }
    }

    async function deleteList(listId) {
        var list = state.lists.find(function (item) {
            return Number(item.id) === Number(listId);
        });
        if (!list) {
            return;
        }

        var listConfirmed = await confirmDialog({
            title: 'Excluir lista',
            message: 'Excluir a lista "' + list.name + '"? Os cards precisam ter sido movidos antes.',
            icon: 'ti-trash',
            tone: 'danger',
            confirmLabel: 'Excluir lista'
        });
        if (!listConfirmed) {
            return;
        }
        try {
            var data = await api('list_delete', { id: list.id });
            applyState(data);
            toast('Lista excluída.', 'success');
        } catch (error) {
            toast(error.message, 'error');
        }
}


    /* ------------------------------------------------------------ events */

    root.addEventListener('click', function (event) {
        var technicianButton = event.target.closest('[data-technician-dashboard]');
        if (technicianButton) {
            openTechnicianDashboard(technicianButton);
            return;
        }
        var historyButton = event.target.closest('[data-board-history]');
        if (historyButton) {
            event.preventDefault();
            openHistoryModal();
            return;
        }

        var deletedButton = event.target.closest('[data-board-deleted]');
        if (deletedButton) {
            event.preventDefault();
            openDeletedModal();
            return;
        }

        var addList = event.target.closest('[data-add-list], [data-tralla-add-list]');
        if (addList) {
            event.preventDefault();
            openListModal(null);
            return;
        }

        var addCard = event.target.closest('[data-add-card]');
        if (addCard) {
            event.preventDefault();
            if (addCard.disabled) {
                return;
            }
            openCreateCard(Number(addCard.dataset.addCard));
            return;
        }

        var cancelInline = event.target.closest('[data-inline-card-cancel]');
        if (cancelInline) {
            event.preventDefault();
            closeInlineCardComposer();
            return;
        }

        var scopeButton = event.target.closest('[data-done-scope]');
        if (scopeButton) {
            showAllDone = scopeButton.dataset.doneScope === 'all';
            renderBoard();
            return;
        }

        var filterListButton = event.target.closest('[data-list-filter]');
        if (filterListButton) {
            var filterList = (state.lists || []).find(function (item) {
                return Number(item.id) === Number(filterListButton.dataset.listFilter);
            });
            if (filterList) { listFilterDialog(filterList); }
            return;
        }

        var editList = event.target.closest('[data-edit-list]');
        if (editList) {
            event.preventDefault();
            var list = state.lists.find(function (item) {
                return Number(item.id) === Number(editList.dataset.editList);
            });
            if (list) {
                openListModal(list);
            }
            return;
        }

        var deleteListButton = event.target.closest('[data-delete-list]');
        if (deleteListButton) {
            event.preventDefault();
            deleteList(Number(deleteListButton.dataset.deleteList));
            return;
        }

        var takeButton = event.target.closest('[data-card-take]');
        if (takeButton) {
            event.preventDefault();
            event.stopPropagation();
            handleTake(Number(takeButton.dataset.cardTake), takeButton);
            return;
        }

        var assignButton = event.target.closest('[data-card-assign]');
        if (assignButton) {
            event.preventDefault();
            event.stopPropagation();
            handleAssignTechnician(Number(assignButton.dataset.cardAssign), assignButton);
            return;
        }

        var noticeButton = event.target.closest('[data-card-notice]');
        if (noticeButton) {
            event.preventDefault();
            event.stopPropagation();
            toggleWithdrawalNotice(Number(noticeButton.dataset.cardNotice), noticeButton);
            return;
        }

        var updateTakeButton = event.target.closest('[data-update-take]');
        if (updateTakeButton) {
            event.preventDefault();
            event.stopPropagation();
            updateTransition('take', Number(updateTakeButton.dataset.updateTake));
            return;
        }

        if (event.target.closest('.tralla-card-term, .tralla-card-sign')) {
            event.stopPropagation();
            return;
        }
        var cardElement = event.target.closest('.tralla-card');
        if (cardElement) {
            openCard(Number(cardElement.dataset.cardId));
        }
    });

    root.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') {
            return;
        }
        if (event.target.closest('[data-card-take], [data-card-assign], [data-card-notice], [data-update-take], .tralla-card-term, .tralla-card-sign')) {
            return;
        }
        var cardElement = event.target.closest('.tralla-card');
        if (cardElement) {
            event.preventDefault();
            openCard(Number(cardElement.dataset.cardId));
        }
    });

    listsEl.addEventListener('submit', function (event) {
        var form = event.target.closest('[data-inline-card-form]');
        if (!form) {
            return;
        }
        event.preventDefault();
        submitCreateCard(form);
    });

    listsEl.addEventListener('input', function (event) {
        var input = event.target.closest('[data-inline-card-form] textarea[name="name"]');
        if (!input) {
            return;
        }
        syncInlineComposerSubmit(input.closest('[data-inline-card-form]'));
        resizeInlineComposer(input);
    });

    listsEl.addEventListener('keydown', function (event) {
        var form = event.target.closest('[data-inline-card-form]');
        if (!form) {
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            closeInlineCardComposer();
            return;
        }

        if (event.key === 'Enter' && !event.shiftKey) {
            var input = inlineComposerInput(form);
            if (!input || !input.value.trim()) {
                return;
            }
            event.preventDefault();
            form.requestSubmit();
        }
    });

    listsEl.addEventListener('dragstart', function (event) {
        var cardElement = event.target.closest('.tralla-card');
        if (!cardElement || isMaintenance || !can.move_card || moveInFlight || searchQuery !== '') {
            event.preventDefault();
            return;
        }
        dragCardId = Number(cardElement.dataset.cardId);
        dragSource = cardElement;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(dragCardId));
        // Let the browser capture the original card as the cursor image first.
        window.setTimeout(function () {
            if (dragSource === cardElement) {
                cardElement.classList.add('is-dragging');
            }
        }, 0);
    });

    listsEl.addEventListener('dragend', function () {
        dragCardId = null;
        clearDropPreview();
    });

    listsEl.addEventListener('dragover', function (event) {
        var container = dropContainer(event.target);
        if (!container || dragCardId === null) {
            return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        positionDropPreview(container, event.clientY);
    });

    listsEl.addEventListener('dragleave', function (event) {
        var bounds = listsEl.getBoundingClientRect();
        var outside = event.clientX < bounds.left || event.clientX > bounds.right
            || event.clientY < bounds.top || event.clientY > bounds.bottom;
        if (outside && !listsEl.contains(event.relatedTarget)) {
            clearDropPreview(true);
        }
    });

    listsEl.addEventListener('drop', async function (event) {
        var container = dropContainer(event.target);
        if (!container || dragCardId === null) {
            return;
        }
        event.preventDefault();
        positionDropPreview(container, event.clientY);
        var movingId = dragCardId;
        var listId = Number(container.dataset.listId);
        var rank = computeDropRank(container, movingId);
        var card = getCard(movingId);
        var originalListId = card ? Number(card.plugin_tralla_lists_id) : 0;
        var originalRank = card ? Number(card.rank) : 0;
        dragCardId = null;
        clearDropPreview();

        if (!card || !Number.isFinite(rank)) {
            return;
        }

        // Show the resulting board immediately while the server saves the move.
        card.plugin_tralla_lists_id = listId;
        card.rank = rank;
        moveInFlight = true;
        renderBoard();

        try {
            var data = await api('card_move', {
                id: movingId,
                list_id: listId,
                rank: rank
            });
            applyState(data);
        } catch (error) {
            card.plugin_tralla_lists_id = originalListId;
            card.rank = originalRank;
            renderBoard();
            toast(error.message, 'error');
        } finally {
            moveInFlight = false;
        }
    });

    modalRoot.addEventListener('click', function (event) {
        if (event.target.closest('[data-tralla-close]')) {
            closeModal();
            return;
        }

        if (event.target.closest('[data-finalize-requirements]')) {
            event.preventDefault();
            if (activeCard) { showFinalizeRequirements(activeCard); }
            return;
        }

        var openCardButton = event.target.closest('[data-open-card]');
        if (openCardButton) {
            openCard(Number(openCardButton.dataset.openCard));
            return;
        }

        var copyReportButton = event.target.closest('[data-copy-call-report]');
        if (copyReportButton) {
            event.preventDefault();
            copyCallReport(copyReportButton);
            return;
        }

        var navAddCard = event.target.closest('[data-add-card]');
        if (navAddCard) {
            event.preventDefault();
            var navList = modalRoot.querySelector('.tralla-approval-navigation-list');
            pendingReturn = activeCard ? { cardId: Number(activeCard.id), scroll: navList ? navList.scrollTop : 0 } : null;
            openCreateCard(Number(navAddCard.dataset.addCard));
            return;
        }

        var splitCardButton = event.target.closest('[data-open-split-card]');
        if (splitCardButton) {
            openCard(Number(splitCardButton.dataset.openSplitCard), true);
            return;
        }

        var deleteFileButton = event.target.closest('[data-call-file-delete]');
        if (deleteFileButton) {
            event.preventDefault();
            deleteCallFile(Number(deleteFileButton.dataset.callFileDelete));
            return;
        }

        var transitionButton = event.target.closest('[data-update-transition]');
        if (transitionButton) {
            updateTransition(transitionButton.dataset.updateTransition);
            return;
        }
        if (event.target.closest('[data-update-add-create-item]')) {
            var itemList = modalRoot.querySelector('#tralla-update-create-items');
            if (itemList) {
                itemList.insertAdjacentHTML('beforeend', createUpdateItemRow(false));
                itemList.lastElementChild.querySelector('.tralla-update-create-title').focus();
            }
            return;
        }
        var removeCreateItem = event.target.closest('[data-update-remove-create-item]');
        if (removeCreateItem) {
            removeCreateItem.closest('.tralla-update-create-item').remove();
            return;
        }
        var renameItemButton = event.target.closest('[data-update-rename]');
        if (renameItemButton && activeCard) {
            var renameId = Number(renameItemButton.dataset.updateRename);
            var renameItem = (activeCard.update_items || []).find(function (item) { return Number(item.id) === renameId; });
            if (renameItem) {
                promptDialog({ title: 'Renomear item', label: 'Título', value: renameItem.title,
                    icon: 'ti-pencil', required: true, confirmLabel: 'Salvar' }).then(function (title) {
                    if (title !== null) { updateItem('rename', renameId, title); }
                });
            }
            return;
        }
        var deleteItemButton = event.target.closest('[data-update-delete]');
        if (deleteItemButton) {
            var deleteId = Number(deleteItemButton.dataset.updateDelete);
            confirmDialog({ title: 'Excluir item', message: 'Excluir este item da checklist?',
                icon: 'ti-trash', tone: 'danger', confirmLabel: 'Excluir' }).then(function (ok) {
                    if (ok) { updateItem('delete', deleteId); }
                });
            return;
        }

        var saveButton = event.target.closest('[data-save-card]');
        if (saveButton) {
            saveCard(saveButton);
            return;
        }
        var editDescriptionButton = event.target.closest('[data-edit-description]');
        if (editDescriptionButton) {
            modalRoot.querySelector('[data-description-view]').hidden = true;
            modalRoot.querySelector('[data-description-editor]').hidden = false;
            modalRoot.querySelector('#tralla-detail-description').focus();
            return;
        }
        var cancelDescriptionButton = event.target.closest('[data-cancel-description]');
        if (cancelDescriptionButton) {
            modalRoot.querySelector('#tralla-detail-description').value = activeCard.description || '';
            modalRoot.querySelector('[data-description-editor]').hidden = true;
            modalRoot.querySelector('[data-description-view]').hidden = false;
            return;
        }
        var saveDescriptionButton = event.target.closest('[data-save-description]');
        if (saveDescriptionButton) {
            saveDescription(saveDescriptionButton);
            return;
        }
        var backupToggle = event.target.closest('[data-machine-backup]');
        if (backupToggle && activeCard) {
            setBusy(backupToggle, true);
            api('machine_backup', {
                id: activeCard.id, machine_id: backupToggle.getAttribute('data-machine-backup'),
                on: backupToggle.getAttribute('aria-pressed') === 'true' ? 0 : 1
            }).then(function (data) {
                applyState(data);
                return openCard(activeCard.id);
            }).catch(function (error) {
                toast(error.message, 'error');
                setBusy(backupToggle, false);
            });
            return;
        }
        var createAssetPick = event.target.closest('[data-create-asset-pick]');
        if (createAssetPick) {
            var createRow = createAssetPick.closest('[data-create-machine]');
            var createEntityField = createRow ? createRow.closest('form').querySelector('[name="entity_id"]') : null;
            // A entidade raiz tem id 0: só vale como "não escolhida" quando o campo está vazio.
            var createEntityRaw = createEntityField ? String(createEntityField.value).trim() : '';
            var createEntityId = Number(createEntityRaw) || 0;
            if (createEntityRaw === '') {
                toast('Selecione primeiro a entidade (nome do card) para buscar os ativos dela.', 'error');
                return;
            }
            assetPicker(createEntityId).then(function (asset) {
                if (!asset || !createRow) { return; }
                createRow.dataset.assetId = String(asset.id);
                createRow.dataset.assetType = asset.itemtype;
                var chipEl = createRow.querySelector('[data-create-asset-chip]');
                chipEl.textContent = (asset.name || ('#' + asset.id)) + (asset.otherserial ? ' · patr. ' + asset.otherserial : '');
                chipEl.hidden = false;
            });
            return;
        }
        var editAssetPick = event.target.closest('[data-edit-asset-pick]');
        var editAssetClear = event.target.closest('[data-edit-asset-clear]');
        if ((editAssetPick || editAssetClear) && activeCard) {
            var editAssetRow = (editAssetPick || editAssetClear).closest('[data-edit-machine]');
            var editAssetBox = editAssetRow ? editAssetRow.querySelector('[data-edit-asset]') : null;
            if (!editAssetRow || !editAssetBox) { return; }
            if (editAssetClear) {
                editAssetRow.dataset.assetId = '0';
                editAssetRow.dataset.assetType = '';
                editAssetRow.dataset.assetChanged = '1';
                editAssetBox.innerHTML = editAssetHtml(null);
                return;
            }
            assetPicker(Number(activeCard.entities_id) || 0).then(function (asset) {
                if (!asset) { return; }
                editAssetRow.dataset.assetId = String(asset.id);
                editAssetRow.dataset.assetType = asset.itemtype;
                editAssetRow.dataset.assetChanged = '1';
                editAssetBox.innerHTML = editAssetHtml(asset);
            });
            return;
        }
        var assetLink = event.target.closest('[data-asset-link]');
        var assetUnlink = event.target.closest('[data-asset-unlink]');
        if ((assetLink || assetUnlink) && activeCard) {
            var assetMachineId = Number((assetLink || assetUnlink).getAttribute(assetLink ? 'data-asset-link' : 'data-asset-unlink'));
            var assetCardId = activeCard.id;
            (assetUnlink ? Promise.resolve({ itemtype: '', id: 0 }) : assetPicker(Number(activeCard.entities_id) || 0)).then(function (asset) {
                if (!asset) { return null; }
                return api('machine_link_asset', { machine_id: assetMachineId, itemtype: asset.itemtype, items_id: asset.id }).then(function () {
                    toast(asset.id ? 'Ativo vinculado.' : 'Ativo desvinculado.', 'success');
                    return refreshState().then(function () { return openCard(assetCardId); });
                });
            }).catch(function (error) { toast(error.message, 'error'); });
            return;
        }
        var backupStep = event.target.closest('[data-backup-step]');
        if (backupStep && activeCard) {
            var stepName = backupStep.getAttribute('data-backup-step');
            confirmDialog({
                title: stepName === 'done' ? 'Backup restaurado' : 'Backup extraído',
                message: stepName === 'done'
                    ? 'Confirmar que o backup desta máquina foi restaurado? Fica registrado com seu nome e a hora.'
                    : 'Confirmar que o backup desta máquina foi extraído? Fica registrado com seu nome e a hora.',
                confirmLabel: 'Confirmar',
                icon: stepName === 'done' ? 'ti-database-import' : 'ti-database-export'
            }).then(function (ok) {
                if (!ok) { return null; }
                setBusy(backupStep, true);
                return api('machine_backup_step', {
                    id: activeCard.id, machine_id: backupStep.getAttribute('data-machine'), step: stepName
                }).then(function (data) {
                    applyState(data);
                    return openCard(activeCard.id);
                });
            }).catch(function (error) {
                toast(error.message, 'error');
                setBusy(backupStep, false);
            });
            return;
        }
        if (event.target.closest('[data-open-comments]')) {
            openCommentsChat();
            return;
        }
        var editPauseCodesButton = event.target.closest('[data-edit-pause-codes]');
        if (editPauseCodesButton) {
            modalRoot.querySelector('[data-pause-codes-view]').hidden = true;
            modalRoot.querySelector('[data-pause-codes-editor]').hidden = false;
            modalRoot.querySelector('#tralla-pause-crm').focus();
            return;
        }
        var cancelPauseCodesButton = event.target.closest('[data-cancel-pause-codes]');
        if (cancelPauseCodesButton) {
            var savedCodes = activeCard.pause_codes || {};
            modalRoot.querySelector('#tralla-pause-crm').value = savedCodes.crm_code || '';
            modalRoot.querySelector('#tralla-pause-external').value = savedCodes.external_ticket_code || '';
            modalRoot.querySelector('[data-pause-codes-editor]').hidden = true;
            modalRoot.querySelector('[data-pause-codes-view]').hidden = false;
            return;
        }
        var savePauseCodesButton = event.target.closest('[data-save-pause-codes]');
        if (savePauseCodesButton) {
            savePauseCodes(savePauseCodesButton);
            return;
        }
        var summarizeButton = event.target.closest('[data-summarize-call-report]');
        if (summarizeButton) {
            summarizeCallReport(summarizeButton);
            return;
        }
        var saveCallButton = event.target.closest('[data-save-call-report]');
        if (saveCallButton) {
            saveCallReport(saveCallButton);
            return;
        }

        var bulkApplyButton = event.target.closest('[data-bulk-apply]');
        if (bulkApplyButton) {
            applyBulkMachines(bulkApplyButton);
            return;
        }

        var actionButton = event.target.closest('[data-card-action]');
        if (actionButton) {
            handleCardAction(actionButton.dataset.cardAction, actionButton);
            return;
        }

        var addEditMachineButton = event.target.closest('[data-add-edit-machine]');
        if (addEditMachineButton) {
            var editMachines = modalRoot.querySelector('#tralla-edit-machines');
            if (editMachines) {
                var emptyEdit = editMachines.querySelector('.tralla-empty-mini');
                if (emptyEdit) {
                    emptyEdit.remove();
                }
                editMachines.insertAdjacentHTML('beforeend', editNewMachineRow());
            }
            return;
        }

        var removeEditMachineButton = event.target.closest('[data-remove-edit-machine]');
        if (removeEditMachineButton) {
            var editMachineRowEl = removeEditMachineButton.closest('[data-edit-machine]');
            if (editMachineRowEl) {
                editMachineRowEl.remove();
            }
            return;
        }

        var removeEditNewButton = event.target.closest('[data-remove-edit-new]');
        if (removeEditNewButton) {
            var editNewMachineEl = removeEditNewButton.closest('[data-edit-new-machine]');
            if (editNewMachineEl) {
                editNewMachineEl.remove();
            }
            return;
        }

        var restoreButton = event.target.closest('[data-restore-card]');
        if (restoreButton) {
            restoreDeletedCard(Number(restoreButton.dataset.restoreCard), restoreButton);
            return;
        }

        var historyPageButton = event.target.closest('[data-history-page]');
        if (historyPageButton) {
            var pageValue = historyPageButton.dataset.historyPage;
            var targetPage;
            if (pageValue === 'prev') {
                targetPage = Math.max(1, historyPage - 1);
            } else if (pageValue === 'next') {
                targetPage = Math.min(historyPages, historyPage + 1);
            } else {
                targetPage = Number(pageValue);
            }
            if (!targetPage || targetPage < 1 || targetPage > historyPages || targetPage === historyPage) {
                return;
            }
            historyPage = targetPage;
            openHistoryModal();
            return;
        }

        if (event.target.closest('[data-history-clear]')) {
            historyFilters = {
                card_id: '', date_from: '', date_to: '', users_id: '', machine_query: '', model_id: '', history_action: ''
            };
            historyPage = 1;
            openHistoryModal();
            return;
        }

        if (event.target.closest('[data-add-create-machine]')) {
            addCreateMachineRow();
            return;
        }

        var removeRowButton = event.target.closest('[data-remove-create-machine]');
        if (removeRowButton) {
            var row = removeRowButton.closest('[data-create-machine]');
            if (row && row.parentElement) {
                row.remove();
            }
        }
    });

    modalRoot.addEventListener('submit', function (event) {
        var form = event.target;

        if (form.id === 'tralla-call-file-form' || form.classList.contains('tralla-update-file-form')) {
            event.preventDefault();
            uploadCallFiles(form);
            return;
        }

        if (form.id === 'tralla-create-update-form') {
            event.preventDefault();
            submitCreateUpdate(form);
            return;
        }

        if (form.id === 'tralla-update-add-item') {
            event.preventDefault();
            var title = form.querySelector('[name="title"]').value.trim();
            if (title) { updateItem('add', 0, title); }
            return;
        }

        if (form.id === 'tralla-split-form') {
            event.preventDefault();
            submitSplitCard(form);
            return;
        }

        if (form.id === 'tralla-edit-form') {
            event.preventDefault();
            submitEditRequest(form);
            return;
        }

        if (form.id === 'tralla-create-card-form') {
            event.preventDefault();
            submitCreateCard(form);
            return;
        }

        if (form.id === 'tralla-list-form') {
            event.preventDefault();
            var existing = form.dataset.listId
                ? state.lists.find(function (list) {
                    return Number(list.id) === Number(form.dataset.listId);
                })
                : null;
            submitList(form, existing);
            return;
        }

        if (form.id === 'tralla-history-form') {
            event.preventDefault();
            var cardInput = form.querySelector('[name="card_id"]');
            var dateFromInput = form.querySelector('[name="date_from"]');
            var dateToInput = form.querySelector('[name="date_to"]');
            historyFilters = {
                card_id: cardInput ? cardInput.value.trim() : '',
                date_from: dateFromInput ? dateFromInput.value : '',
                date_to: dateToInput ? dateToInput.value : '',
                users_id: form.querySelector('[name="users_id"]').value,
                machine_query: form.querySelector('[name="machine_query"]').value.trim(),
                model_id: form.querySelector('[name="model_id"]').value,
                history_action: form.querySelector('[name="history_action"]').value
            };
            historyPage = 1;
            openHistoryModal();
        }
    });

    modalRoot.addEventListener('input', function (event) {
        if (event.target.matches('[data-update-text]')) {
            queueUpdateText(event.target);
            return;
        }
        var createRow = event.target.closest('[data-create-machine]');
        if (createRow) {
            updateCreateMachineSummary(createRow);
        }

        var field = event.target.closest('[data-machine-field]');
        if (!field) {
            return;
        }
        if (field.dataset.machineField === 'report'
            || field.dataset.machineField === 'label'
            || field.dataset.machineField === 'serial') {
            var machine = field.closest('[data-machine-id]');
            if (machine) {
                scheduleMachineSave(machine);
            }
        }
    });

    modalRoot.addEventListener('change', async function (event) {
        if (event.target.matches('[data-update-create-files]')) {
            var fileInput = event.target;
            var selected = Array.prototype.slice.call(fileInput.files || []);
            var countLabel = fileInput.closest('.tralla-update-create-item')
                .querySelector('.tralla-update-create-file-count');
            if (selected.length > 10 || selected.some(function (file) {
                return file.size < 1 || file.size > 104857600;
            })) {
                fileInput.value = '';
                countLabel.textContent = 'Nenhum arquivo selecionado';
                toast('Selecione até 10 arquivos por item, com até 100 MB cada.', 'error');
                return;
            }
            countLabel.textContent = selected.length
                ? selected.length + (selected.length === 1 ? ' arquivo selecionado: ' : ' arquivos selecionados: ')
                    + selected.map(function (file) { return file.name; }).join(', ')
                : 'Nenhum arquivo selecionado';
            return;
        }
        if (event.target.matches('#tralla-create-update-form [name="mode"]')) {
            var createUpdateForm = event.target.closest('form');
            var checklistMode = event.target.value === 'checklist';
            createUpdateForm.querySelector('[data-update-description]').hidden = checklistMode;
            createUpdateForm.querySelector('[data-update-checklist]').hidden = !checklistMode;
            return;
        }
        if (event.target.matches('[data-update-toggle]')) {
            updateItem('toggle', Number(event.target.dataset.updateToggle));
            return;
        }
        if (event.target.matches('[data-select-all-machines]')) {
            var checked = event.target.checked;
            Array.prototype.forEach.call(modalRoot.querySelectorAll('[data-select-machine]'), function (checkbox) {
                checkbox.checked = checked;
            });
            updateBulkSelection();
            return;
        }
        if (event.target.matches('[data-select-machine]')) {
            updateBulkSelection();
            return;
        }
        if (event.target.matches('[data-bulk-use]')) {
            var bulkInput = modalRoot.querySelector('[data-bulk-value="' + event.target.dataset.bulkUse + '"]');
            if (bulkInput) {
                bulkInput.disabled = !event.target.checked;
                if (event.target.checked) {
                    bulkInput.focus();
                }
            }
            return;
        }

        var createRow = event.target.closest('[data-create-machine]');
        if (createRow) {
            updateCreateMachineSummary(createRow);
        }

        var field = event.target.closest('[data-machine-field]');
        if (field) {
            var name = field.dataset.machineField;
            if (name === 'status' || name === 'technical_rating' || field.type === 'checkbox') {
                var machine = field.closest('[data-machine-id]');
                if (machine) {
                    saveMachine(machine);
                }
            }
            return;
        }

        var modelSelect = event.target.closest('[data-create-model]');
        if (modelSelect && modelSelect.value === '__new') {
            var modelName = await promptDialog({
                title: 'Novo modelo de máquina',
                message: 'Cadastre um modelo para usar nas máquinas deste card.',
                label: 'Nome do modelo',
                placeholder: 'Ex.: Notebook Dell Latitude',
                icon: 'ti-device-desktop',
                required: true,
                requiredMessage: 'Informe o nome do modelo.',
                confirmLabel: 'Cadastrar modelo'
            });
            if (modelName === null) {
                modelSelect.value = '';
                return;
            }
            try {
                var model = await createModel(modelName);
                Array.prototype.forEach.call(modalRoot.querySelectorAll('[data-create-model]'), function (select) {
                    var option = document.createElement('option');
                    option.value = String(model.id);
                    option.textContent = model.name;
                    select.appendChild(option);
                });
                modelSelect.value = String(model.id);
                if (createRow) {
                    updateCreateMachineSummary(createRow);
                }
            } catch (error) {
                toast(error.message, 'error');
                modelSelect.value = '';
                if (createRow) {
                    updateCreateMachineSummary(createRow);
                }
            }
        }

        var editModelSelect = event.target.closest('[data-edit-new-model]');
        if (editModelSelect && editModelSelect.value === '__new') {
            var editModelName = await promptDialog({
                title: 'Novo modelo de máquina',
                message: 'Cadastre um modelo para usar nas máquinas deste card.',
                label: 'Nome do modelo',
                placeholder: 'Ex.: Notebook Dell Latitude',
                icon: 'ti-device-desktop',
                required: true,
                requiredMessage: 'Informe o nome do modelo.',
                confirmLabel: 'Cadastrar modelo'
            });
            if (editModelName === null) {
                editModelSelect.value = '';
                return;
            }
            try {
                var editModel = await createModel(editModelName);
                Array.prototype.forEach.call(modalRoot.querySelectorAll('[data-edit-new-model]'), function (select) {
                    var option = document.createElement('option');
                    option.value = String(editModel.id);
                    option.textContent = editModel.name;
                    select.appendChild(option);
                });
                editModelSelect.value = String(editModel.id);
            } catch (error) {
                toast(error.message, 'error');
                editModelSelect.value = '';
            }
        }
    });

    modalRoot.addEventListener('focusout', function (event) {
        var field = event.target.closest('[data-machine-field]');
        if (!field) {
            return;
        }
        var name = field.dataset.machineField;
        if (name === 'report' || name === 'label' || name === 'serial') {
            var machine = field.closest('[data-machine-id]');
            if (machine) {
                flushMachineSave(machine);
            }
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && modalRoot && modalRoot.innerHTML) {
            closeModal();
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) {
            schedulePoll(600);
        }
    });

    bindSearch();
    schedulePoll(pollInterval);
    window.setInterval(updateSlaClocks, 1000);
    renderBoard();

    // Link direto para um card (ex.: aberto pelo WhatsApp): kanban.php?boards_id=X&card=Y
    var linkedCardId = Number(new URLSearchParams(window.location.search).get('card') || 0);
    if (linkedCardId > 0) {
        openCard(linkedCardId).then(function (opened) {
            if (!document.body.classList.contains('tralla-embed') || window.parent === window) { return; }
            // Sem o card não há o que mostrar: avisa quem embutiu, com tempo de ler o erro.
            window.setTimeout(function () {
                window.parent.postMessage({ trallaEmbed: opened === false ? 'closed' : 'opened' }, window.location.origin);
            }, opened === false ? 3000 : 0);
        });
    }
})();

