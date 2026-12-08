/* Admin CRM: bookings & requests list + detail drawer.
 * Loaded before dashboard.js. Exposes loadRequests() and clearRequestDetail() which the
 * rest of the dashboard (section switching, live polling, payments) calls.
 * Data: GET /admin/api/bookings (server-side filter/sort/paging), GET/PATCH /admin/api/requests/<id>.
 */
(function () {
    'use strict';

    const STATUS_LABELS = {
        draft: 'Draft', survey_needed: 'Survey needed', pending: 'Pending',
        in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled'
    };
    const TYPE_LABELS = { service: 'Booking', job: 'Job application', general: 'Enquiry' };
    const METHOD_LABELS = {
        in_person: 'Cash / on the day', bank_transfer: 'Bank transfer', stripe: 'Card online', other: 'Other'
    };
    const EMPTY_TEXT = {
        needs_action: 'Nothing needs action. New bookings, survey requests and enquiries will appear here.',
        today: 'No jobs scheduled for today.',
        upcoming: 'No upcoming jobs.',
        unpaid: 'Nothing left to collect.',
        all: 'No bookings or requests yet.',
        drafts: 'No drafts. Unfinished online checkouts are moved here after 10 minutes.'
    };
    const STORE_KEY = 'admin.bookings.v1';

    const state = Object.assign({
        view: 'needs_action', page: 1, per_page: 25, sort: '', dir: '',
        q: '', type: '', status: '', payment: '', date_from: '', date_to: ''
    }, readStore());
    let rows = [];
    let lastPayload = null;
    let loadSeq = 0;
    const selected = new Set();
    let openId = null;
    let openDetail = null;

    // ── helpers ───────────────────────────────────────────────────────────
    function readStore() {
        try {
            const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '{}');
            const keep = {};
            ['view', 'per_page', 'sort', 'dir', 'type', 'status', 'payment', 'q', 'date_from', 'date_to'].forEach(k => {
                if (saved[k] !== undefined) keep[k] = saved[k];
            });
            return keep;
        } catch (e) { return {}; }
    }
    function writeStore() {
        try { sessionStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
    }
    function esc(value) {
        if (value === null || value === undefined) return '';
        return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    }
    const $ = id => document.getElementById(id);
    const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
    function fmtMoney(value) {
        const n = Number(value);
        return value === null || value === undefined || value === '' || !Number.isFinite(n) ? '' : money.format(n);
    }
    function parseDay(iso) {
        if (!iso) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    }
    function todayStart() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function dayDiff(iso) {
        const d = parseDay(iso);
        return d ? Math.round((d - todayStart()) / 86400000) : null;
    }
    function fmtDay(iso, withYear) {
        const d = parseDay(iso);
        if (!d) return '';
        const opts = { weekday: 'short', day: 'numeric', month: 'short' };
        if (withYear || d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
        return d.toLocaleDateString('en-GB', opts);
    }
    function relDay(iso) {
        const diff = dayDiff(iso);
        if (diff === null) return '';
        if (diff === 0) return 'Today';
        if (diff === 1) return 'Tomorrow';
        if (diff === -1) return 'Yesterday';
        if (diff > 1 && diff < 7) return `In ${diff} days`;
        return '';
    }
    function fmtDateTime(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    function fmtReceived(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        const mins = Math.round((Date.now() - d.getTime()) / 60000);
        if (mins >= 0 && mins < 60) return mins <= 1 ? 'Just now' : `${mins} min ago`;
        if (mins >= 60 && mins < 24 * 60 && d.getDate() === new Date().getDate()) return `Today ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
    }
    function postcodeOf(address) {
        const m = /([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\s*$/i.exec(String(address || '').trim());
        return m ? m[1].toUpperCase() : '';
    }
    function toast(message, type, duration) {
        if (typeof window.showToast === 'function') window.showToast(esc(message), type || 'info', duration || 2800);
    }
    async function api(url, options) {
        const res = await fetch(url, Object.assign({ credentials: 'same-origin' }, options || {}));
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (res.status === 401) {
            window.location.href = '/admin';
            throw new Error('Your session has expired. Please log in again.');
        }
        if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status}).`);
        return data;
    }
    function patchRequest(id, body) {
        return api(`/admin/api/requests/${id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
    }
    function statusBadge(status) {
        const s = (status || 'pending').toLowerCase();
        return `<span class="bk-badge bk-badge--${esc(s)}">${esc(STATUS_LABELS[s] || s)}</span>`;
    }
    function kindLabel(row) {
        if (row.is_lead) return 'Contract lead';
        if (row.request_type === 'service') return row.is_contract ? `Contract${row.contract_frequency_label ? ' · ' + row.contract_frequency_label : ''}` : 'One-off booking';
        return TYPE_LABELS[row.request_type] || row.request_type || '';
    }
    function isPricedService(row) {
        return row.request_type === 'service' && Number(row.amount_due) > 0;
    }
    function notifyMessage(detail, verb) {
        if (detail.quote_ready_notification) {
            return detail.quote_ready_notification.user_sent ? ['Quote saved and emailed to the customer.', 'success']
                : ['Quote saved, but the email to the customer could not be sent.', 'error'];
        }
        const n = detail.status_notification;
        if (detail.status_changed && n) {
            if (n.skipped) return [`${verb} No email sent.`, 'success'];
            if (n.user_sent) return [`${verb} Customer emailed.`, 'success'];
            if (!detail.email) return [`${verb} (no customer email on file).`, 'success'];
            return [`${verb} The customer email could not be sent — check Email settings.`, 'error'];
        }
        return [verb, 'success'];
    }

    // ── list ──────────────────────────────────────────────────────────────
    function queryString(extra) {
        const p = new URLSearchParams();
        p.set('view', state.view);
        p.set('page', state.page);
        p.set('per_page', state.per_page);
        ['sort', 'dir', 'q', 'type', 'status', 'payment', 'date_from', 'date_to'].forEach(k => { if (state[k]) p.set(k, state[k]); });
        Object.entries(extra || {}).forEach(([k, v]) => p.set(k, v));
        return p.toString();
    }

    async function loadRequests(showToastOnSuccess) {
        if (!$('requests-table-body')) return;
        const seq = ++loadSeq;
        const wrap = $('request-board');
        if (wrap) wrap.classList.add('is-loading');
        try {
            const data = await api(`/admin/api/bookings?${queryString()}`);
            if (seq !== loadSeq) return; // a newer load superseded this one
            lastPayload = data;
            rows = data.rows || [];
            state.page = data.page;
            state.sort = data.sort;
            state.dir = data.dir;
            writeStore();
            render(data);
            if (showToastOnSuccess === true) toast('List refreshed.', 'success', 1800);
        } catch (error) {
            console.error(error);
            toast(error.message || 'Could not load bookings.', 'error');
        } finally {
            if (wrap && seq === loadSeq) wrap.classList.remove('is-loading');
        }
    }

    function render(data) {
        const counts = (data.counts && data.counts.views) || {};
        document.querySelectorAll('#bk-views [data-count]').forEach(el => {
            const n = counts[el.dataset.count];
            el.textContent = n === undefined ? '–' : n;
            el.classList.toggle('is-zero', !n);
        });
        document.querySelectorAll('#bk-views .bk-view').forEach(btn => {
            const active = btn.dataset.view === data.view;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        const sub = $('bk-header-sub');
        if (sub && data.counts) {
            const v = data.counts.views || {};
            const parts = [];
            parts.push(`${v.needs_action || 0} need${v.needs_action === 1 ? 's' : ''} action`);
            parts.push(`${v.today || 0} job${v.today === 1 ? '' : 's'} today`);
            if (data.counts.created_today) parts.push(`${data.counts.created_today} received today`);
            sub.textContent = parts.join(' · ');
        }
        document.querySelectorAll('#bk-table .bk-sort').forEach(btn => {
            const on = btn.dataset.sort === data.sort;
            btn.classList.toggle('is-sorted', on);
            btn.dataset.dir = on ? data.dir : '';
            btn.closest('th').setAttribute('aria-sort', on ? (data.dir === 'asc' ? 'ascending' : 'descending') : 'none');
        });

        const body = $('requests-table-body');
        const grouped = data.sort === 'service_date' && (data.view === 'today' || data.view === 'upcoming');
        let html = '';
        let lastDay = null;
        rows.forEach(row => {
            if (grouped) {
                const day = row.service_date || '';
                if (day !== lastDay) {
                    lastDay = day;
                    const sameDay = rows.filter(r => (r.service_date || '') === day);
                    const dayTotal = sameDay.reduce((sum, r) => sum + (Number(r.amount_due) || 0), 0);
                    const rel = relDay(day);
                    html += `<tr class="bk-day"><td colspan="8"><strong>${esc(day ? fmtDay(day, true) : 'No date')}</strong>${rel ? ` <span class="bk-day__rel">${esc(rel)}</span>` : ''}<span class="bk-day__meta">${sameDay.length} job${sameDay.length === 1 ? '' : 's'}${dayTotal ? ' · ' + esc(fmtMoney(dayTotal)) : ''}</span></td></tr>`;
                }
            }
            html += rowHtml(row);
        });
        body.innerHTML = html;
        const empty = $('requests-empty');
        const filtered = state.q || state.type || state.status || state.payment || state.date_from || state.date_to;
        empty.hidden = rows.length > 0;
        empty.innerHTML = rows.length ? '' : (filtered
            ? `No results match these filters. <button type="button" class="btn btn-sm" data-action="clear-filters">Clear filters</button>`
            : esc(EMPTY_TEXT[data.view] || EMPTY_TEXT.all));
        $('bk-table').classList.toggle('is-empty', rows.length === 0);

        const from = data.total ? (data.page - 1) * data.per_page + 1 : 0;
        const to = Math.min(data.total, data.page * data.per_page);
        $('requests-count-label').textContent = data.total ? `${from}–${to} of ${data.total}` : '0 results';
        $('bk-amount-sum').textContent = data.amount_total ? `Total value ${fmtMoney(data.amount_total)}` : '';
        $('bk-page-label').textContent = `Page ${data.page} of ${data.pages}`;
        $('bk-prev').disabled = data.page <= 1;
        $('bk-next').disabled = data.page >= data.pages;
        $('bk-pager').hidden = data.total <= 0;
        $('bk-per-page').value = String(data.per_page);
        syncSelection();
        if (openId) markOpenRow(openId);
    }

    function rowHtml(row) {
        const status = (row.status || 'pending').toLowerCase();
        const isService = row.request_type === 'service';
        // Service date cell
        let dateCell = '<span class="bk-muted">—</span>';
        if (row.service_date) {
            const diff = dayDiff(row.service_date);
            const rel = relDay(row.service_date);
            const overdue = diff !== null && diff < 0 && status === 'in_progress' && !row.is_contract;
            dateCell = `<div class="bk-date${diff === 0 ? ' is-today' : ''}${overdue ? ' is-overdue' : ''}">${esc(fmtDay(row.service_date))}</div>`
                + `<div class="bk-sub">${esc(row.service_time || 'Time flexible')}${rel ? ' · ' + esc(rel) : ''}${overdue ? ' · Not marked done' : ''}</div>`;
        } else if (isService) {
            dateCell = '<span class="bk-muted">No date given</span>';
        }
        const pc = postcodeOf(row.address);
        const customer = `<div class="bk-name">${esc(row.name || '—')}${row.has_notes ? ' <span class="bk-dot" title="Has internal notes"></span>' : ''}</div>`
            + `<div class="bk-sub">${esc(pc || row.phone || row.email || '')}</div>`;
        const serviceText = row.service_name || row.job_position || row.subject || '—';
        const service = `<div class="bk-service" title="${esc(serviceText)}">${esc(serviceText)}</div><div class="bk-sub">${esc(kindLabel(row))}</div>`;
        // Amount with the payment state underneath (one column keeps the table readable on laptops)
        let amount = '<span class="bk-muted">—</span>';
        if (isService) {
            if (isPricedService(row)) {
                let pay;
                if (row.is_paid) pay = `<span class="bk-pay bk-pay--paid" title="${esc(METHOD_LABELS[row.payment_method] || '')}">Paid</span>`;
                else if (row.payment_method === 'stripe') pay = '<span class="bk-pay bk-pay--wait" title="Online card payment not completed">Card pending</span>';
                else pay = `<span class="bk-pay bk-pay--due" title="${esc(METHOD_LABELS[row.payment_method] || '')}">Unpaid</span>`;
                amount = `<div class="bk-money">${esc(fmtMoney(row.amount_due))}</div><div class="bk-sub">${pay}</div>`;
            } else {
                amount = '<span class="bk-quote">Quote needed</span>';
            }
        }
        // One primary next step per row
        let quick = '';
        if (status === 'survey_needed' && isService) quick = `<button type="button" class="bk-quick" data-quick="quote" data-id="${row.id}">Add quote</button>`;
        else if (status === 'pending' && isService) quick = `<button type="button" class="bk-quick" data-quick="in_progress" data-id="${row.id}">Confirm</button>`;
        else if (status === 'in_progress' && isService && !row.is_contract) quick = `<button type="button" class="bk-quick" data-quick="completed" data-id="${row.id}">Complete</button>`;
        else if (isPricedService(row) && !row.is_paid && row.payment_method !== 'stripe' && status !== 'cancelled' && status !== 'draft') quick = `<button type="button" class="bk-quick" data-quick="paid" data-id="${row.id}">Mark paid</button>`;
        else if (!isService && (status === 'pending')) quick = `<button type="button" class="bk-quick" data-quick="open" data-id="${row.id}">Open</button>`;

        return `<tr data-request-id="${row.id}" data-status="${esc(status)}" tabindex="0" class="bk-row bk-row--${esc(status)}">
            <td class="bk-col-check"><input type="checkbox" class="bulk-select-cb" data-request-id="${row.id}" aria-label="Select ${esc(row.name || 'row')}"${selected.has(row.id) ? ' checked' : ''}></td>
            <td class="bk-col-date">${dateCell}</td>
            <td class="bk-col-customer">${customer}</td>
            <td class="bk-col-service">${service}</td>
            <td class="bk-col-status">${statusBadge(status)}</td>
            <td class="bk-col-amount">${amount}</td>
            <td class="bk-col-received"><span title="${esc(fmtDateTime(row.created_at))}">${esc(fmtReceived(row.created_at))}</span></td>
            <td class="bk-col-actions">${quick}</td>
        </tr>`;
    }

    function markOpenRow(id) {
        document.querySelectorAll('#requests-table-body tr.is-open').forEach(tr => tr.classList.remove('is-open'));
        const tr = document.querySelector(`#requests-table-body tr[data-request-id="${id}"]`);
        if (tr) tr.classList.add('is-open');
    }

    function syncSelection() {
        const n = selected.size;
        $('bk-bulk').hidden = n === 0;
        $('bk-bulk-count').textContent = `${n} selected`;
        const boxes = Array.from(document.querySelectorAll('#requests-table-body .bulk-select-cb'));
        const all = $('bk-select-all');
        all.checked = boxes.length > 0 && boxes.every(b => b.checked);
        all.indeterminate = !all.checked && boxes.some(b => b.checked);
    }

    function setFilter(key, value, opts) {
        state[key] = value;
        state.page = 1;
        if (!opts || !opts.keepSelection) selected.clear();
        writeStore();
        loadRequests();
    }

    function clearFilters() {
        Object.assign(state, { q: '', type: '', status: '', payment: '', date_from: '', date_to: '', page: 1 });
        ['bk-search', 'bk-date-from', 'bk-date-to'].forEach(id => { $(id).value = ''; });
        ['bk-type', 'bk-status', 'bk-payment'].forEach(id => { $(id).value = ''; });
        selected.clear();
        writeStore();
        loadRequests();
    }

    async function quickAction(kind, id) {
        const row = rows.find(r => r.id === id) || {};
        if (kind === 'open' || kind === 'quote') {
            await openRequest(id);
            if (kind === 'quote') { const q = $('bk-d-quote'); if (q) q.focus(); }
            return;
        }
        try {
            if (kind === 'paid') {
                await patchRequest(id, { is_paid: true });
                toast(`${row.name || 'Booking'} marked as paid.`, 'success');
            } else {
                const detail = await patchRequest(id, { status: kind });
                const [msg, type] = notifyMessage(detail, `${row.name || 'Booking'}: ${STATUS_LABELS[kind]}.`);
                toast(msg, type, 3200);
            }
        } catch (error) {
            toast(error.message, 'error');
        }
        await loadRequests();
        if (openId === id) openRequest(id, { keepScroll: true });
    }

    async function runBulk(action) {
        if (action === 'clear') { selected.clear(); document.querySelectorAll('#requests-table-body .bulk-select-cb').forEach(b => { b.checked = false; }); syncSelection(); return; }
        const ids = Array.from(selected);
        if (!ids.length) return;
        const notify = $('bk-bulk-notify').checked;
        const byId = new Map(rows.map(r => [r.id, r]));
        let eligible = ids;
        if (action === 'paid') eligible = ids.filter(id => { const r = byId.get(id); return !r || (isPricedService(r) && !r.is_paid); });
        const skipped = ids.length - eligible.length;
        if (!eligible.length) { toast('None of the selected rows can be marked paid (no price, already paid or not a booking).', 'info', 3600); return; }
        const label = action === 'paid' ? 'mark as paid' : `set to ${STATUS_LABELS[action]}`;
        if (typeof confirmDialog === 'function') {
            const ok = await confirmDialog({
                title: `Update ${eligible.length} row${eligible.length === 1 ? '' : 's'}?`,
                message: `This will ${esc(label)} ${eligible.length} selected row${eligible.length === 1 ? '' : 's'}.` + (action !== 'paid' && notify ? ' Each customer is emailed about the change.' : '') + (skipped ? ` ${skipped} selected row${skipped === 1 ? ' is' : 's are'} skipped.` : ''),
                confirmText: 'Update'
            });
            if (!ok) return;
        }
        let done = 0; let failed = 0;
        for (const id of eligible) {
            try {
                await patchRequest(id, action === 'paid' ? { is_paid: true } : { status: action, notify });
                done++;
            } catch (e) { failed++; }
        }
        selected.clear();
        toast(`${done} updated${failed ? `, ${failed} failed` : ''}${skipped ? `, ${skipped} skipped` : ''}.`, failed ? 'error' : 'success', 3200);
        loadRequests();
    }

    function exportCsv() {
        const qs = queryString();
        window.location.href = `/admin/api/bookings/export.csv?${qs}`;
    }

    // ── drawer ────────────────────────────────────────────────────────────
    async function openRequest(id, opts) {
        if (!id) return;
        const drawer = $('request-detail-modal');
        const body = $('bk-d-body');
        const scroll = body ? body.scrollTop : 0;
        try {
            const detail = await api(`/admin/api/requests/${id}`);
            renderDrawer(detail);
            if (!drawer.classList.contains('open')) {
                drawer.classList.add('open');
                drawer.setAttribute('aria-hidden', 'false');
                document.body.classList.add('bk-drawer-open');
            }
            body.scrollTop = opts && opts.keepScroll ? scroll : 0;
            markOpenRow(id);
            if (!opts || !opts.keepScroll) {
                const closeBtn = drawer.querySelector('.bk-drawer__head [data-drawer-close]');
                if (closeBtn) closeBtn.focus({ preventScroll: true });
            }
        } catch (error) {
            console.error(error);
            toast(error.message || 'Could not open this request.', 'error');
        }
    }

    function closeDrawer() {
        const drawer = $('request-detail-modal');
        if (!drawer) return;
        drawer.classList.remove('open');
        drawer.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('bk-drawer-open');
        const lastId = openId;
        openId = null;
        openDetail = null;
        document.querySelectorAll('#requests-table-body tr.is-open').forEach(tr => tr.classList.remove('is-open'));
        const tr = lastId && document.querySelector(`#requests-table-body tr[data-request-id="${lastId}"]`);
        if (tr) tr.focus({ preventScroll: true });
    }

    function stepDrawer(delta) {
        if (!openId) return;
        const idx = rows.findIndex(r => r.id === openId);
        const next = rows[idx + delta];
        if (next) openRequest(next.id);
    }

    function section(title, inner, extraClass) {
        return `<section class="bk-sec${extraClass ? ' ' + extraClass : ''}"><h3 class="bk-sec__title">${title}</h3>${inner}</section>`;
    }
    function field(label, value, extra) {
        return `<div class="bk-field${extra ? ' ' + extra : ''}"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
    }

    function orderHtml(d) {
        const flow = d.service_flow || {};
        const sr = d.service_request || {};
        const selections = Array.isArray(flow.selections) ? flow.selections : [];
        const lines = selections.length ? selections.map(s => ({
            name: s.service_name || 'Service', detail: s.option_label || '', price: s.price, survey: s.is_survey_request
        })) : (sr.items || []).map(i => ({ name: 'Service', detail: i.option_label || '', price: i.price }));
        if (!lines.length) return '';
        const totals = flow.totals || {};
        let html = '<table class="bk-order"><tbody>';
        lines.forEach(l => {
            html += `<tr><td><div class="bk-order__name">${esc(l.name)}</div><div class="bk-order__detail">${esc(l.detail)}</div></td>`
                + `<td class="bk-num">${l.survey ? '<span class="bk-quote">Survey</span>' : esc(fmtMoney(l.price) || '—')}</td></tr>`;
        });
        html += '</tbody><tfoot>';
        const travel = d.travel || {};
        const travelFee = Number(travel.travel_fee != null ? travel.travel_fee : totals.travel_fee) || 0;
        if (lines.length > 1 && totals.amount != null) html += `<tr><td>Services subtotal</td><td class="bk-num">${esc(fmtMoney(totals.amount))}</td></tr>`;
        if (travelFee > 0) html += `<tr><td>Travel &amp; area fee</td><td class="bk-num">${esc(fmtMoney(travelFee))}</td></tr>`;
        if (Number(totals.prebook_discount_amount) > 0) html += `<tr><td>Pre-book discount (${esc(totals.prebook_discount_percent)}%)</td><td class="bk-num">−${esc(fmtMoney(totals.prebook_discount_amount))}</td></tr>`;
        const stored = d.amount_due;
        if (stored != null && Number(stored) > 0) {
            const expected = totals.payable_total != null ? Number(totals.payable_total) : (totals.total_with_travel != null ? Number(totals.total_with_travel) : null);
            const adjusted = expected !== null && Math.abs(expected - Number(stored)) >= 0.01;
            html += `<tr class="bk-order__total"><td>Total${adjusted ? ' <span class="bk-sub">(set by admin; booked at ' + esc(fmtMoney(expected)) + ')</span>' : ''}</td><td class="bk-num">${esc(fmtMoney(stored))}</td></tr>`;
        } else {
            html += `<tr class="bk-order__total"><td>Total</td><td class="bk-num"><span class="bk-quote">Quote needed</span></td></tr>`;
        }
        html += '</tfoot></table>';
        return html;
    }

    function actionsHtml(d) {
        const s = (d.status || 'pending').toLowerCase();
        const isService = d.request_type === 'service';
        const priced = isService && Number(d.amount_due) > 0;
        const btn = (status, label, cls) => `<button type="button" class="btn btn-sm ${cls || ''}" data-set-status="${status}">${label}</button>`;
        let html = '<div class="bk-actions__row">';
        if (s === 'survey_needed' && isService) {
            html += `<form class="bk-quoteform" id="bk-d-quoteform"><label for="bk-d-quote">Quote after survey</label>
                <span class="bk-money-input"><span>£</span><input type="number" id="bk-d-quote" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${priced ? Number(d.amount_due).toFixed(2) : ''}"></span>
                <button type="submit" class="btn btn-primary btn-sm">Send quote</button></form>`;
            html += btn('cancelled', 'Cancel request', 'btn-danger');
        } else if (s === 'pending') {
            html += btn('in_progress', isService ? 'Confirm booking' : 'Mark in progress', 'btn-primary');
            if (isService) html += btn('completed', 'Mark completed');
            html += btn('cancelled', isService ? 'Cancel booking' : 'Close', 'btn-danger');
        } else if (s === 'in_progress') {
            html += btn('completed', isService ? 'Mark completed' : 'Mark done', 'btn-primary');
            html += btn('pending', 'Back to pending');
            html += btn('cancelled', isService ? 'Cancel booking' : 'Close', 'btn-danger');
        } else if (s === 'completed') {
            html += btn('in_progress', 'Reopen');
        } else if (s === 'cancelled' || s === 'draft') {
            html += btn('pending', 'Restore to pending', 'btn-primary');
        }
        if (priced && s !== 'draft') {
            html += d.is_paid
                ? `<button type="button" class="btn btn-sm" data-paid="0">Mark unpaid</button>`
                : `<button type="button" class="btn btn-sm btn-success" data-paid="1">Mark paid${d.amount_due ? ' ' + esc(fmtMoney(d.amount_due)) : ''}</button>`;
        }
        html += '</div>';
        const hasEmail = Boolean(d.email);
        html += `<label class="bk-actions__notify"><input type="checkbox" id="bk-d-notify"${hasEmail ? ' checked' : ' disabled'}> ${hasEmail ? 'Email the customer when the status changes' : 'No email address on file: status changes are not emailed'}</label>`;
        return html;
    }

    function renderDrawer(d) {
        openId = d.id;
        openDetail = d;
        const isService = d.request_type === 'service';
        const isJob = d.request_type === 'job';
        const meta = d.metadata || {};
        const isLead = d.source === 'crm_contract_booking' || meta.crm_origin === 'contract_service_booking';
        $('bk-d-type').textContent = isLead ? 'Contract lead' : (d.contract ? 'Contract booking' : (TYPE_LABELS[d.request_type] || 'Request'));
        $('request-detail-reference').textContent = d.ref_id || d.id;
        $('bk-d-title').textContent = d.name || '—';
        let badges = statusBadge(d.status);
        if (isService && Number(d.amount_due) > 0) {
            badges += d.is_paid ? '<span class="bk-pay bk-pay--paid">Paid</span>'
                : (d.payment_method === 'stripe' ? '<span class="bk-pay bk-pay--wait">Awaiting card payment</span>' : '<span class="bk-pay bk-pay--due">Unpaid</span>');
        }
        $('bk-d-badges').innerHTML = badges;
        const idx = rows.findIndex(r => r.id === d.id);
        $('bk-d-prev').disabled = idx <= 0;
        $('bk-d-next').disabled = idx < 0 || idx >= rows.length - 1;
        $('bk-d-actions').innerHTML = actionsHtml(d);

        const flow = d.service_flow || {};
        const customer = flow.customer || {};
        const travel = d.travel || {};
        let html = '';

        // When & where (the job)
        if (isService) {
            const contract = d.contract;
            const date = d.service_date;
            const rel = relDay(date);
            let when = date ? `<strong>${esc(fmtDay(date, true))}</strong>${rel ? ` <span class="bk-sub">${esc(rel)}</span>` : ''}` : '<span class="bk-muted">No date chosen</span>';
            when += `<div class="bk-sub">${esc(d.service_time || 'Time flexible')}</div>`;
            const address = d.address || customer.address || '';
            const pc = customer.postcode || postcodeOf(address);
            const mapUrl = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : '';
            let job = '<dl class="bk-fields">';
            job += field('Service date', when + `<button type="button" class="bk-link" id="bk-d-resched-toggle">Reschedule</button>
                <form class="bk-resched" id="bk-d-resched" hidden>
                    <input type="date" id="bk-d-date" value="${esc(date || '')}" aria-label="New date">
                    <input type="text" id="bk-d-time" value="${esc(d.service_time || '')}" placeholder="e.g. 10:00" maxlength="32" aria-label="New time">
                    <button type="submit" class="btn btn-sm btn-primary">Save</button>
                </form>`);
            job += field('Address', address ? `${esc(address)}${pc && address.toUpperCase().indexOf(pc) === -1 ? '<br>' + esc(pc) : ''}<div><a href="${mapUrl}" target="_blank" rel="noopener">Open in Google Maps</a></div>` : (pc ? esc(pc) : '<span class="bk-muted">Not given</span>'));
            if (contract) {
                job += field('Contract', `${esc(contract.frequency_label || contract.frequency || '')}${contract.service_day ? ' · ' + esc(contract.service_day) + 's' : ''}<div class="bk-sub">Next visit ${esc(fmtDay(contract.next_service_date, true) || '—')} · ${esc(contract.status || '')}${contract.reminder_enabled ? ' · reminders on' : ''}</div>`);
            }
            const travelBits = [];
            if (travel.base_name) travelBits.push(`From ${esc(travel.base_name)}`);
            if (travel.distance_miles != null) travelBits.push(`${esc(travel.distance_miles)} miles`);
            if (travel.travel_time_minutes != null) travelBits.push(`${esc(travel.travel_time_minutes)} min drive`);
            if (Number(travel.travel_fee) > 0) travelBits.push(`fee ${esc(fmtMoney(travel.travel_fee))}`);
            if (travelBits.length) job += field('Travel', travelBits.join(' · '));
            job += '</dl>';
            html += section('Job', job);
            const order = orderHtml(d);
            if (order) html += section('Order', order);
        }

        // Customer
        const phone = d.phone || customer.phone || '';
        let cust = '<dl class="bk-fields">';
        cust += field('Name', esc(d.name || '—'));
        cust += field('Phone', phone ? `<a href="tel:${esc(String(phone).replace(/[^\d+]/g, ''))}">${esc(phone)}</a>` : '<span class="bk-muted">—</span>');
        cust += field('Email', d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : '<span class="bk-muted">—</span>');
        cust += '</dl>';
        const history = d.customer_history || [];
        if (history.length) {
            const spent = history.filter(h => h.is_paid && h.amount).reduce((s, h) => s + Number(h.amount), 0);
            cust += `<div class="bk-history"><div class="bk-history__head">${history.length} other request${history.length === 1 ? '' : 's'} from this customer${spent ? ` · ${esc(fmtMoney(spent))} paid` : ''}</div><ul>`;
            history.slice(0, 8).forEach(h => {
                cust += `<li><button type="button" class="bk-link" data-open-request="${h.id}">${esc(h.service_name || h.job_position || TYPE_LABELS[h.request_type] || 'Request')}</button>
                    <span class="bk-sub">${esc(h.service_date ? fmtDay(h.service_date, true) : fmtReceived(h.created_at))}</span> ${statusBadge(h.status)}${h.amount ? ` <span class="bk-money">${esc(fmtMoney(h.amount))}</span>` : ''}</li>`;
            });
            cust += '</ul></div>';
        } else {
            cust += '<p class="bk-sub">First request from this customer.</p>';
        }
        html += section('Customer', cust);

        // Linked booking for contract leads
        if (d.linked_request && d.linked_request.id) {
            html += section('Linked booking', `<p>This lead was created automatically from contract booking <button type="button" class="bk-link" data-open-request="${esc(d.linked_request.id)}">${esc(d.linked_request.ref_id || '#' + d.linked_request.id)}</button>. Manage the job from the booking.</p>`);
        }

        // Customer notes / message
        const notes = isService ? (flow.notes || '') : (d.message || '');
        if (isJob) {
            html += section('Application', `<dl class="bk-fields">${field('Position', esc(d.job_position || '—'))}</dl>${notes ? `<div class="bk-message">${esc(notes)}</div>` : ''}`);
        } else if (!isService) {
            html += section('Message', `${d.subject ? `<div class="bk-sub">${esc(d.subject)}</div>` : ''}<div class="bk-message">${esc(notes || '—')}</div>`);
        } else if (notes) {
            html += section('Customer notes', `<div class="bk-message">${esc(notes)}</div>`);
        }

        // Attachments
        const files = d.attachments || [];
        if (files.length) {
            html += section('Attachments', '<ul class="bk-files">' + files.map(f => {
                const size = typeof formatFileSize === 'function' ? formatFileSize(f.file_size_bytes) : '';
                return `<li><span>${esc(f.original_filename || 'Document')}${size ? ` <span class="bk-sub">${esc(size)}</span>` : ''}</span>
                    <span><a href="/admin/api/requests/${d.id}/files/${f.id}?download=0" target="_blank" rel="noopener">View</a>
                    <a href="/admin/api/requests/${d.id}/files/${f.id}/download">Download</a></span></li>`;
            }).join('') + '</ul>');
        }

        // Payment
        if (isService) {
            const methods = d.payment_methods || METHOD_LABELS;
            let pay = '<dl class="bk-fields">';
            pay += field('Price', `<form class="bk-priceform" id="bk-d-priceform"><span class="bk-money-input"><span>£</span><input type="number" id="bk-d-price" min="0" step="0.01" inputmode="decimal" value="${d.amount_due != null ? Number(d.amount_due).toFixed(2) : ''}" placeholder="Not priced" aria-label="Price"></span><button type="submit" class="btn btn-sm">Save price</button></form><div class="bk-sub">Changing the price does not email the customer. Use "Send quote" on survey requests.</div>`);
            pay += field('Method', `<select id="bk-d-method" aria-label="Payment method">${Object.entries(methods).map(([k, v]) => `<option value="${esc(k)}"${k === d.payment_method ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`);
            pay += field('Status', d.is_paid ? 'Paid' : (Number(d.amount_due) > 0 ? 'Not paid yet' : 'No price set'));
            pay += '</dl>';
            const txs = d.transactions || [];
            if (txs.length) {
                pay += '<table class="bk-tx"><thead><tr><th>Online payment</th><th>Status</th><th class="bk-num">Amount</th><th></th></tr></thead><tbody>';
                txs.forEach(tx => {
                    const refundable = tx.status === 'paid' || tx.status === 'processed';
                    pay += `<tr><td>${esc(fmtDateTime(tx.created_at))}<div class="bk-sub">${esc(tx.payment_intent_id || tx.checkout_session_id || '')}</div></td>
                        <td>${esc(String(tx.status || '').replace(/_/g, ' '))}${tx.refund_status ? `<div class="bk-sub">refund ${esc(tx.refund_status)}</div>` : ''}</td>
                        <td class="bk-num">${esc(fmtMoney(tx.amount_total))}</td>
                        <td class="bk-num">${refundable && !tx.refund_status ? `<button type="button" class="btn btn-xs btn-danger" data-refund="${tx.id}">Refund</button>` : ''}</td></tr>`;
                });
                pay += '</tbody></table>';
            }
            if ((d.status === 'cancelled') && d.is_paid && d.payment_method === 'stripe' && txs.some(t => (t.status === 'paid' || t.status === 'processed') && !t.refund_status)) {
                pay = '<div class="bk-alert">This cancelled booking was paid online and has not been refunded.</div>' + pay;
            }
            html += section('Payment', pay);
        }

        // Internal notes + activity
        let notesHtml = `<form id="bk-d-notesform" class="bk-notesform"><textarea id="request-detail-notes" rows="3" placeholder="Private notes for the team: access codes, cleaner assigned, follow-ups…">${esc(d.admin_notes || '')}</textarea>
            <div class="bk-notesform__row"><span class="bk-sub">Never shown to the customer.</span><button type="submit" class="btn btn-sm">Save notes</button></div></form>`;
        const activity = d.activity || [];
        notesHtml += `<form id="bk-d-logform" class="bk-logform"><input type="text" id="bk-d-log" placeholder="Add to the timeline, e.g. Called customer, no answer" maxlength="500" aria-label="Add a timeline note"><button type="submit" class="btn btn-sm">Add</button></form>`;
        const timeline = activity.map(a => `<li class="bk-tl bk-tl--${esc(a.kind)}"><span class="bk-tl__when">${esc(fmtDateTime(a.created_at))}</span><span class="bk-tl__what">${esc(a.message)}</span></li>`);
        timeline.push(`<li class="bk-tl"><span class="bk-tl__when">${esc(d.created_at_iso ? fmtDateTime(d.created_at_iso) : (d.created_at || ''))}</span><span class="bk-tl__what">Received${d.source ? ' via ' + esc(String(d.source).replace(/[-_]/g, ' ')) : ''}${d.email_sent_user ? ' · confirmation emailed' : ''}.</span></li>`);
        notesHtml += `<ul class="bk-timeline">${timeline.join('')}</ul>`;
        html += section('Notes &amp; activity', notesHtml);

        $('bk-d-body').innerHTML = html;
    }

    async function applyChange(body, verb) {
        if (!openId) return null;
        const id = openId;
        try {
            const detail = await patchRequest(id, body);
            renderDrawer(detail);
            markOpenRow(id);
            const [msg, type] = notifyMessage(detail, verb);
            toast(msg, type, 3400);
            loadRequests();
            return detail;
        } catch (error) {
            toast(error.message, 'error', 4200);
            return null;
        }
    }

    async function setStatus(status) {
        const d = openDetail || {};
        const notifyBox = $('bk-d-notify');
        const notify = notifyBox ? notifyBox.checked && !notifyBox.disabled : false;
        if (status === 'cancelled' && typeof confirmDialog === 'function') {
            const paidOnline = d.is_paid && d.payment_method === 'stripe';
            const ok = await confirmDialog({
                title: d.request_type === 'service' ? 'Cancel this booking?' : 'Close this request?',
                message: `${esc(d.name || 'The customer')}${notify ? ' will be emailed that it is cancelled.' : ' will not be emailed.'}`
                    + (paidOnline ? '<br><br>It was paid online: refund it from the Payment section if needed.' : ''),
                confirmText: d.request_type === 'service' ? 'Cancel booking' : 'Close request', cancelText: 'Keep', danger: true
            });
            if (!ok) return;
        }
        await applyChange({ status, notify }, `Status set to ${STATUS_LABELS[status]}.`);
    }

    async function refund(txId) {
        if (typeof confirmDialog === 'function') {
            const ok = await confirmDialog({
                title: 'Refund this payment?', message: 'The full amount is refunded to the customer\'s card through Stripe straight away.',
                confirmText: 'Refund', cancelText: 'Keep payment', danger: true
            });
            if (!ok) return;
        }
        try {
            const data = await api(`/admin/api/payment-transactions/${txId}/refund`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
            });
            toast(data.message || 'Refund issued.', 'success');
        } catch (error) {
            toast(error.message, 'error', 4200);
        }
        if (openId) openRequest(openId, { keepScroll: true });
        loadRequests();
    }

    // ── wiring ────────────────────────────────────────────────────────────
    function bind() {
        if (!$('requests-table-body') || bind.done) return;
        bind.done = true;

        // initial control values from saved state
        $('bk-search').value = state.q || '';
        $('bk-type').value = state.type || '';
        $('bk-status').value = state.status || '';
        $('bk-payment').value = state.payment || '';
        $('bk-date-from').value = state.date_from || '';
        $('bk-date-to').value = state.date_to || '';
        $('bk-per-page').value = String(state.per_page || 25);

        $('bk-views').addEventListener('click', e => {
            const btn = e.target.closest('.bk-view');
            if (!btn) return;
            state.view = btn.dataset.view;
            state.sort = ''; state.dir = '';
            if (state.view === 'drafts' && state.status && state.status !== 'draft') { state.status = ''; $('bk-status').value = ''; }
            setFilter('view', btn.dataset.view);
        });
        let searchTimer = null;
        $('bk-search').addEventListener('input', e => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => setFilter('q', e.target.value.trim()), 250);
        });
        [['bk-type', 'type'], ['bk-status', 'status'], ['bk-payment', 'payment'], ['bk-date-from', 'date_from'], ['bk-date-to', 'date_to']].forEach(([id, key]) => {
            $(id).addEventListener('change', e => setFilter(key, e.target.value));
        });
        $('bk-clear').addEventListener('click', clearFilters);
        $('bk-refresh-btn').addEventListener('click', () => loadRequests(true));
        $('bk-export-btn').addEventListener('click', exportCsv);
        $('bk-per-page').addEventListener('change', e => { state.per_page = Number(e.target.value) || 25; setFilter('page', 1); });
        $('bk-prev').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; writeStore(); loadRequests(); } });
        $('bk-next').addEventListener('click', () => { state.page += 1; writeStore(); loadRequests(); });
        document.querySelectorAll('#bk-table .bk-sort').forEach(btn => btn.addEventListener('click', () => {
            const key = btn.dataset.sort;
            if (state.sort === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
            else { state.sort = key; state.dir = ''; }
            state.page = 1;
            writeStore();
            loadRequests();
        }));
        $('bk-select-all').addEventListener('change', e => {
            document.querySelectorAll('#requests-table-body .bulk-select-cb').forEach(b => {
                b.checked = e.target.checked;
                const id = Number(b.dataset.requestId);
                if (e.target.checked) selected.add(id); else selected.delete(id);
            });
            syncSelection();
        });
        $('bk-bulk').addEventListener('click', e => {
            const btn = e.target.closest('[data-bulk]');
            if (btn) runBulk(btn.dataset.bulk);
        });
        $('requests-empty').addEventListener('click', e => {
            if (e.target.closest('[data-action="clear-filters"]')) clearFilters();
        });

        const tbody = $('requests-table-body');
        tbody.addEventListener('click', e => {
            const cb = e.target.closest('.bulk-select-cb');
            if (cb) {
                const id = Number(cb.dataset.requestId);
                if (cb.checked) selected.add(id); else selected.delete(id);
                syncSelection();
                return;
            }
            if (e.target.closest('.bk-col-check')) return;
            const quick = e.target.closest('[data-quick]');
            if (quick) {
                quick.disabled = true;
                quickAction(quick.dataset.quick, Number(quick.dataset.id));
                return;
            }
            const tr = e.target.closest('tr[data-request-id]');
            if (tr) openRequest(Number(tr.dataset.requestId));
        });
        tbody.addEventListener('keydown', e => {
            const tr = e.target.closest('tr[data-request-id]');
            if (!tr || e.target !== tr) return;
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRequest(Number(tr.dataset.requestId)); }
            if (e.key === 'ArrowDown' && tr.nextElementSibling) { e.preventDefault(); (tr.nextElementSibling.matches('.bk-day') ? tr.nextElementSibling.nextElementSibling : tr.nextElementSibling)?.focus(); }
            if (e.key === 'ArrowUp' && tr.previousElementSibling) { e.preventDefault(); (tr.previousElementSibling.matches('.bk-day') ? tr.previousElementSibling.previousElementSibling : tr.previousElementSibling)?.focus(); }
        });

        // Drawer
        const drawer = $('request-detail-modal');
        drawer.addEventListener('click', e => {
            if (e.target.closest('[data-drawer-close]')) { closeDrawer(); return; }
            const st = e.target.closest('[data-set-status]');
            if (st) { setStatus(st.dataset.setStatus); return; }
            const paid = e.target.closest('[data-paid]');
            if (paid) { applyChange({ is_paid: paid.dataset.paid === '1' }, paid.dataset.paid === '1' ? 'Marked as paid.' : 'Marked as unpaid.'); return; }
            const open = e.target.closest('[data-open-request]');
            if (open) { openRequest(Number(open.dataset.openRequest)); return; }
            const rf = e.target.closest('[data-refund]');
            if (rf) { refund(Number(rf.dataset.refund)); return; }
            if (e.target.closest('#bk-d-resched-toggle')) {
                const form = $('bk-d-resched');
                form.hidden = !form.hidden;
                if (!form.hidden) $('bk-d-date').focus();
            }
        });
        drawer.addEventListener('change', e => {
            if (e.target.id === 'bk-d-method') applyChange({ payment_type: e.target.value }, 'Payment method saved.');
        });
        drawer.addEventListener('submit', e => {
            e.preventDefault();
            const form = e.target;
            if (form.id === 'bk-d-quoteform') {
                const value = $('bk-d-quote').value.trim();
                const amount = Number(value);
                if (!value || !Number.isFinite(amount) || amount <= 0) { toast('Enter the quote amount first.', 'error'); $('bk-d-quote').focus(); return; }
                const notifyBox = $('bk-d-notify');
                const notify = notifyBox ? notifyBox.checked && !notifyBox.disabled : false;
                applyChange({ total_cost: amount, status: 'pending', notify }, `Quote of ${fmtMoney(amount)} saved.`);
            } else if (form.id === 'bk-d-priceform') {
                const value = $('bk-d-price').value.trim();
                const amount = value === '' ? null : Number(value);
                if (amount !== null && (!Number.isFinite(amount) || amount < 0)) { toast('Enter a valid price.', 'error'); return; }
                applyChange({ total_cost: amount }, amount === null ? 'Price cleared.' : `Price set to ${fmtMoney(amount)}.`);
            } else if (form.id === 'bk-d-resched') {
                applyChange({ preferred_date: $('bk-d-date').value, preferred_time: $('bk-d-time').value }, 'Booking rescheduled. The customer is not emailed automatically.');
            } else if (form.id === 'bk-d-notesform') {
                applyChange({ admin_notes: $('request-detail-notes').value }, 'Notes saved.');
            } else if (form.id === 'bk-d-logform') {
                const text = $('bk-d-log').value.trim();
                if (!text) return;
                applyChange({ add_note: text }, 'Added to the timeline.');
            }
        });
        document.addEventListener('keydown', e => {
            if (!drawer.classList.contains('open')) return;
            if (document.querySelector('#confirm-dialog.open')) return;
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
            if (e.key === 'Escape') { e.preventDefault(); closeDrawer(); }
            else if (!typing && (e.key === 'j' || e.key === 'ArrowRight')) stepDrawer(1);
            else if (!typing && (e.key === 'k' || e.key === 'ArrowLeft')) stepDrawer(-1);
        });
        $('bk-d-prev').addEventListener('click', () => stepDrawer(-1));
        $('bk-d-next').addEventListener('click', () => stepDrawer(1));
    }

    // Public API used by dashboard.js (sections, live polling, payments) and the inline HTML.
    window.loadRequests = function (showToastOnSuccess) { bind(); return loadRequests(showToastOnSuccess); };
    window.showRequestDetail = function (id) { bind(); return openRequest(Number(id)); };
    window.clearRequestDetail = closeDrawer;
    window.bookingsHighlightRow = function (id, className) {
        const tr = document.querySelector(`#requests-table-body tr[data-request-id="${id}"]`);
        if (!tr) return null;
        tr.classList.remove(className);
        void tr.offsetWidth;
        tr.classList.add(className);
        return tr;
    };
})();
