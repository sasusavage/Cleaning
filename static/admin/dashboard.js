/* Admin dashboard script (moved out of templates/admin/dashboard.html so the browser can cache it). */
const sidebar = document.querySelector('.sidebar');
const sidebarToggle = document.querySelector('.sidebar__toggle');
const quickActionButtons = document.querySelectorAll('.quick-action');
const toastContainer = document.getElementById('toast-container');
const numberFormatter = new Intl.NumberFormat();
const serviceOptionsState = { selectedServiceId: null };
const travelSettingsForm = document.getElementById('travel-settings-form');
const travelTomtomKeyInput = document.getElementById('travel-tomtom-key');
const travelPricePerMinuteInput = document.getElementById('travel-price-per-minute');
const travelExtendedPriceInput = document.getElementById('travel-extended-price-per-minute');
const travelMaxRadiusInput = document.getElementById('travel-max-radius');
const travelEnablePricing = document.getElementById('travel-enable-pricing');
const travelAskPostcode = document.getElementById('travel-ask-postcode');
const paymentSettingsForm = document.getElementById('payment-settings-form');
const paymentRequirePaymentInput = document.getElementById('payment-require-payment');
const paymentCurrencyInput = document.getElementById('payment-currency');
const paymentSuccessUrlInput = document.getElementById('payment-success-url');
const paymentCancelUrlInput = document.getElementById('payment-cancel-url');
const paymentPrebookDiscountEnabledInput = document.getElementById('payment-prebook-discount-enabled');
const paymentPrebookDiscountPercentInput = document.getElementById('payment-prebook-discount-percent');
const paymentPrebookDiscountPreview = document.getElementById('payment-prebook-discount-preview');
const paymentEnvStatus = document.getElementById('payment-env-status');
const paymentTransactionsTable = document.getElementById('payment-transactions-table');
const operatingBaseForm = document.getElementById('operating-base-form');
const baseIdInput = document.getElementById('base-id');
const baseNameInput = document.getElementById('base-name');
const basePostcodeInput = document.getElementById('base-postcode');
const baseActiveInput = document.getElementById('base-active');
const operatingBasesTable = document.getElementById('operating-bases-table');
let travelSettingsState = {};
let operatingBasesState = [];

// Sidebar menu toggle is handled by the shared admin/_sidebar.html include

function lockBodyScroll() {
    document.body.classList.add('modal-open');
}

function unlockBodyScrollIfNeeded() {
    const activeModal = document.querySelector('.modal.open');
    if (!activeModal) {
        document.body.classList.remove('modal-open');
    }
}

function showToast(message, type = 'info', duration = 3600) {
    if (!toastContainer) {
        if (type === 'error') {
            console.error(message);
        } else {
            console.log(message);
        }
        return;
    }

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `<span>${message}</span><button type="button" aria-label="Dismiss notification">×</button>`;
    const closeButton = toast.querySelector('button');
    const dismiss = () => {
        toast.classList.remove('is-visible');
        toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    };

    closeButton.addEventListener('click', dismiss);

    toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));

    window.setTimeout(dismiss, duration);
}

function setupImagePreview(inputId, previewId) {
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    if (!input || !preview) {
        return;
    }
    const imageEl = preview.querySelector('img');

    input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (!file) {
            preview.hidden = true;
            if (imageEl) imageEl.src = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = event => {
            if (imageEl) imageEl.src = event.target?.result || '';
            preview.hidden = false;
        };
        reader.readAsDataURL(file);
    });
}

function setImagePreviewFromPath(previewId, path) {
    const preview = document.getElementById(previewId);
    if (!preview) {
        return;
    }
    const imageEl = preview.querySelector('img');
    if (path) {
        if (imageEl) imageEl.src = path;
        preview.hidden = false;
    } else {
        if (imageEl) imageEl.src = '';
        preview.hidden = true;
    }
}

function removeContractImage(type) {
    const previewId = type === 'trust' ? 'service-trust-image-preview' : 'service-continuity-image-preview';
    const existingId = type === 'trust' ? 'service-contract-trust-image-existing' : 'service-contract-continuity-image-existing';
    const removeId = type === 'trust' ? 'service-contract-remove-trust-image' : 'service-contract-remove-continuity-image';
    const fileId = type === 'trust' ? 'service-contract-trust-image' : 'service-contract-continuity-image';
    const preview = document.getElementById(previewId);
    const existing = document.getElementById(existingId);
    const removeFlag = document.getElementById(removeId);
    const fileInput = document.getElementById(fileId);
    if (preview) preview.style.display = 'none';
    if (existing) existing.value = '';
    if (removeFlag) removeFlag.value = 'true';
    if (fileInput) fileInput.value = '';
}

function normalizeMediaPath(path) {
    if (!path) {
        return '';
    }
    const trimmed = String(path).trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }
    return trimmed.startsWith('/') ? trimmed : '/' + trimmed;
}

function setAnalyticsField(field, value) {
    const elements = document.querySelectorAll(`[data-analytics-field="${field}"]`);
    const hasValue = value !== null && value !== undefined && value !== '';
    const displayValue = hasValue && typeof value === 'number' ? numberFormatter.format(value) : (hasValue ? String(value) : '—');
    elements.forEach(el => {
        el.textContent = displayValue;
    });
}

function renderAnalyticsEvents(events = []) {
    const tbody = document.getElementById('analytics-events');
    const emptyState = document.getElementById('analytics-events-empty');
    if (!tbody || !emptyState) {
        return;
    }
    if (!events.length) {
        tbody.innerHTML = '';
        emptyState.hidden = false;
        return;
    }

    const rows = events.map(event => {
        const readableType = event.event_type ? event.event_type.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase()) : 'Unknown Event';
        const rawTimestamp = event.created_at || '';
        const parsedTimestamp = rawTimestamp ? new Date(rawTimestamp.replace(' ', 'T')) : null;
        const formattedTimestamp = parsedTimestamp && !Number.isNaN(parsedTimestamp.getTime()) ? parsedTimestamp.toLocaleString() : rawTimestamp || '—';
        return `
            <tr>
                <td>${readableType}</td>
                <td>${formattedTimestamp}</td>
            </tr>
        `;
    }).join('');

    tbody.innerHTML = rows;
    emptyState.hidden = true;
}

function applyAnalyticsSummary(summary) {
    if (!summary) {
        return;
    }

    setAnalyticsField('visits', summary.visits ?? '—');
    setAnalyticsField('service_views', summary.service_views ?? '—');
    setAnalyticsField('bookings', summary.bookings ?? '—');
    setAnalyticsField('job_applications', summary.job_applications ?? '—');
    setAnalyticsField('contact_submissions', summary.contact_submissions ?? '—');
    setAnalyticsField('most_viewed_service', summary.most_viewed_service || '—');
    setAnalyticsField('peak_traffic_time', summary.peak_traffic_time || '—');

    const today = summary.today || {};
    setAnalyticsField('today.visits', today.visits ?? '—');
    setAnalyticsField('today.service_views', today.service_views ?? '—');
    setAnalyticsField('today.bookings', today.bookings ?? '—');
    setAnalyticsField('today.job_applications', today.job_applications ?? '—');
    setAnalyticsField('today.contact_submissions', today.contact_submissions ?? '—');

    renderAnalyticsEvents(summary.recent_events || []);
}

// Chart instances
let trafficChart = null;
let statusChart = null;
let servicesChart = null;
let hourlyChart = null;
let revenueChart = null;
let dayOfWeekChart = null;

async function loadChartData() {
    const period = document.getElementById('analytics-period')?.value || '30';
    try {
        const res = await fetch(`/admin/api/analytics/chart-data?days=${period}`);
        if (!res.ok) throw new Error('Failed to load chart data');
        const data = await res.json();
        renderCharts(data);
        
        // Update conversion rate
        const convField = document.querySelector('[data-analytics-field="conversion_rate"]');
        if (convField) convField.textContent = data.conversion_rate == null ? '—' : `${data.conversion_rate}%`;
        
        // Load detailed analytics
        loadDetailedAnalytics(period);
    } catch (err) {
        console.error('Chart data error:', err);
    }
}

async function loadDetailedAnalytics(period) {
    try {
        const res = await fetch(`/admin/api/analytics/detailed?days=${period}`);
        if (!res.ok) throw new Error('Failed to load detailed analytics');
        const data = await res.json();
        renderDetailedAnalytics(data);
    } catch (err) {
        console.error('Detailed analytics error:', err);
    }
}

function renderDetailedAnalytics(data) {
    // Update revenue stats
    const stats = data.revenue_stats || {};
    document.getElementById('revenue-period').textContent = `£${(stats.period || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`;
    document.getElementById('revenue-today').textContent = `£${(stats.today || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`;
    document.getElementById('revenue-week').textContent = `£${(stats.week || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`;
    document.getElementById('revenue-month').textContent = `£${(stats.month || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}`;
    document.getElementById('revenue-period-label').textContent = `Last ${data.period_days} days`;

    // Revenue Chart
    renderRevenueChart(data.revenue_trend || []);
    
    // Conversion Funnel
    const funnel = data.conversion_funnel || {};
    document.getElementById('funnel-visits').textContent = (funnel.visits || 0).toLocaleString();
    document.getElementById('funnel-views').textContent = (funnel.service_views || 0).toLocaleString();
    document.getElementById('funnel-requests').textContent = (funnel.quote_requests || 0).toLocaleString();
    document.getElementById('funnel-confirmed').textContent = (funnel.confirmed || 0).toLocaleString();
    document.getElementById('funnel-completed').textContent = (funnel.completed || 0).toLocaleString();
    document.getElementById('funnel-view-rate').textContent = `${funnel.request_rate || 0}%`;
    document.getElementById('funnel-completion-rate').textContent = `${funnel.completion_rate || 0}%`;

    // Day of Week Chart
    renderDayOfWeekChart(data.day_of_week || []);
    
    // Service Performance Table
    renderServicePerformance(data.service_performance || []);
    
    // Geographic Table
    renderGeographic(data.geographic || []);
}

function renderRevenueChart(revenueTrend) {
    const ctx = document.getElementById('revenueChart')?.getContext('2d');
    if (!ctx) return;
    
    const labels = revenueTrend.map(d => {
        const date = new Date(d.date);
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    });
    
    if (revenueChart) revenueChart.destroy();
    revenueChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Revenue (£)',
                data: revenueTrend.map(d => d.revenue || 0),
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                fill: true,
                tension: 0.3,
                yAxisID: 'y'
            }, {
                label: 'Completed Jobs',
                data: revenueTrend.map(d => d.completed_count || 0),
                borderColor: '#2563eb',
                backgroundColor: 'transparent',
                borderDash: [5, 5],
                tension: 0.3,
                yAxisID: 'y1'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { position: 'top' } },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: true,
                    ticks: { callback: v => '£' + v }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    grid: { drawOnChartArea: false },
                    ticks: { stepSize: 1 }
                }
            }
        }
    });
}

function renderDayOfWeekChart(dayData) {
    const ctx = document.getElementById('dayOfWeekChart')?.getContext('2d');
    if (!ctx) return;
    
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const orderedData = days.map(day => {
        const found = dayData.find(d => d.day === day);
        return found || { day: day, requests: 0, revenue: 0 };
    });
    
    if (dayOfWeekChart) dayOfWeekChart.destroy();
    dayOfWeekChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: orderedData.map(d => d.day.substring(0, 3)),
            datasets: [{
                label: 'Requests',
                data: orderedData.map(d => d.requests || 0),
                backgroundColor: 'rgba(37, 99, 235, 0.7)',
                yAxisID: 'y'
            }, {
                label: 'Revenue (£)',
                data: orderedData.map(d => d.revenue || 0),
                backgroundColor: 'rgba(16, 185, 129, 0.7)',
                yAxisID: 'y1'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: true,
                    ticks: { stepSize: 1 }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    grid: { drawOnChartArea: false },
                    ticks: { callback: v => '£' + v }
                }
            }
        }
    });
}

function renderServicePerformance(services) {
    const tbody = document.getElementById('service-performance-body');
    if (!tbody) return;
    
    if (services.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: #6b7280;">No service data available</td></tr>';
        return;
    }
    
    tbody.innerHTML = services.map(s => `
        <tr>
            <td style="font-weight: 500;">${s.name || 'Unknown'}</td>
            <td style="text-align: center;">${s.requests || 0}</td>
            <td style="text-align: center; color: #059669;">${s.completed || 0}</td>
            <td style="text-align: right; font-weight: 600; color: #10b981;">£${(s.revenue || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
        </tr>
    `).join('');
}

function renderGeographic(geoData) {
    const tbody = document.getElementById('geographic-body');
    if (!tbody) return;
    
    if (geoData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: #6b7280;">No geographic data available</td></tr>';
        return;
    }
    
    tbody.innerHTML = geoData.map(g => `
        <tr>
            <td style="font-weight: 500;">${g.area || 'Unknown'}</td>
            <td style="text-align: center;">${g.requests || 0}</td>
            <td style="text-align: right; font-weight: 600; color: #10b981;">£${(g.revenue || 0).toLocaleString('en-GB', { minimumFractionDigits: 2 })}</td>
        </tr>
    `).join('');
}

function renderCharts(data) {
    const chartData = data.chart_data || [];
    const labels = chartData.map(d => {
        const date = new Date(d.date);
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    });

    // Traffic Chart - Line
    const trafficCtx = document.getElementById('trafficChart')?.getContext('2d');
    if (trafficCtx) {
        if (trafficChart) trafficChart.destroy();
        trafficChart = new Chart(trafficCtx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Visits',
                        data: chartData.map(d => d.visits || 0),
                        borderColor: '#2563eb',
                        backgroundColor: 'rgba(37, 99, 235, 0.1)',
                        fill: true,
                        tension: 0.3
                    },
                    {
                        label: 'Service Requests',
                        data: chartData.map(d => d.service_requests || 0),
                        borderColor: '#059669',
                        backgroundColor: 'rgba(5, 150, 105, 0.1)',
                        fill: true,
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'top' } },
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } }
                }
            }
        });
    }

    // Status Doughnut Chart
    const statusCtx = document.getElementById('statusChart')?.getContext('2d');
    if (statusCtx) {
        const statusData = data.status_breakdown || {};
        if (statusChart) statusChart.destroy();
        statusChart = new Chart(statusCtx, {
            type: 'doughnut',
            data: {
                labels: ['Pending', 'In Progress', 'Completed', 'Cancelled', 'Survey Needed'],
                datasets: [{
                    data: [
                        statusData.pending || 0,
                        statusData.in_progress || 0,
                        statusData.completed || 0,
                        statusData.cancelled || 0,
                        statusData.survey_needed || 0
                    ],
                    backgroundColor: ['#3b82f6', '#f97316', '#10b981', '#6b7280', '#ef4444']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right' } }
            }
        });
    }

    // Top Services Bar Chart
    const servicesCtx = document.getElementById('servicesChart')?.getContext('2d');
    if (servicesCtx) {
        const topServices = data.top_services || [];
        if (servicesChart) servicesChart.destroy();
        servicesChart = new Chart(servicesCtx, {
            type: 'bar',
            data: {
                labels: topServices.map(s => s.service_name?.substring(0, 15) || 'Unknown'),
                datasets: [{
                    label: 'Requests',
                    data: topServices.map(s => s.count || 0),
                    backgroundColor: ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: { legend: { display: false } },
                scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } }
            }
        });
    }

    // Hourly Distribution Chart
    const hourlyCtx = document.getElementById('hourlyChart')?.getContext('2d');
    if (hourlyCtx) {
        const hourlyData = data.hourly_distribution || [];
        const hours = Array.from({ length: 24 }, (_, i) => i);
        const hourCounts = hours.map(h => {
            const found = hourlyData.find(d => d.hour === h);
            return found ? found.count : 0;
        });
        
        if (hourlyChart) hourlyChart.destroy();
        hourlyChart = new Chart(hourlyCtx, {
            type: 'bar',
            data: {
                labels: hours.map(h => `${h}:00`),
                datasets: [{
                    label: 'Activity',
                    data: hourCounts,
                    backgroundColor: 'rgba(124, 58, 237, 0.6)',
                    borderColor: '#7c3aed',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { 
                    y: { beginAtZero: true, ticks: { stepSize: 1 } },
                    x: { ticks: { maxRotation: 45, minRotation: 45 } }
                }
            }
        });
    }
}

// Period change handler — refresh both charts and live metric cards
document.getElementById('analytics-period')?.addEventListener('change', async () => {
    const period = document.getElementById('analytics-period').value;
    const label = document.getElementById('analytics-period').selectedOptions[0]?.text || '';
    const periodLabel = document.getElementById('revenue-period-label');
    if (periodLabel) periodLabel.textContent = label;
    loadChartData();
    const liveData = await fetchLiveAnalytics();
    applyLiveAnalytics(liveData);
});

async function refreshAnalytics(showToastOnSuccess = true) {
    try {
        // Load charts and live period metrics in parallel
        const [, liveData] = await Promise.all([
            loadChartData(),
            fetchLiveAnalytics(),
            loadKpis()
        ]);
        applyLiveAnalytics(liveData);

        // Also fetch static summary for most_viewed_service / peak_traffic_time
        const res = await fetch('/admin/api/analytics/summary');
        if (res.ok) {
            const summary = await res.json();
            setAnalyticsField('most_viewed_service', summary.most_viewed_service || '—');
            setAnalyticsField('peak_traffic_time', summary.peak_traffic_time || '—');
            renderAnalyticsEvents(summary.recent_events || []);
        }

        const tsEl = document.getElementById('analytics-last-updated');
        if (tsEl) tsEl.textContent = 'Updated ' + new Date().toLocaleTimeString();

        if (showToastOnSuccess) {
            showToast('Analytics updated.', 'success', 2400);
        }
    } catch (error) {
        console.error(error);
        showToast('Failed to refresh analytics.', 'error');
    }
}

async function loadKpis() {
    try {
        const res = await fetch('/admin/api/analytics/kpis', { credentials: 'same-origin' });
        if (!res.ok) return;
        const d = await res.json();
        const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        set('kpi-active-contracts', d.active_contracts ?? '—');
        set('kpi-alltime-revenue', d.total_revenue_alltime != null ? '£' + d.total_revenue_alltime.toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2}) : '—');
        set('kpi-avg-booking', d.avg_booking_value != null ? '£' + d.avg_booking_value.toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2}) : '—');
        set('kpi-pending-quotes', d.pending_quotes ?? '—');
        set('kpi-due-week', d.contracts_due_week ?? '—');
    } catch (err) {
        console.error('KPI load error:', err);
    }
}

async function generateAiSummary() {
    const btn = document.getElementById('generate-ai-summary-btn');
    const card = document.getElementById('ai-summary-card');
    const bodyEl = document.getElementById('ai-summary-body');
    const footerEl = document.getElementById('ai-summary-footer');
    const tsEl = document.getElementById('ai-summary-timestamp');
    if (!btn || !bodyEl) return;

    btn.disabled = true;
    btn.textContent = 'Generating…';
    if (card) card.classList.add('ai-summary-card--loading');
    bodyEl.innerHTML = '<p class="ai-summary-card__placeholder">Analysing your data…</p>';

    try {
        const period = document.getElementById('analytics-period')?.value || '30';
        const res = await fetch('/admin/api/analytics/ai-summary', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ days: parseInt(period) })
        });
        if (!res.ok) throw new Error('Server error ' + res.status);
        const data = await res.json();
        bodyEl.innerHTML = '<p class="ai-summary-card__text">' + (data.summary || 'No summary returned.').replace(/\n/g, '<br>') + '</p>';
        if (footerEl) footerEl.hidden = false;
        if (tsEl) tsEl.textContent = new Date(data.generated_at).toLocaleTimeString();
    } catch (err) {
        bodyEl.innerHTML = '<p class="ai-summary-card__placeholder" style="color:#ef4444">Failed to generate summary. Please try again.</p>';
        console.error('AI summary error:', err);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Generate Summary';
        if (card) card.classList.remove('ai-summary-card--loading');
    }
}

const requestBoard = document.getElementById('request-board');
const requestEmptyState = document.getElementById('requests-empty');
const requestDetailModal = document.getElementById('request-detail-modal');
const requestTypeFilter = document.getElementById('request-type-filter');
const requestStatusUpdate = document.getElementById('request-status-update');
const requestDetailNotes = document.getElementById('request-detail-notes');
const emailSettingsForm = document.getElementById('email-settings-form');

if (requestStatusUpdate) {
    requestStatusUpdate.addEventListener('change', async () => {
        const requestId = Number(requestStatusUpdate.dataset.requestId || activeRequestId);
        if (!requestId) {
            const fallback = requestStatusUpdate.dataset.previousValue || 'pending';
            requestStatusUpdate.value = fallback;
            showToast('Open a request before changing status.', 'info');
            return;
        }

        const newValue = requestStatusUpdate.value;
        const previousValue = requestStatusUpdate.dataset.previousValue || newValue;
        requestStatusUpdate.disabled = true;
        try {
            await updateRequestStatusInline(requestId, newValue, previousValue, requestStatusUpdate);
        } finally {
            requestStatusUpdate.disabled = false;
        }
    });
}

const requestLists = {
    pending: document.getElementById('requests-list-pending'),
    in_progress: document.getElementById('requests-list-in_progress')
};

const requestDrawers = {
    pending: document.getElementById('requests-drawer-pending'),
    in_progress: document.getElementById('requests-drawer-in_progress')
};

const requestDrawerToggles = {
    pending: document.querySelector('[data-drawer-toggle="pending"]'),
    in_progress: document.querySelector('[data-drawer-toggle="in_progress"]')
};

const requestMonthContainers = {
    completed: document.getElementById('requests-months-completed'),
    cancelled: document.getElementById('requests-months-cancelled')
};

const requestColumnEmpties = {
    pending: document.getElementById('requests-empty-pending'),
    in_progress: document.getElementById('requests-empty-in_progress'),
    completed: document.getElementById('requests-empty-completed'),
    cancelled: document.getElementById('requests-empty-cancelled')
};

const requestColumnCounts = {
    pending: document.getElementById('requests-count-pending'),
    in_progress: document.getElementById('requests-count-in_progress'),
    completed: document.getElementById('requests-count-completed'),
    cancelled: document.getElementById('requests-count-cancelled')
};

const requestTableBody = document.getElementById('requests-table-body');
const requestDraftTableBody = document.getElementById('requests-draft-table-body');
const requestDraftEmptyState = document.getElementById('requests-draft-empty');

const requestSummaryCounts = {
    draft: document.getElementById('requests-summary-draft'),
    survey_needed: document.getElementById('requests-summary-survey_needed'),
    pending: document.getElementById('requests-summary-pending'),
    in_progress: document.getElementById('requests-summary-in_progress'),
    completed: document.getElementById('requests-summary-completed'),
    cancelled: document.getElementById('requests-summary-cancelled')
};

const REQUEST_STATUS_ORDER = ['draft', 'survey_needed', 'pending', 'in_progress', 'completed', 'cancelled'];

let activeRequestId = null;
let requestCache = {};

const REQUEST_STATUS_LABELS = {
    draft: 'Draft',
    survey_needed: 'Survey Needed',
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled'
};

const REQUEST_STATUS_CLASSES = {
    draft: 'status-pill status-pill--draft',
    survey_needed: 'status-pill status-pill--survey_needed',
    pending: 'status-pill status-pill--pending',
    in_progress: 'status-pill status-pill--in_progress',
    completed: 'status-pill status-pill--completed',
    cancelled: 'status-pill status-pill--cancelled'
};

const REQUEST_TYPE_LABELS = {
    service: 'Service',
    job: 'Job',
    general: 'General'
};

const drawerState = {};
const monthState = {};

function escapeHtml(value) {
    if (value === null || value === undefined) {
        return '';
    }
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char] || char);
}

function formatDateTime(value) {
    if (!value) {
        return '—';
    }
    const dateInstance = new Date(value);
    if (Number.isNaN(dateInstance.getTime())) {
        return String(value);
    }
    return dateInstance.toLocaleString();
}

function formatFileSize(bytes) {
    const size = Number(bytes);
    if (!Number.isFinite(size) || size <= 0) {
        return '';
    }
    const units = ['B', 'KB', 'MB', 'GB'];
    let index = 0;
    let readable = size;
    while (readable >= 1024 && index < units.length - 1) {
        readable /= 1024;
        index += 1;
    }
    return `${readable.toFixed(readable >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

// Helper to format currency for order summary
function formatCurrency(value) {
    const num = parseFloat(value);
    if (!isFinite(num) || num === 0) return '—';
    return `£${num.toFixed(2)}`;
}

// Render structured Order Summary from service_flow data
function renderOrderSummary(detail) {
    const section = document.getElementById('order-summary-section');
    const content = document.getElementById('order-summary-content');
    if (!section || !content) return;

    const serviceFlow = detail.service_flow || {};
    const selections = serviceFlow.selections || [];
    const totals = serviceFlow.totals || {};
    const pricingDetails = serviceFlow.pricing_details || [];
    const serviceRequest = detail.service_request || {};
    const items = serviceRequest.items || [];

    // If no service flow data or not a service request, hide section
    if (!selections.length && !items.length) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    let html = '<table style="width: 100%; border-collapse: collapse; font-size: 0.9rem;">';
    html += '<thead><tr style="background: #1f3c88; color: #fff;">';
    html += '<th style="padding: 0.75rem 1rem; text-align: left;">Service</th>';
    html += '<th style="padding: 0.75rem 1rem; text-align: left;">Details</th>';
    html += '<th style="padding: 0.75rem 1rem; text-align: right; width: 110px;">Price</th>';
    html += '</tr></thead>';
    html += '<tbody>';

    let rowIndex = 0;

    // Process each service selection - each item has service_name, option_label, price
    selections.forEach(sel => {
        const serviceName = sel.service_name || 'Service';
        const optionLabel = sel.option_label || '—';
        const bgColor = rowIndex % 2 === 0 ? '#ffffff' : '#f7f9fc';
        const isSurvey = sel.is_survey_request;
        const priceDisplay = isSurvey ? '<em style="color:#92400e;">Survey Required</em>' : formatCurrency(sel.price);

        html += `<tr style="background: ${bgColor};">`;
        html += `<td style="padding: 0.65rem 1rem; font-weight: 600; color: #1f3c88; border-bottom: 1px solid #e5e9f2;">${escapeHtml(serviceName)}</td>`;
        html += `<td style="padding: 0.65rem 1rem; color: #374151; border-bottom: 1px solid #e5e9f2; white-space: pre-wrap; max-width: 400px;">${escapeHtml(optionLabel)}</td>`;
        html += `<td style="padding: 0.65rem 1rem; text-align: right; border-bottom: 1px solid #e5e9f2;">${priceDisplay}</td>`;
        html += '</tr>';
        rowIndex++;

        // Also render nested options if present (for multiselect services)
        const nestedOptions = sel.options || [];
        nestedOptions.forEach(opt => {
            const optBg = rowIndex % 2 === 0 ? '#ffffff' : '#f7f9fc';
            const optLabel = opt.label || opt.header || 'Option';
            const optPrice = opt.price != null ? formatCurrency(opt.price) : '—';
            html += `<tr style="background: ${optBg};">`;
            html += `<td style="padding: 0.5rem 1rem 0.5rem 2rem; color: #6b7280; border-bottom: 1px solid #e5e9f2;">↳</td>`;
            html += `<td style="padding: 0.5rem 1rem; color: #374151; border-bottom: 1px solid #e5e9f2;">${escapeHtml(optLabel)}</td>`;
            html += `<td style="padding: 0.5rem 1rem; text-align: right; border-bottom: 1px solid #e5e9f2;">${optPrice}</td>`;
            html += '</tr>';
            rowIndex++;
        });
    });

    // Fallback: if no selections but we have service_request items
    if (!selections.length && items.length) {
        items.forEach(item => {
            const bgColor = rowIndex % 2 === 0 ? '#ffffff' : '#f7f9fc';
            html += `<tr style="background: ${bgColor};">`;
            html += `<td style="padding: 0.65rem 1rem; font-weight: 600; color: #1f3c88; border-bottom: 1px solid #e5e9f2;">Service</td>`;
            html += `<td style="padding: 0.65rem 1rem; color: #374151; border-bottom: 1px solid #e5e9f2; white-space: pre-wrap; max-width: 400px;">${escapeHtml(item.option_label || 'Item')}</td>`;
            html += `<td style="padding: 0.65rem 1rem; text-align: right; border-bottom: 1px solid #e5e9f2;">${formatCurrency(item.price)}</td>`;
            html += '</tr>';
            rowIndex++;
        });
    }

    html += '</tbody>';

    // Totals footer
    html += '<tfoot style="background: #f1f5f9; font-weight: 600;">';
    
    // Show discount if applied
    if (totals.discount_applied) {
        html += `<tr><td colspan="2" style="padding: 0.5rem 1rem; text-align: right; color: #059669;">Bulk Discount (${totals.discount_percent || 0}%)</td>`;
        html += `<td style="padding: 0.5rem 1rem; text-align: right; color: #059669;">-£${parseFloat(totals.discount_amount || 0).toFixed(2)}</td></tr>`;
    }

    // Travel fee if present
    if (totals.travel_fee && parseFloat(totals.travel_fee) > 0) {
        html += `<tr><td colspan="2" style="padding: 0.5rem 1rem; text-align: right; color: #6b7280;">Travel Fee</td>`;
        html += `<td style="padding: 0.5rem 1rem; text-align: right;">${formatCurrency(totals.travel_fee)}</td></tr>`;
    }

    // Final total
    const finalTotal = totals.total_with_travel || totals.amount || serviceRequest.total_price;
    if (finalTotal != null && !totals.is_survey_request) {
        html += `<tr style="font-size: 1.05rem;"><td colspan="2" style="padding: 0.75rem 1rem; text-align: right; border-top: 2px solid #1f3c88;">Total</td>`;
        html += `<td style="padding: 0.75rem 1rem; text-align: right; border-top: 2px solid #1f3c88; color: #1f3c88;">${formatCurrency(finalTotal)}</td></tr>`;
    } else if (totals.is_survey_request || totals.has_custom_pricing) {
        html += `<tr><td colspan="3" style="padding: 0.75rem 1rem; text-align: right; border-top: 2px solid #d97706;">`;
        html += `<span style="color: #92400e; font-style: italic;">Survey/Quote Required</span></td></tr>`;
    }

    html += '</tfoot></table>';

    // Schedule info if available
    const schedule = serviceFlow.schedule || {};
    if (schedule.preferred_date || schedule.preferred_time || schedule.contract_frequency) {
        html += '<div style="padding: 0.75rem 1rem; background: #fef3c7; border-top: 1px solid #fcd34d; font-size: 0.85rem;">';
        html += '<strong style="color: #92400e;">Preferred Schedule:</strong> ';
        if (schedule.preferred_date) html += schedule.preferred_date;
        if (schedule.preferred_time) html += ` at ${schedule.preferred_time}`;
        if (schedule.contract_frequency) {
            const frequencyLabel = String(schedule.contract_frequency)
                .replace(/_/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase());
            html += ` • <strong>Frequency:</strong> ${escapeHtml(frequencyLabel)}`;
        }
        html += '</div>';
    }

    content.innerHTML = html;
}

// Extract customer notes (the Notes: section from the message)
function extractCustomerNotes(detail) {
    const serviceFlow = detail.service_flow || {};
    // First, check if there's a dedicated notes field in service_flow
    if (serviceFlow.notes) {
        return serviceFlow.notes;
    }
    // Fallback: try to extract from message after "Notes:" line
    const message = detail.message || '';
    const notesMatch = message.match(/Notes:\s*(.+)/is);
    if (notesMatch && notesMatch[1]) {
        return notesMatch[1].trim();
    }
    // If it's not a service request, show the full message
    if (!serviceFlow.selections || serviceFlow.selections.length === 0) {
        return message;
    }
    return '';
}

function selectRequestCard(requestId) {
    document.querySelectorAll('.request-card').forEach(card => {
        const id = Number(card.getAttribute('data-request-id'));
        card.classList.toggle('is-selected', requestId && id === Number(requestId));
    });
}

function createRequestCard(entry) {
    const status = (entry.status || 'pending').toLowerCase();
    const statusClass = REQUEST_STATUS_CLASSES[status] || 'status-pill';
    const typeLabel = REQUEST_TYPE_LABELS[(entry.request_type || '').toLowerCase()] || (entry.request_type || '—');
    const name = entry.name ? escapeHtml(entry.name) : '—';
    const statusLabel = REQUEST_STATUS_LABELS[status] || status;
    const messageSource = (entry.message || entry.subject || '').trim().replace(/\s+/g, ' ');
    const messageSnippet = messageSource ? escapeHtml(messageSource) : '—';

    const card = document.createElement('article');
    card.className = 'request-card';
    card.setAttribute('data-request-id', entry.id);

    card.innerHTML = `
        <header class="request-card__header">
            <div class="request-card__identity">
                <p class="request-card__name">${name}</p>
                <span class="request-card__subline" title="${escapeHtml(typeLabel)}">${escapeHtml(typeLabel)}</span>
            </div>
            <span class="${statusClass}">${escapeHtml(statusLabel)}</span>
        </header>
        <p class="request-card__message" title="${messageSnippet}">${messageSnippet || '—'}</p>
        <footer class="request-card__footer">
            <button class="request-card__button" type="button" data-view-request="${entry.id}">View Details</button>
        </footer>
    `;

    return card;
}

function clearRequestBoard() {
    Object.values(requestLists).forEach(list => {
        if (list) {
            list.innerHTML = '';
        }
    });
    Object.values(requestMonthContainers).forEach(container => {
        if (container) {
            container.innerHTML = '';
        }
    });
}

function updateColumnCounts(counts) {
    const maps = [requestColumnCounts, requestSummaryCounts];
    maps.forEach(map => {
        Object.entries(map).forEach(([status, element]) => {
            if (element) {
                element.textContent = counts[status] || 0;
            }
        });
    });
}

function ensureDrawerState(key, defaultValue = false) {
    if (!Object.prototype.hasOwnProperty.call(drawerState, key)) {
        drawerState[key] = defaultValue;
    }
    return drawerState[key];
}

function ensureMonthState(key, defaultValue = false) {
    if (!Object.prototype.hasOwnProperty.call(monthState, key)) {
        monthState[key] = defaultValue;
    }
    return monthState[key];
}

function renderCardList(container, entries, drawerKey, toggleButton) {
    if (!container) {
        return;
    }
    const list = Array.isArray(entries) ? entries : [];
    const expanded = ensureDrawerState(drawerKey, false);
    const limit = expanded ? list.length : Math.min(list.length, 10);
    container.innerHTML = '';
    list.slice(0, limit).forEach(item => {
        container.appendChild(createRequestCard(item));
    });

    if (toggleButton) {
        const remaining = Math.max(list.length - limit, 0);
        toggleButton.hidden = list.length <= 10;
        toggleButton.textContent = expanded ? 'Show Less' : `View More${remaining > 0 ? ` (${remaining})` : ''}`;
        toggleButton.setAttribute('aria-expanded', expanded);
    }
}

function renderSimpleCategory(status, entries) {
    const listEl = requestLists[status];
    const drawerEl = requestDrawers[status];
    const toggleBtn = requestDrawerToggles[status];
    const emptyEl = requestColumnEmpties[status];
    const list = Array.isArray(entries) ? entries : [];
    const total = list.length;

    if (drawerEl) {
        drawerEl.hidden = total === 0;
    }
    if (emptyEl) {
        emptyEl.hidden = total > 0;
    }

    if (listEl) {
        renderCardList(listEl, list, status, toggleBtn || null);
    }

    return total;
}

function renderMonthlyCategory(status, groups) {
    const container = requestMonthContainers[status];
    const emptyEl = requestColumnEmpties[status];
    const list = Array.isArray(groups) ? groups : [];
    let total = 0;

    if (container) {
        container.innerHTML = '';
    }

    list.forEach((group, index) => {
        const items = Array.isArray(group?.items) ? group.items : [];
        total += items.length;
        if (!container) {
            return;
        }

        const rawKey = group?.key || group?.month || `group-${index}`;
        const normalizedKey = `${status}-${String(rawKey).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
        const label = escapeHtml(group?.label || String(rawKey));
        const isExpanded = ensureMonthState(normalizedKey, index === 0);
        const section = document.createElement('section');
        section.className = 'request-month-group';
        if (isExpanded) {
            section.classList.add('is-expanded');
        }

        section.innerHTML = `
            <button class="request-month-group__header" type="button" data-month-toggle="${normalizedKey}" aria-expanded="${isExpanded}">
                <span class="request-month-group__label">${label}</span>
                <span class="request-month-group__meta">
                    <span class="request-month-group__count">${items.length}</span>
                    <span class="request-month-group__chevron" aria-hidden="true"></span>
                </span>
            </button>
            <div class="request-month-group__body"${isExpanded ? '' : ' hidden'}>
                <div class="request-drawer" data-month="${normalizedKey}">
                    <div class="request-drawer__content" id="requests-list-${normalizedKey}"></div>
                    <button class="request-drawer__toggle" type="button" data-drawer-toggle="${normalizedKey}" aria-expanded="${ensureDrawerState(normalizedKey, false)}" hidden>View More</button>
                </div>
            </div>
        `;

        const body = section.querySelector('.request-month-group__body');
        if (body) {
            body.hidden = !isExpanded;
        }
        const content = section.querySelector('.request-drawer__content');
        const toggleBtn = section.querySelector('.request-drawer__toggle');
        renderCardList(content, items, normalizedKey, toggleBtn);

        container.appendChild(section);
    });

    if (emptyEl) {
        emptyEl.hidden = total > 0;
    }

    return total;
}

if (requestBoard) {
    requestBoard.addEventListener('click', event => {
        const drawerToggle = event.target.closest('[data-drawer-toggle]');
        if (drawerToggle) {
            const key = drawerToggle.getAttribute('data-drawer-toggle');
            drawerState[key] = !ensureDrawerState(key, false);
            renderRequestBoard(requestCache);
            return;
        }

        const monthToggle = event.target.closest('[data-month-toggle]');
        if (monthToggle) {
            const key = monthToggle.getAttribute('data-month-toggle');
            monthState[key] = !ensureMonthState(key, false);
            renderRequestBoard(requestCache);
        }
    });
}

function formatDateShort(value) {
    if (!value) {
        return '—';
    }
    const dateInstance = new Date(value);
    if (Number.isNaN(dateInstance.getTime())) {
        return String(value);
    }
    return dateInstance.toLocaleDateString();
}

function getStatusBadgeClass(status) {
    const normalizedStatus = (status || 'pending').toLowerCase();
    return `status-badge status-badge--${normalizedStatus}`;
}

function getPaymentBadgeClass(paymentBadge) {
    const normalized = (paymentBadge || 'na').toLowerCase();
    return `payment-badge payment-badge--${normalized}`;
}

function formatAmountDue(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return '—';
    }
    return `£${amount.toFixed(2)}`;
}

function createRequestTableRow(entry) {
    const status = (entry.status || 'pending').toLowerCase();
    const statusLabel = REQUEST_STATUS_LABELS[status] || status;
    const typeLabel = REQUEST_TYPE_LABELS[(entry.request_type || '').toLowerCase()] || (entry.request_type || '—');
    const name = entry.name ? escapeHtml(entry.name) : '—';
    const email = entry.email ? escapeHtml(entry.email) : '';
    const serviceOrPosition = entry.service_name || entry.job_position || '—';
    const dateDisplay = formatDateShort(entry.created_at);
    const amountNumber = Number(entry.amount_due);
    const isPriced = Number.isFinite(amountNumber) && amountNumber > 0;
    const isServiceRequest = (entry.request_type || '').toLowerCase() === 'service';
    // An unpriced service request is waiting on a quote; jobs/general enquiries have no amount
    const amountDue = isPriced ? formatAmountDue(amountNumber) : (isServiceRequest ? 'Quote needed' : '—');
    const contractTag = entry.is_contract
        ? `<span class="contract-tag" data-contract="1">Contract${entry.contract_frequency ? ' · ' + escapeHtml(entry.contract_frequency) : ''}</span>`
        : '';

    // Email sent badges
    const adminEmailBadge = entry.email_sent_admin
        ? `<span title="Admin notified" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#16a34a;margin-left:3px;" ></span>`
        : `<span title="Admin not notified" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#d1d5db;margin-left:3px;"></span>`;
    const userEmailBadge = entry.email_sent_user
        ? `<span title="Customer notified" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#2563eb;margin-left:3px;"></span>`
        : `<span title="Customer not notified" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#fbbf24;margin-left:3px;"></span>`;

    // Survey badge
    const surveyTag = status === 'survey_needed'
        ? `<span style="display:inline-block;background:#fef3c7;color:#d97706;border:1px solid #fcd34d;border-radius:0.3rem;font-size:0.68rem;font-weight:700;padding:1px 5px;margin-left:4px;vertical-align:middle;">SURVEY</span>`
        : '';

    // Paid badge
    const paidTag = entry.is_paid
        ? `<span style="display:inline-block;background:#dcfce7;color:#16a34a;border:1px solid #86efac;border-radius:0.3rem;font-size:0.68rem;font-weight:700;padding:1px 5px;margin-left:4px;vertical-align:middle;">PAID</span>`
        : '';

    // Quick action buttons based on status
    let quickBtns = '';
    if (status === 'pending' || status === 'survey_needed') {
        quickBtns += `<button class="row-action-btn row-action-btn--confirm" type="button" onclick="event.stopPropagation(); quickStatusChange(${entry.id}, 'in_progress')" title="Mark In Progress">Start</button>`;
    }
    if (status === 'in_progress') {
        quickBtns += `<button class="row-action-btn row-action-btn--complete" type="button" onclick="event.stopPropagation(); quickStatusChange(${entry.id}, 'completed')" title="Mark Complete">Complete</button>`;
    }
    // Quick mark paid button for unpaid in-person
    if (isPriced && !entry.is_paid && entry.payment_type !== 'stripe') {
        quickBtns += `<button class="row-action-btn" type="button" style="background:#dcfce7;color:#166534;border-color:#86efac;" onclick="event.stopPropagation(); quickMarkPaid(${entry.id})" title="Mark as Paid">Mark paid</button>`;
    }

    return `
        <tr data-request-id="${entry.id}" data-status="${status}" data-name="${name.toLowerCase()}" data-email="${email.toLowerCase()}" data-type="${(entry.request_type || '').toLowerCase()}">
            <td onclick="event.stopPropagation()"><input type="checkbox" class="bulk-select-cb" data-request-id="${entry.id}" style="accent-color:#2563eb;cursor:pointer;"></td>
            <td class="text-muted" style="white-space:nowrap;">${dateDisplay}</td>
            <td>
                <div class="client-name">${name}${surveyTag}${paidTag}</div>
                ${email ? `<div class="text-muted" style="font-size:0.78rem;">${email} ${adminEmailBadge}${userEmailBadge}</div>` : ''}
            </td>
            <td class="text-muted">${escapeHtml(serviceOrPosition)}<br><span style="font-size:0.75rem; color:#9ca3af;">${escapeHtml(typeLabel)}${contractTag}</span></td>
            <td><span class="${getStatusBadgeClass(status)}">${escapeHtml(statusLabel)}</span></td>
            <td class="text-muted" style="font-weight:${isPriced ? 600 : 500}; white-space:nowrap;${isPriced ? '' : ' color:#b45309;'}">${escapeHtml(amountDue)}</td>
            <td style="text-align: right;">
                <div class="row-actions">
                    ${quickBtns}
                    <button class="row-action-btn row-action-btn--view" type="button" data-view-request="${entry.id}">View</button>
                </div>
            </td>
        </tr>
    `;
}

// Active status filter for the overview cards
let activeStatusFilter = null;

function setStatusFilter(status, clickedEl) {
    const overview = document.getElementById('request-status-overview');
    if (!overview) return;
    const allCards = overview.querySelectorAll('.request-overview__item');

    if (activeStatusFilter === status) {
        // Deselect
        activeStatusFilter = null;
        allCards.forEach(c => c.classList.remove('active-filter'));
    } else {
        activeStatusFilter = status;
        allCards.forEach(c => c.classList.remove('active-filter'));
        if (clickedEl) clickedEl.classList.add('active-filter');
    }
    filterRequestsTable();
}

function filterRequestsTable() {
    const searchVal = (document.getElementById('requests-search')?.value || '').toLowerCase().trim();
    const typeVal = (document.getElementById('request-type-filter')?.value || '').toLowerCase();
    const rows = document.querySelectorAll('#requests-table-body tr[data-request-id]');
    let visible = 0;
    rows.forEach(row => {
        const rowStatus = (row.dataset.status || '');
        const rowName = (row.dataset.name || '');
        const rowEmail = (row.dataset.email || '');
        const rowType = (row.dataset.type || '');
        const refText = row.textContent.toLowerCase();

        const statusMatch = !activeStatusFilter || rowStatus === activeStatusFilter;
        const typeMatch = !typeVal || (typeVal === 'contract' ? Boolean(row.querySelector('[data-contract]')) : rowType === typeVal);
        const searchMatch = !searchVal || rowName.includes(searchVal) || rowEmail.includes(searchVal) || refText.includes(searchVal);

        if (statusMatch && typeMatch && searchMatch) {
            row.style.display = '';
            visible++;
        } else {
            row.style.display = 'none';
        }
    });
    const countLabel = document.getElementById('requests-count-label');
    if (countLabel) countLabel.textContent = `${visible} shown`;
}

function clearRequestFilters() {
    const searchEl = document.getElementById('requests-search');
    const typeEl = document.getElementById('request-type-filter');
    if (searchEl) searchEl.value = '';
    if (typeEl) typeEl.value = '';
    activeStatusFilter = null;
    const overview = document.getElementById('request-status-overview');
    if (overview) overview.querySelectorAll('.request-overview__item').forEach(c => c.classList.remove('active-filter'));
    filterRequestsTable();
}

function quickStatusChange(requestId, newStatus) {
    updateRequestStatusInline(requestId, newStatus, null, null);
}

async function quickMarkPaid(requestId) {
    try {
        const res = await fetch(`/admin/api/requests/${requestId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_paid: true })
        });
        if (!res.ok) throw new Error('Failed to mark as paid');
        showToast('Marked as paid.', 'success', 1800);
        loadRequests();
    } catch (e) {
        showToast(e.message || 'Failed to mark as paid.', 'error');
    }
}

async function bulkMarkPaid() {
    const checked = Array.from(document.querySelectorAll('.bulk-select-cb:checked'));
    if (!checked.length) { showToast('Select at least one request.', 'info'); return; }
    const ids = checked.map(cb => Number(cb.dataset.requestId));
    let done = 0;
    for (const id of ids) {
        try {
            const res = await fetch(`/admin/api/requests/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_paid: true })
            });
            if (res.ok) done++;
        } catch (_) {}
    }
    showToast(`${done} of ${ids.length} marked as paid.`, done === ids.length ? 'success' : 'info', 2400);
    loadRequests();
}

function toggleAllBulkSelect(masterCb) {
    document.querySelectorAll('.bulk-select-cb').forEach(cb => { cb.checked = masterCb.checked; });
}

function switchModalTab(tabName, btn) {
    document.querySelectorAll('.modal-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.modal-tab-panel').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    const panel = document.getElementById('modal-tab-' + tabName);
    if (panel) panel.classList.add('active');
}

function renderRequestTable(groups = {}) {
    if (!requestTableBody) {
        return;
    }

    // Collect all requests from different groups
    const allRequests = [];
    const draftList = Array.isArray(groups.draft) ? groups.draft : [];
    
    // Survey needed
    const surveyList = Array.isArray(groups.survey_needed) ? groups.survey_needed : [];
    surveyList.forEach(item => allRequests.push(item));

    // Pending
    const pendingList = Array.isArray(groups.pending) ? groups.pending : [];
    pendingList.forEach(item => allRequests.push(item));

    // In Progress
    const inProgressList = Array.isArray(groups.in_progress) ? groups.in_progress : [];
    inProgressList.forEach(item => allRequests.push(item));

    // Completed (flatten monthly groups)
    const completedGroups = Array.isArray(groups.completed_by_month) ? groups.completed_by_month : [];
    completedGroups.forEach(group => {
        const items = Array.isArray(group?.items) ? group.items : [];
        items.forEach(item => allRequests.push(item));
    });

    // Cancelled (flatten monthly groups)
    const cancelledGroups = Array.isArray(groups.cancelled_by_month) ? groups.cancelled_by_month : [];
    cancelledGroups.forEach(group => {
        const items = Array.isArray(group?.items) ? group.items : [];
        items.forEach(item => allRequests.push(item));
    });

    // Sort by date descending
    allRequests.sort((a, b) => {
        const dateA = new Date(a.created_at || 0);
        const dateB = new Date(b.created_at || 0);
        return dateB - dateA;
    });
    draftList.sort((a, b) => {
        const dateA = new Date(a.created_at || 0);
        const dateB = new Date(b.created_at || 0);
        return dateB - dateA;
    });

    // Client-side contract filter
    const activeTypeFilter = (requestTypeFilter && requestTypeFilter.value) || '';
    const displayRequests = activeTypeFilter === 'contract'
        ? allRequests.filter(r => r.is_contract)
        : allRequests;

    // Build table HTML
    if (displayRequests.length === 0) {
        requestTableBody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; padding: 2rem; color: #6b7280;">No requests found.</td>
            </tr>
        `;
    } else {
        requestTableBody.innerHTML = displayRequests.map(createRequestTableRow).join('');
    }

    if (requestDraftTableBody) {
        if (draftList.length === 0) {
            requestDraftTableBody.innerHTML = '';
        } else {
            requestDraftTableBody.innerHTML = draftList.map(createRequestTableRow).join('');
        }
    }
    if (requestDraftEmptyState) {
        requestDraftEmptyState.hidden = draftList.length > 0;
    }

    // Update summary counts
    const counts = {
        draft: draftList.length,
        survey_needed: surveyList.length,
        pending: pendingList.length,
        in_progress: inProgressList.length,
        completed: completedGroups.reduce((sum, group) => sum + (group?.items?.length || 0), 0),
        cancelled: cancelledGroups.reduce((sum, group) => sum + (group?.items?.length || 0), 0)
    };

    // Apply server-side counts if available
    if (groups.summary_counts) {
        Object.entries(groups.summary_counts).forEach(([key, value]) => {
            if (typeof value === 'number') {
                counts[key] = value;
            }
        });
    }

    // Update summary display
    Object.entries(requestSummaryCounts).forEach(([status, element]) => {
        if (element) {
            element.textContent = counts[status] || 0;
        }
    });

    // Update header stat chips
    const chipPending = document.getElementById('req-chip-pending');
    const chipUnpaid = document.getElementById('req-chip-unpaid');
    const chipToday = document.getElementById('req-chip-today');
    if (chipPending) chipPending.textContent = (counts.pending || 0) + (counts.survey_needed || 0);
    if (chipUnpaid) {
        const unpaidCount = allRequests.filter(r => !r.is_paid && r.payment_type !== 'stripe' && r.status !== 'draft' && r.status !== 'cancelled').length;
        chipUnpaid.textContent = unpaidCount;
    }
    if (chipToday) {
        const todayStr = new Date().toISOString().slice(0, 10);
        const todayCount = allRequests.filter(r => r.created_at && r.created_at.slice(0, 10) === todayStr).length;
        chipToday.textContent = todayCount;
    }

    // Toggle empty state
    const total = allRequests.length;
    if (requestEmptyState) {
        requestEmptyState.hidden = total !== 0;
    }

    // Bind click events for table rows
    bindRequestTableEvents();

    // Re-apply active filters after re-render
    filterRequestsTable();
}

function bindRequestTableEvents() {
    document.querySelectorAll('#requests-table-body [data-view-request]').forEach(button => {
        button.addEventListener('click', event => {
            const requestId = Number(button.getAttribute('data-view-request'));
            if (!Number.isNaN(requestId)) {
                event.stopPropagation();
                showRequestDetail(requestId);
            }
        });
    });

    document.querySelectorAll('#requests-draft-table-body [data-view-request]').forEach(button => {
        button.addEventListener('click', event => {
            const requestId = Number(button.getAttribute('data-view-request'));
            if (!Number.isNaN(requestId)) {
                event.stopPropagation();
                showRequestDetail(requestId);
            }
        });
    });

    document.querySelectorAll('#requests-table-body tr[data-request-id]').forEach(row => {
        row.addEventListener('click', event => {
            if (event.target.closest('[data-view-request]')) {
                return;
            }
            const requestId = Number(row.getAttribute('data-request-id'));
            if (!Number.isNaN(requestId)) {
                showRequestDetail(requestId);
            }
        });
        row.style.cursor = 'pointer';
    });

    document.querySelectorAll('#requests-draft-table-body tr[data-request-id]').forEach(row => {
        row.addEventListener('click', event => {
            if (event.target.closest('[data-view-request]')) {
                return;
            }
            const requestId = Number(row.getAttribute('data-request-id'));
            if (!Number.isNaN(requestId)) {
                showRequestDetail(requestId);
            }
        });
        row.style.cursor = 'pointer';
    });
}

// Alias for compatibility
function renderRequestBoard(groups = {}) {
    renderRequestTable(groups);
}


async function loadRequests(showToastOnSuccess = false) {
    if (!requestTableBody && !requestBoard) {
        return;
    }

    const params = new URLSearchParams();
    const typeValue = (requestTypeFilter && requestTypeFilter.value) || '';

    // 'contract' is a frontend-only filter — fetch all services then filter client-side
    if (typeValue && typeValue !== 'contract') {
        params.set('request_type', typeValue);
    } else if (!typeValue) {
        // fetch all
    }
    params.set('limit', '200');

    const baseUrl = '/admin/api/requests/grouped';
    const url = params.toString() ? `${baseUrl}?${params.toString()}` : baseUrl;

    try {
        const res = await fetch(url);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to load requests.');
        }
        const data = await res.json();
        requestCache = (data && typeof data === 'object') ? data : {};
        renderRequestTable(requestCache);
        if (showToastOnSuccess) {
            showToast('Requests list refreshed.', 'success', 2200);
        }
    } catch (error) {
        console.error(error);
        showToast('Failed to load requests.', 'error');
    }
}

async function updateRequestStatusInline(requestId, newStatus, previousStatus, selectElement) {
    if (!requestId || !newStatus) {
        if (selectElement) {
            selectElement.value = previousStatus;
        }
        return;
    }

    if (!REQUEST_STATUS_ORDER.includes(newStatus)) {
        if (selectElement) {
            selectElement.value = previousStatus;
        }
        showToast('Invalid status selection.', 'error');
        return;
    }

    if (newStatus === previousStatus) {
        return;
    }

    try {
        const res = await fetch(`/admin/api/requests/${requestId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to update request.');
        }
        const detail = await res.json();
        if (selectElement) {
            selectElement.dataset.previousValue = detail.status || newStatus;
            selectElement.value = (detail.status || newStatus);
        }

        const notification = detail && detail.status_notification ? detail.status_notification : null;
        const normalizedStatus = (detail.status || newStatus).toLowerCase();
        const statusLabel = REQUEST_STATUS_LABELS[normalizedStatus] || (detail.status_label || newStatus);
        let toastMessage = `Status updated to ${statusLabel}.`;
        let toastType = 'success';

        if (detail && detail.status_changed) {
            const adminSent = notification && typeof notification.admin_sent !== 'undefined' ? notification.admin_sent : false;
            const userSent = notification && typeof notification.user_sent !== 'undefined' ? notification.user_sent : false;

            if (adminSent && userSent) {
                toastMessage = `Status updated to ${statusLabel}. Notifications sent.`;
            } else if (adminSent || userSent) {
                toastMessage = `Status updated to ${statusLabel}. One notification failed to send.`;
                toastType = 'info';
            } else {
                toastMessage = `Status updated to ${statusLabel}, but notifications failed to send.`;
                toastType = 'error';
            }
        } else {
            toastMessage = `Status already ${statusLabel}.`;
            toastType = 'info';
        }

        if (activeRequestId === requestId) {
            applyRequestDetail(detail);
        }

        loadRequests();
        showToast(toastMessage, toastType, 2200);
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to update request.', 'error');
        if (selectElement) {
            selectElement.value = previousStatus;
            selectElement.dataset.previousValue = previousStatus;
        }
    }
}

function applyRequestDetail(detail) {
    if (!detail || !requestDetailModal) {
        return;
    }

    const id = detail.id;
    activeRequestId = id;
    selectRequestCard(id);

    const getEl = id => document.getElementById(id);
    (getEl('request-detail-id') || {}).textContent = detail.id || '—';
    (getEl('request-detail-reference') || {}).textContent = detail.ref_id || '—';
    (getEl('request-detail-type') || {}).textContent = REQUEST_TYPE_LABELS[(detail.request_type || '').toLowerCase()] || (detail.request_type || '—');
    const statusLabel = REQUEST_STATUS_LABELS[(detail.status || '').toLowerCase()] || (detail.status_label || (detail.status || 'Pending'));
    (getEl('request-detail-status') || {}).textContent = statusLabel;
    (getEl('request-detail-name') || {}).textContent = detail.name || '—';
    (getEl('request-detail-email') || {}).textContent = detail.email || '—';
    (getEl('request-detail-phone') || {}).textContent = detail.phone || '—';
    (getEl('request-detail-service') || {}).textContent = detail.service_name || '—';
    (getEl('request-detail-position') || {}).textContent = detail.job_position || '—';
    (getEl('request-detail-subject') || {}).textContent = detail.subject || '—';
    (getEl('request-detail-context') || {}).textContent = detail.context_page || '—';
    (getEl('request-detail-source') || {}).textContent = detail.source || '—';
    (getEl('request-detail-created') || {}).textContent = formatDateTime(detail.created_at);
    (getEl('request-detail-updated') || {}).textContent = formatDateTime(detail.updated_at);

    // Render Order Summary for service requests
    renderOrderSummary(detail);

    // Extract customer notes from raw message (after order details)
    const messageEl = getEl('request-detail-message');
    if (messageEl) {
        const customerNotes = extractCustomerNotes(detail);
        messageEl.textContent = customerNotes || '—';
    }

    if (requestStatusUpdate) {
        const normalizedStatus = (detail.status || 'pending').toLowerCase();
        requestStatusUpdate.value = normalizedStatus;
        requestStatusUpdate.dataset.requestId = id;
        requestStatusUpdate.dataset.previousValue = normalizedStatus;
        requestStatusUpdate.disabled = false;
    }
    if (requestDetailNotes) {
        requestDetailNotes.value = detail.admin_notes || '';
    }

    const adminEmailStatus = detail.email_sent_admin ? 'Sent' : 'Not sent yet';
    const userEmailStatus = detail.email ? (detail.email_sent_user ? 'Sent' : 'Pending') : 'No recipient';
    (getEl('request-detail-email-admin') || {}).textContent = adminEmailStatus;
    (getEl('request-detail-email-user') || {}).textContent = userEmailStatus;
    (getEl('request-detail-payment-status') || {}).textContent = detail.payment_status_label || '—';
    (getEl('request-detail-amount-due') || {}).textContent = formatAmountDue(detail.amount_due);

    // Populate is_paid checkbox
    const isPaidCb = getEl('request-detail-is-paid');
    if (isPaidCb) isPaidCb.checked = Boolean(detail.is_paid);

    // Populate payment type selector
    const ptSelect = getEl('request-detail-payment-type');
    if (ptSelect) {
        const pt = (detail.payment_type || 'in_person').toLowerCase();
        const opt = ptSelect.querySelector(`option[value="${pt}"]`);
        if (opt) ptSelect.value = pt;
        else ptSelect.value = 'in_person';
    }

    // Populate total cost field
    const tcInput = getEl('request-detail-total-cost');
    if (tcInput) tcInput.value = detail.amount_due != null && detail.amount_due !== '—' ? Number(detail.amount_due).toFixed(2) : '';

    const travel = detail.travel || {};
    const travelFee = typeof travel.travel_fee === 'number' ? `£${Number(travel.travel_fee).toFixed(2)}` : '—';
    const travelDistance = typeof travel.distance_miles === 'number' ? `${travel.distance_miles} mi` : '—';
    const travelTime = typeof travel.travel_time_minutes === 'number' ? `${travel.travel_time_minutes} mins` : '—';
    const baseLabel = travel.base_name || travel.base_postcode || '—';
    (getEl('request-detail-travel-fee') || {}).textContent = travelFee;
    (getEl('request-detail-distance') || {}).textContent = travelDistance;
    (getEl('request-detail-travel-time') || {}).textContent = travelTime;
    (getEl('request-detail-base') || {}).textContent = baseLabel;

    // Populate Service Location section
    const serviceFlow = detail.service_flow || {};
    const customer = serviceFlow.customer || {};
    const locationSection = getEl('service-location-section');
    const addressEl = getEl('request-detail-address');
    const postcodeEl = getEl('request-detail-postcode');
    const mapContainer = getEl('request-detail-map-container');
    const mapLink = getEl('request-detail-map-link');

    const customerAddress = customer.address || '';
    const customerPostcode = travel.customer_postcode || '';
    const customerLat = travel.customer_lat;
    const customerLng = travel.customer_lng;

    if (customerAddress || customerPostcode || (customerLat && customerLng)) {
        if (locationSection) locationSection.style.display = 'block';
        if (addressEl) addressEl.textContent = customerAddress || '—';
        if (postcodeEl) postcodeEl.textContent = customerPostcode || '—';
        
        // Show map link if coordinates available
        if (customerLat && customerLng && mapContainer && mapLink) {
            mapContainer.style.display = 'block';
            mapLink.href = `https://www.google.com/maps/search/?api=1&query=${customerLat},${customerLng}`;
        } else if (customerAddress && mapContainer && mapLink) {
            // Fallback: use address for map search
            mapContainer.style.display = 'block';
            mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(customerAddress)}`;
        } else if (mapContainer) {
            mapContainer.style.display = 'none';
        }
    } else if (locationSection) {
        locationSection.style.display = 'none';
    }
    // Populate Total Cost from service_request
    const serviceRequest = detail.service_request || {};
    const totalCostInput = getEl('request-detail-total-cost');
    const priceHint = getEl('request-detail-price-hint');
    if (totalCostInput) {
        const totalPrice = serviceRequest.total_price;
        totalCostInput.value = (typeof totalPrice === 'number' && totalPrice > 0) ? totalPrice.toFixed(2) : '';
        totalCostInput.dataset.originalValue = totalCostInput.value;
    }
    if (priceHint) {
        const normalizedStatus = (detail.status || '').toLowerCase();
        if (normalizedStatus === 'survey_needed') {
            priceHint.textContent = 'Survey request – enter quote after survey completion';
        } else if (!serviceRequest.total_price || serviceRequest.total_price <= 0) {
            priceHint.textContent = 'No price set';
        } else {
            priceHint.textContent = '';
        }
    }

    const attachments = Array.isArray(detail.attachments) ? detail.attachments : [];
    const attachmentsList = getEl('request-detail-attachments');
    if (attachmentsList) {
        if (!attachments.length) {
            attachmentsList.innerHTML = '<div>None</div>';
        } else {
            attachmentsList.innerHTML = attachments.map(file => {
                const filename = file.original_filename || file.filename || 'Document';
                const size = formatFileSize(file.file_size_bytes);
                const sizeLabel = size ? ` <span style="color:#6b7280;">(${escapeHtml(size)})</span>` : '';
                const viewUrl = `/admin/api/requests/${id}/files/${file.id}?download=0`;
                const downloadUrl = `/admin/api/requests/${id}/files/${file.id}/download`;
                return `
                    <div class="attachment-item">
                        <div><strong>${escapeHtml(filename)}</strong>${sizeLabel}</div>
                        <div class="attachment-actions">
                            <a href="${viewUrl}" target="_blank" rel="noopener">View</a>
                            <a href="${downloadUrl}" target="_blank" rel="noopener" download>Download</a>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    requestDetailModal.classList.add('open');
    requestDetailModal.scrollTop = 0;
    lockBodyScroll();
}

async function showRequestDetail(requestId) {
    if (!requestId) {
        return;
    }
    try {
        const res = await fetch(`/admin/api/requests/${requestId}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to load request details.');
        }
        const detail = await res.json();
        applyRequestDetail(detail);
    } catch (error) {
        console.error(error);
        showToast('Failed to load request detail.', 'error');
    }
}

function clearRequestDetail() {
    if (requestDetailModal) {
        closeModal('request-detail-modal');
    }
    if (requestDetailNotes) {
        requestDetailNotes.value = '';
    }
    if (requestStatusUpdate) {
        requestStatusUpdate.value = 'pending';
        requestStatusUpdate.disabled = false;
        delete requestStatusUpdate.dataset.requestId;
        delete requestStatusUpdate.dataset.previousValue;
    }
    const totalCostInput = document.getElementById('request-detail-total-cost');
    if (totalCostInput) {
        totalCostInput.value = '';
        delete totalCostInput.dataset.originalValue;
    }
    const priceHint = document.getElementById('request-detail-price-hint');
    if (priceHint) {
        priceHint.textContent = '';
    }
    activeRequestId = null;
    selectRequestCard(null);
}

async function saveRequestStatus() {
    if (!activeRequestId) {
        showToast('Select a request first.', 'info');
        return;
    }

    const totalCostInput = document.getElementById('request-detail-total-cost');
    const totalCostValue = totalCostInput ? parseFloat(totalCostInput.value) : null;
    const isPaidInput = document.getElementById('request-detail-is-paid');
    const paymentTypeInput = document.getElementById('request-detail-payment-type');

    const payload = {
        status: requestStatusUpdate ? requestStatusUpdate.value : undefined,
        admin_notes: requestDetailNotes ? requestDetailNotes.value : undefined,
        total_cost: (!isNaN(totalCostValue) && totalCostValue >= 0) ? totalCostValue : null,
        is_paid: isPaidInput ? isPaidInput.checked : undefined,
        payment_type: paymentTypeInput ? paymentTypeInput.value : undefined
    };

    try {
        const res = await fetch(`/admin/api/requests/${activeRequestId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to update request.');
        }
        const detail = await res.json();
        applyRequestDetail(detail);
        const notification = detail && detail.status_notification ? detail.status_notification : null;
        const quoteNotification = detail && detail.quote_ready_notification ? detail.quote_ready_notification : null;
        let toastMessage = 'Request updated.';
        let toastType = 'success';

        // Check if this was a quote ready scenario
        if (quoteNotification) {
            const userSent = quoteNotification.user_sent || false;
            if (userSent) {
                toastMessage = 'Quote sent to customer!';
                toastType = 'success';
            } else {
                toastMessage = 'Quote saved, but email failed to send.';
                toastType = 'error';
            }
        } else if (detail && detail.status_changed) {
            const adminSent = notification && typeof notification.admin_sent !== 'undefined' ? notification.admin_sent : false;
            const userSent = notification && typeof notification.user_sent !== 'undefined' ? notification.user_sent : false;

            if (adminSent && userSent) {
                toastMessage = 'Status updated and notifications sent.';
            } else if (adminSent || userSent) {
                toastMessage = 'Status updated. One notification failed to send.';
                toastType = 'info';
            } else {
                toastMessage = 'Status updated, but notifications failed to send.';
                toastType = 'error';
            }
        } else if (detail && detail.total_cost_updated) {
            toastMessage = 'Price updated successfully.';
        }

        showToast(toastMessage, toastType, 2400);
        loadRequests();
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to update request.', 'error');
    }
}

async function loadEmailSettings(showToastOnSuccess = false) {
    if (!emailSettingsForm) {
        return;
    }

    try {
        const res = await fetch('/admin/api/email-settings');
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to load email settings.');
        }
        const data = await res.json();
        applyEmailSettingsToForm(data);
        if (showToastOnSuccess) {
            showToast('Email settings refreshed.', 'success', 2000);
        }
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to load email settings.', 'error');
    }
}

function applyEmailSettingsToForm(settings) {
    if (!emailSettingsForm || !settings) {
        return;
    }

    const setValue = name => value => {
        const field = emailSettingsForm.elements.namedItem(name);
        if (field) {
            field.value = value ?? '';
        }
    };
    const setChecked = name => value => {
        const field = emailSettingsForm.elements.namedItem(name);
        if (field && 'checked' in field) {
            field.checked = Boolean(value);
        }
    };

    setValue('sender_name')(settings.sender_name || '');
    setValue('sender_email')(settings.sender_email || '');
    const recipients = settings.admin_recipients || (Array.isArray(settings.admin_recipient_list) ? settings.admin_recipient_list.join(', ') : '');
    setValue('admin_recipients')(recipients);
    setValue('reply_to')(settings.reply_to || '');
    
    // Email provider
    setValue('email_provider')(settings.email_provider || 'smtp');
    
    // SMTP settings
    setValue('smtp_host')(settings.smtp_host || '');
    setValue('smtp_port')(settings.smtp_port || '');
    setValue('smtp_username')(settings.smtp_username || '');
    setValue('smtp_password')('');
    
    // Resend settings
    setValue('resend_api_key')('');

    const tlsEnabled = String(settings.use_tls).toLowerCase() === 'true' || Number(settings.use_tls) === 1;
    const sslEnabled = String(settings.use_ssl).toLowerCase() === 'true' || Number(settings.use_ssl) === 1;
    const isActive = String(settings.is_active).toLowerCase() === 'true' || Number(settings.is_active) === 1;

    setChecked('use_tls')(tlsEnabled);
    setChecked('use_ssl')(sslEnabled);
    setChecked('is_active')(isActive);
    
    // Toggle provider fields visibility
    toggleEmailProviderFields();
}

function toggleEmailProviderFields() {
    const provider = document.getElementById('email-provider')?.value || 'smtp';
    const smtpGroup = document.getElementById('smtp-settings-group');
    const resendGroup = document.getElementById('resend-settings-group');
    
    if (provider === 'resend') {
        if (smtpGroup) smtpGroup.style.display = 'none';
        if (resendGroup) resendGroup.style.display = 'block';
    } else {
        if (smtpGroup) smtpGroup.style.display = 'block';
        if (resendGroup) resendGroup.style.display = 'none';
    }
}

function updatePrebookDiscountPreview() {
    if (!paymentPrebookDiscountPreview) {
        return;
    }
    const isEnabled = Boolean(paymentPrebookDiscountEnabledInput && paymentPrebookDiscountEnabledInput.checked);
    const rawPercent = Number(paymentPrebookDiscountPercentInput?.value);
    const percent = Number.isFinite(rawPercent) ? Math.max(0, Math.min(100, rawPercent)) : 0;
    const percentLabel = Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/\.00$/, '');

    if (isEnabled && percent > 0) {
        paymentPrebookDiscountPreview.textContent = `Customer checkout text: “Pre-book & Save (${percentLabel}% off)”`;
    } else {
        paymentPrebookDiscountPreview.textContent = 'Customer checkout text: “Pre-book & Pay Now” (discount disabled)';
    }
}

function applyPaymentSettingsToForm(settings = {}) {
    if (!paymentSettingsForm) {
        return;
    }
    if (paymentRequirePaymentInput) paymentRequirePaymentInput.checked = Boolean(settings.require_payment);
    if (paymentCurrencyInput) paymentCurrencyInput.value = settings.currency || 'gbp';
    if (paymentSuccessUrlInput) paymentSuccessUrlInput.value = settings.success_url || '';
    if (paymentCancelUrlInput) paymentCancelUrlInput.value = settings.cancel_url || '';
    if (paymentPrebookDiscountEnabledInput) paymentPrebookDiscountEnabledInput.checked = settings.prebook_discount_enabled !== false;
    if (paymentPrebookDiscountPercentInput) {
        const value = Number(settings.prebook_discount_percent);
        paymentPrebookDiscountPercentInput.value = Number.isFinite(value) ? value : 10;
    }
    updatePrebookDiscountPreview();
    if (paymentEnvStatus) {
        const stripeDetected = Boolean(settings.stripe_key_detected);
        const stripeValid = Boolean(settings.stripe_secret_key_valid);
        const webhookDetected = Boolean(settings.webhook_secret_detected);
        const webhookValid = Boolean(settings.webhook_configured);
        const publishableValid = Boolean(settings.publishable_key_configured);

        const stripeStatus = !stripeDetected
            ? 'Stripe secret key missing '
            : (stripeValid ? 'Stripe secret key valid ' : 'Stripe secret key invalid format (must start with sk_)');
        const webhookStatus = !webhookDetected
            ? 'Webhook secret missing '
            : (webhookValid ? 'Webhook secret valid ' : 'Webhook secret invalid format (must start with whsec_)');
        const publishableStatus = publishableValid
            ? 'Publishable key valid '
            : 'Publishable key missing/invalid (must start with pk_)';

        paymentEnvStatus.textContent = `${stripeStatus} • ${webhookStatus} • ${publishableStatus}. Keys are managed in environment variables.`;
    }
}

if (paymentPrebookDiscountEnabledInput) {
    paymentPrebookDiscountEnabledInput.addEventListener('change', updatePrebookDiscountPreview);
}
if (paymentPrebookDiscountPercentInput) {
    paymentPrebookDiscountPercentInput.addEventListener('input', updatePrebookDiscountPreview);
}

async function loadPaymentSettings(showToastOnSuccess = false) {
    if (!paymentSettingsForm) {
        return;
    }
    try {
        const res = await fetch('/admin/api/payment-settings');
        if (!res.ok) {
            throw new Error('Unable to load payment settings.');
        }
        const data = await res.json();
        applyPaymentSettingsToForm(data || {});
        if (showToastOnSuccess) {
            showToast('Payment settings refreshed.', 'success', 1800);
        }
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to load payment settings.', 'error');
    }
}

let allTransactionRows = [];

function updatePaymentStats(list) {
    let total = 0, month = 0, pending = 0;
    const now = new Date();
    list.forEach(tx => {
        const amt = typeof tx.amount_total === 'number' ? tx.amount_total : 0;
        const isPaid = ['paid', 'processed'].includes(tx.status);
        const isThisMonth = tx.created_at && new Date(tx.created_at).getMonth() === now.getMonth() && new Date(tx.created_at).getFullYear() === now.getFullYear();
        if (isPaid) { total += amt; if (isThisMonth) month += amt; }
        if (['checkout_created', 'stale_pending', 'pending'].includes(tx.status)) pending += amt;
    });
    const fmt = v => v > 0 ? `£${v.toFixed(2)}` : '£0.00';
    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('pay-stat-total', fmt(total));
    setEl('pay-stat-month', fmt(month));
    setEl('pay-stat-pending', fmt(pending));
    setEl('pay-stat-count', list.length);
}

function filterTransactions() {
    const search = (document.getElementById('tx-search')?.value || '').toLowerCase();
    const statusF = (document.getElementById('tx-status-filter')?.value || '').toLowerCase();
    const tbody = paymentTransactionsTable?.querySelector('tbody');
    if (!tbody) return;
    tbody.querySelectorAll('tr').forEach(row => {
        const text = row.textContent.toLowerCase();
        const statusCell = row.querySelector('td:nth-child(2)');
        const statusText = (statusCell?.textContent || '').toLowerCase();
        const matchSearch = !search || text.includes(search);
        const matchStatus = !statusF || statusText.includes(statusF);
        row.style.display = matchSearch && matchStatus ? '' : 'none';
    });
}

function renderPaymentTransactions(rows = []) {
    const tbody = paymentTransactionsTable ? paymentTransactionsTable.querySelector('tbody') : null;
    if (!tbody) {
        return;
    }
    const list = Array.isArray(rows) ? rows : [];
    allTransactionRows = list;
    updatePaymentStats(list);
    if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; color:#6b7280;">No transactions yet.</td></tr>';
        return;
    }

    tbody.innerHTML = list.map(tx => {
        const amount = (typeof tx.amount_total === 'number') ? `£${tx.amount_total.toFixed(2)} ${String(tx.currency || 'gbp').toUpperCase()}` : '—';
        const customer = tx.customer_name ? `${escapeHtml(tx.customer_name)}${tx.customer_email ? '<br><small style="color:#6b7280;">'+escapeHtml(tx.customer_email)+'</small>' : ''}` : escapeHtml(tx.customer_email || '—');
        const reqPair = `${tx.request_id || '—'} / ${tx.service_request_id || '—'}`;
        const created = tx.created_at ? formatDateTime(tx.created_at) : '—';
        const updated = tx.updated_at ? formatDateTime(tx.updated_at) : '—';
        const statusBadge = {
            processed: 'pill--green', paid: 'pill--green', refunded: 'pill--muted',
            checkout_created: 'pill--yellow', stale_pending: 'pill--yellow',
            initiated: 'pill--muted', processing_failed: 'pill--red'
        }[tx.status] || 'pill--muted';
        const canRetry = ['paid', 'processing_failed', 'checkout_created', 'stale_pending'].includes(tx.status);
        const canRefund = tx.status === 'processed' && !tx.refund_status;
        const retryBtn = canRetry ? `<button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;margin-bottom:2px;" onclick="retryPaymentTransaction(${tx.id})">${tx.status === 'checkout_created' || tx.status === 'stale_pending' ? 'Check & Finalize' : 'Retry'}</button>` : '';
        const refundBtn = canRefund ? `<button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;" onclick="refundPaymentTransaction(${tx.id})">Refund</button>` : '';
        const refundNote = tx.refund_status ? `<small style="display:block;color:#6b7280;margin-top:2px;">Refund: ${escapeHtml(tx.refund_status)}</small>` : '';
        return `
            <tr>
                <td>${tx.id ?? '—'}</td>
                <td><span class="pill ${statusBadge}">${escapeHtml(tx.status || '—')}</span>${refundNote}</td>
                <td><strong>${escapeHtml(amount)}</strong></td>
                <td>${customer}</td>
                <td style="max-width:160px;">${escapeHtml(tx.service_summary || '—')}</td>
                <td style="font-size:0.75rem; color:#9ca3af; max-width:120px; overflow:hidden; text-overflow:ellipsis;">${escapeHtml((tx.checkout_session_id || '—').slice(0, 30))}…</td>
                <td>${escapeHtml(reqPair)}</td>
                <td style="white-space:nowrap; font-size:0.82rem;">${escapeHtml(created)}</td>
                <td style="white-space:nowrap; font-size:0.82rem; color:#6b7280;">${escapeHtml(updated)}</td>
                <td style="white-space:nowrap;">${retryBtn}${refundBtn}</td>
            </tr>
        `;
    }).join('');
}

async function retryPaymentTransaction(txId) {
    if (!confirm('Check & Finalize: Click OK to automatically verify payment with Stripe and create the booking record.')) return;
    let data = {};
    try {
        const res = await fetch(`/admin/api/payment-transactions/${txId}/retry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        data = await res.json().catch(() => ({}));
        if (res.ok) {
            showToast(data.message || 'Transaction finalized.', 'success');
            loadPaymentTransactions();
            loadRequests();
            return;
        }
    } catch (err) {
        data = { error: 'Network error.' };
    }
    // Auto-check failed — offer force option if admin has verified in Stripe
    if (confirm(`Auto-check result: ${data.error || 'Could not confirm payment automatically.'}\n\nHave you verified in your Stripe dashboard that this payment SUCCEEDED? Click OK to force-finalize the booking.`)) {
        try {
            const res2 = await fetch(`/admin/api/payment-transactions/${txId}/retry`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ force: true })
            });
            const data2 = await res2.json().catch(() => ({}));
            if (res2.ok) {
                showToast(data2.message || 'Transaction force-finalized.', 'success');
                loadPaymentTransactions();
                loadRequests();
            } else {
                showToast(data2.error || 'Force finalize failed.', 'error');
            }
        } catch (err2) {
            showToast('Network error during force finalize.', 'error');
        }
    }
}

async function refundPaymentTransaction(txId) {
    const confirm1 = confirm('Issue a FULL refund for this transaction? This will refund the customer via Stripe immediately.\n\nClick OK to proceed, Cancel to abort.');
    if (!confirm1) return;
    try {
        const res = await fetch(`/admin/api/payment-transactions/${txId}/refund`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
            showToast(data.message || 'Refund issued successfully.', 'success');
            loadPaymentTransactions();
            loadRequests();
        } else {
            showToast(data.error || 'Refund failed.', 'error');
        }
    } catch (err) {
        showToast('Network error during refund.', 'error');
    }
}

async function loadPaymentTransactions(showToastOnSuccess = false) {
    if (!paymentTransactionsTable) {
        return;
    }
    try {
        const res = await fetch('/admin/api/payment-transactions?limit=300');
        if (!res.ok) {
            throw new Error('Unable to load transactions.');
        }
        const data = await res.json();
        renderPaymentTransactions(data || []);
        if (showToastOnSuccess) {
            showToast('Transactions refreshed.', 'success', 1800);
        }
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to load transactions.', 'error');
    }
}

if (paymentSettingsForm) {
    paymentSettingsForm.addEventListener('submit', async event => {
        event.preventDefault();
        const payload = {
            require_payment: Boolean(paymentRequirePaymentInput && paymentRequirePaymentInput.checked),
            currency: (paymentCurrencyInput?.value || 'gbp').trim(),
            prebook_discount_enabled: Boolean(paymentPrebookDiscountEnabledInput && paymentPrebookDiscountEnabledInput.checked),
            prebook_discount_percent: Number(paymentPrebookDiscountPercentInput?.value || 0),
            success_url: (paymentSuccessUrlInput?.value || '').trim(),
            cancel_url: (paymentCancelUrlInput?.value || '').trim()
        };

        try {
            const res = await fetch('/admin/api/payment-settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(body.error || 'Unable to save payment settings.');
            }
            applyPaymentSettingsToForm((body && body.settings) || payload);
            showToast('Payment settings saved.', 'success', 2200);
        } catch (error) {
            console.error(error);
            showToast(error.message || 'Failed to save payment settings.', 'error');
        }
    });
}

if (requestTypeFilter) {
    requestTypeFilter.addEventListener('change', () => filterRequestsTable());
}

if (emailSettingsForm) {
    emailSettingsForm.addEventListener('submit', async event => {
        event.preventDefault();
        const payload = {
            sender_name: (emailSettingsForm.elements.namedItem('sender_name')?.value || '').trim(),
            sender_email: (emailSettingsForm.elements.namedItem('sender_email')?.value || '').trim(),
            admin_recipients: (emailSettingsForm.elements.namedItem('admin_recipients')?.value || '').trim(),
            reply_to: (emailSettingsForm.elements.namedItem('reply_to')?.value || '').trim(),
            email_provider: (emailSettingsForm.elements.namedItem('email_provider')?.value || 'smtp').trim(),
            smtp_host: (emailSettingsForm.elements.namedItem('smtp_host')?.value || '').trim(),
            smtp_port: (emailSettingsForm.elements.namedItem('smtp_port')?.value || '').trim(),
            smtp_username: (emailSettingsForm.elements.namedItem('smtp_username')?.value || '').trim(),
            smtp_password: emailSettingsForm.elements.namedItem('smtp_password')?.value || '',
            resend_api_key: emailSettingsForm.elements.namedItem('resend_api_key')?.value || '',
            use_tls: Boolean(emailSettingsForm.elements.namedItem('use_tls')?.checked),
            use_ssl: Boolean(emailSettingsForm.elements.namedItem('use_ssl')?.checked),
            is_active: Boolean(emailSettingsForm.elements.namedItem('is_active')?.checked)
        };

        try {
            const res = await fetch('/admin/api/email-settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || 'Unable to save email settings.');
            }
            const data = await res.json();
            applyEmailSettingsToForm((data && data.settings) || payload);
            showToast('Email settings saved.', 'success', 2200);
        } catch (error) {
            console.error(error);
            showToast(error.message || 'Failed to save email settings.', 'error');
        }
    });
}

function applyTravelSettingsToForm(settings = {}) {
    if (!travelSettingsForm) {
        return;
    }
    const normalized = {
        tomtom_api_key: settings.tomtom_api_key || '',
        price_per_minute: settings.price_per_minute ?? '',
        extended_price_per_minute: settings.extended_price_per_minute ?? '',
        max_service_radius_miles: settings.max_service_radius_miles ?? 15,
        enable_travel_pricing: Boolean(settings.enable_travel_pricing),
        ask_for_postcode: Boolean(settings.ask_for_postcode)
    };

    travelSettingsState = normalized;
    if (travelTomtomKeyInput) travelTomtomKeyInput.value = normalized.tomtom_api_key;
    if (travelPricePerMinuteInput) travelPricePerMinuteInput.value = normalized.price_per_minute;
    if (travelExtendedPriceInput) travelExtendedPriceInput.value = normalized.extended_price_per_minute;
    if (travelMaxRadiusInput) travelMaxRadiusInput.value = normalized.max_service_radius_miles;
    if (travelEnablePricing) travelEnablePricing.checked = normalized.enable_travel_pricing;
    if (travelAskPostcode) travelAskPostcode.checked = normalized.ask_for_postcode;
}

async function loadTravelSettings(showToastOnSuccess = false) {
    if (!travelSettingsForm) {
        return;
    }
    try {
        const res = await fetch('/admin/api/travel-settings');
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Unable to load travel settings.');
        }
        const data = await res.json();
        applyTravelSettingsToForm(data || {});
        loadOperatingBases();
        if (showToastOnSuccess) {
            showToast('Travel settings refreshed.', 'success', 2000);
        }
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to load travel settings.', 'error');
    }
}

async function handleTravelSettingsSubmit(event) {
    event.preventDefault();
    if (!travelSettingsForm) {
        return;
    }
    const payload = {
        tomtom_api_key: travelTomtomKeyInput ? travelTomtomKeyInput.value.trim() : '',
        price_per_minute: travelPricePerMinuteInput ? travelPricePerMinuteInput.value : '',
        extended_price_per_minute: travelExtendedPriceInput ? travelExtendedPriceInput.value : '',
        max_service_radius_miles: travelMaxRadiusInput ? travelMaxRadiusInput.value : '',
        enable_travel_pricing: travelEnablePricing ? travelEnablePricing.checked : false,
        ask_for_postcode: travelAskPostcode ? travelAskPostcode.checked : false
    };

    try {
        const res = await fetch('/admin/api/travel-settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to save travel settings.');
        }
        applyTravelSettingsToForm((body && body.settings) || payload);
        showToast('Travel settings saved.', 'success', 2200);
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to save travel settings.', 'error');
    }
}

function resetBaseForm() {
    if (!operatingBaseForm) return;
    if (baseIdInput) baseIdInput.value = '';
    if (baseNameInput) baseNameInput.value = '';
    if (basePostcodeInput) basePostcodeInput.value = '';
    if (baseActiveInput) baseActiveInput.checked = true;
}

function renderOperatingBases(bases = []) {
    operatingBasesState = Array.isArray(bases) ? bases : [];
    const tbody = operatingBasesTable ? operatingBasesTable.querySelector('tbody') : null;
    if (!tbody) return;
    if (!operatingBasesState.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#6b7280;">No bases configured yet.</td></tr>';
        return;
    }
    tbody.innerHTML = operatingBasesState.map(base => {
        const activeLabel = base.is_active ? '<span class="pill">Active</span>' : '<span class="pill pill--muted">Paused</span>';
        return `
            <tr>
                <td>${base.id}</td>
                <td>${escapeHtml(base.name || '')}</td>
                <td>${escapeHtml(base.postcode || '')}</td>
                <td>${activeLabel}</td>
                <td style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    <button class="btn btn-ghost" type="button" data-base-edit="${base.id}">Edit</button>
                    <button class="btn btn-ghost" type="button" data-base-toggle="${base.id}" data-active="${base.is_active ? 0 : 1}">${base.is_active ? 'Pause' : 'Activate'}</button>
                    <button class="btn btn-ghost" type="button" data-base-delete="${base.id}">Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}

async function loadOperatingBases(showToastOnSuccess = false) {
    if (!operatingBasesTable) return;
    try {
        const res = await fetch('/admin/api/operating-bases');
        if (!res.ok) {
            throw new Error('Unable to load operating bases.');
        }
        const data = await res.json();
        renderOperatingBases(data || []);
        if (showToastOnSuccess) {
            showToast('Operating bases refreshed.', 'success', 1800);
        }
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to load operating bases.', 'error');
    }
}

function findBaseById(id) {
    return (operatingBasesState || []).find(base => Number(base.id) === Number(id));
}

function hydrateBaseForm(base) {
    if (!base || !operatingBaseForm) return;
    if (baseIdInput) baseIdInput.value = base.id || '';
    if (baseNameInput) baseNameInput.value = base.name || '';
    if (basePostcodeInput) basePostcodeInput.value = base.postcode || '';
    if (baseActiveInput) baseActiveInput.checked = Boolean(base.is_active);
    showToast('Base loaded for editing.', 'info', 1500);
}

async function saveOperatingBase(event) {
    event.preventDefault();
    if (!operatingBaseForm) return;

    const payload = {
        id: baseIdInput ? baseIdInput.value || null : null,
        name: baseNameInput ? baseNameInput.value.trim() : '',
        postcode: basePostcodeInput ? basePostcodeInput.value.trim() : '',
        is_active: baseActiveInput ? baseActiveInput.checked : true
    };

    if (!payload.name || !payload.postcode) {
        showToast('Name and postcode are required.', 'error');
        return;
    }

    try {
        const res = await fetch('/admin/api/operating-bases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to save operating base.');
        }
        renderOperatingBases(body.bases || []);
        resetBaseForm();
        showToast('Operating base saved.', 'success', 1800);
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to save operating base.', 'error');
    }
}

async function deleteOperatingBase(baseId) {
    if (!baseId) return;
    if (!confirm('Delete this operating base? This cannot be undone.')) return;
    try {
        const res = await fetch(`/admin/api/operating-bases/${baseId}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to delete base.');
        }
        renderOperatingBases(body.bases || []);
        showToast('Base deleted.', 'success', 1600);
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to delete base.', 'error');
    }
}

async function toggleOperatingBase(baseId, nextState) {
    try {
        const res = await fetch(`/admin/api/operating-bases/${baseId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: nextState })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to update base.');
        }
        renderOperatingBases(body.bases || []);
        showToast('Base updated.', 'success', 1600);
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to update base.', 'error');
    }
}

if (travelSettingsForm) {
    travelSettingsForm.addEventListener('submit', handleTravelSettingsSubmit);
}

if (operatingBaseForm) {
    operatingBaseForm.addEventListener('submit', saveOperatingBase);
}

if (operatingBasesTable) {
    operatingBasesTable.addEventListener('click', event => {
        const editBtn = event.target.closest('[data-base-edit]');
        const toggleBtn = event.target.closest('[data-base-toggle]');
        const deleteBtn = event.target.closest('[data-base-delete]');
        if (editBtn) {
            const base = findBaseById(editBtn.getAttribute('data-base-edit'));
            hydrateBaseForm(base);
        }
        if (toggleBtn) {
            const id = toggleBtn.getAttribute('data-base-toggle');
            const next = toggleBtn.getAttribute('data-active') === '1';
            toggleOperatingBase(id, next);
        }
        if (deleteBtn) {
            const id = deleteBtn.getAttribute('data-base-delete');
            deleteOperatingBase(id);
        }
    });
}

quickActionButtons.forEach(button => {
    button.addEventListener('click', () => {
        const action = button.getAttribute('data-action');
        switch (action) {
            case 'requests':
                showSection('requests');
                showToast('Showing the latest requests.', 'info', 2400);
                break;
            case 'add-service':
                showSection('services');
                openServiceModal();
                showToast('Ready to add a new service.', 'info', 2400);
                break;
            case 'add-job':
                showSection('positions');
                openJobPositionModal();
                showToast('Post a new job opening.', 'info', 2400);
                break;
            case 'analytics':
                showSection('analytics');
                showToast('Analytics dashboard ready.', 'info', 2400);
                break;
        }
    });
});

document.querySelectorAll('[data-close-modal]').forEach(button => {
    button.addEventListener('click', () => {
        const target = button.getAttribute('data-close-modal');
        if (!target) {
            return;
        }
        if (target === 'request-detail-modal') {
            clearRequestDetail();
            return;
        }
        closeModal(target);
    });
});

setupImagePreview('service-image-file', 'service-image-preview');
setupImagePreview('job-position-image', 'job-image-preview');

async function focusDomesticService(openEditor = false) {
    showSection('services');
    const services = await loadServices(true);
    const domestic = (Array.isArray(services) ? services : []).find(service => {
        const title = String(service?.title || '').toLowerCase();
        const name = String(service?.name || '').toLowerCase();
        return title.includes('domestic cleaning') || name.includes('domestic cleaning');
    });

    if (!domestic) {
        showToast('Domestic Cleaning service not found in catalog.', 'error');
        return;
    }

    selectServiceForOptions(domestic.id);
    if (openEditor) {
        editService(domestic.id);
    }
}

// Navigation
function showSection(id) {
    if (!document.getElementById(id)) {
        id = 'requests';
    }
    // Hide all sections
    document.querySelectorAll('.section').forEach(el => el.classList.remove('active'));
    // Show target section
    document.getElementById(id).classList.add('active');

    // Update nav links
    document.querySelectorAll('.nav-link').forEach(el => el.classList.remove('active'));
    // Activate the correct link using the ID
    const activeLink = document.getElementById('nav-' + id);
    if (activeLink) {
        activeLink.classList.add('active');
    }

    const targetHash = `#${id}`;
    if (window.location.hash !== targetHash) {
        history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
    }

    loadData(id);
}

function loadData(section) {
    if (section === 'requests') {
        loadRequests();
    }
    if (section === 'services') loadServices();
    if (section === 'contracts') loadContracts();
    if (section === 'positions') loadJobPositions();
    if (section === 'testimonials') loadTestimonials();
    if (section === 'analytics') refreshAnalytics(false);
    if (section === 'email') loadEmailSettings();
    if (section === 'payments') {
        loadPaymentSettings();
        loadPaymentTransactions();
    }
    if (section === 'travel') {
        loadTravelSettings();
    }
}

(function initializeSectionFromUrl() {
    const hashSection = String(window.location.hash || '').replace(/^#/, '').trim();
    const initialSection = hashSection && document.getElementById(hashSection) ? hashSection : 'requests';
    showSection(initialSection);

    const urlParams = new URLSearchParams(window.location.search);
    if ((urlParams.get('focus') || '').toLowerCase() === 'domestic') {
        setTimeout(() => {
            focusDomesticService(false);
        }, 80);
    }
})();

async function loadServices(preserveSelection = true) {
    try {
        const res = await fetch('/api/services?include_inactive=1');
        if (!res.ok) {
            throw new Error('Failed to fetch services.');
        }
        const data = await res.json();
        window.servicesData = Array.isArray(data) ? data : [];
        renderServicesTable(window.servicesData);
        refreshPricingModal();

        return window.servicesData;
    } catch (error) {
        console.error(error);
        showToast(error.message || 'Unable to load services at this time.', 'error');
        return [];
    }
}

function renderContractsTable(contracts) {
    const tbody = document.querySelector('#contracts-table tbody');
    if (!tbody) return;

    if (!Array.isArray(contracts) || !contracts.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:1.5rem; color:#6b7280;">No contracts yet. Contracts are created when a customer books a recurring (weekly/fortnightly/monthly) cleaning service.</td></tr>';
        return;
    }

    tbody.innerHTML = contracts.map(contract => {
        const frequency = String(contract.frequency || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '—';
        const status = contract.status || 'active';
        const statusClass = status === 'active' ? 'pill--green' : status === 'paused' ? 'pill--yellow' : 'pill--muted';
        const reminderEnabled = Boolean(contract.reminder_enabled);
        const created = contract.created_at ? formatDateTime(contract.created_at) : '—';
        const nextService = contract.next_service_date || '—';
        const nextReminder = contract.next_reminder_at ? formatDateTime(contract.next_reminder_at) : '—';
        return `
            <tr>
                <td>
                    <div style="display:flex; flex-direction:column; gap:0.2rem;">
                        <strong>${escapeHtml(contract.customer_name || '—')}</strong>
                        <small style="color:#6b7280;">${escapeHtml(contract.customer_email || '')}</small>
                        ${contract.customer_phone ? `<small style="color:#6b7280;">${escapeHtml(contract.customer_phone)}</small>` : ''}
                    </div>
                </td>
                <td>
                    <div style="display:flex; flex-direction:column; gap:0.2rem;">
                        <strong>${escapeHtml(contract.signer_name || '—')}</strong>
                        <small style="color:${Boolean(contract.terms_agreed) ? '#16a34a' : '#ef4444'};">${Boolean(contract.terms_agreed) ? 'Signed' : 'Unsigned'}</small>
                    </div>
                </td>
                <td>${escapeHtml(contract.service_name || '—')}</td>
                <td><span class="pill pill--muted">${escapeHtml(frequency)}</span></td>
                <td>${escapeHtml(contract.service_day || '—')}</td>
                <td style="white-space:nowrap;">${escapeHtml(nextService)}</td>
                <td style="white-space:nowrap; font-size:0.82rem;">${escapeHtml(nextReminder)}</td>
                <td>
                    <span class="pill ${statusClass}">${escapeHtml(status)}</span>
                    <small style="display:block; margin-top:0.25rem; color:${reminderEnabled ? '#16a34a' : '#9ca3af'};">${reminderEnabled ? 'Reminder on' : 'Reminder off'}</small>
                </td>
                <td style="white-space:nowrap; font-size:0.82rem; color:#6b7280;">${escapeHtml(created)}</td>
                <td style="white-space:nowrap;">
                    <div style="display:flex;flex-direction:column;gap:3px;">
                        <button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;" onclick="openContractScheduleModal(${contract.id}, '${escapeHtml(contract.customer_name || '')}', '${escapeHtml(nextService)}', '${escapeHtml(contract.preferred_time || '')}', '${escapeHtml(contract.frequency || '')}', '${escapeHtml(contract.service_day || '')}')">Reschedule</button>
                        <button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;" onclick="sendContractReminder(${contract.id}, '${escapeHtml(contract.customer_name || '')}')">Send Reminder</button>
                        <button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;background:#fef9c3;color:#854d0e;border:1px solid #fde047;" onclick="toggleContractReminder(${contract.id}, ${reminderEnabled})">${reminderEnabled ? 'Disable' : 'Enable'}</button>
                        ${status === 'active' ? `<button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;" onclick="pauseContract(${contract.id})">Pause</button>` : `<button class="btn btn-xs" style="font-size:0.75rem;padding:2px 8px;background:#dcfce7;color:#166534;border:1px solid #86efac;" onclick="resumeContract(${contract.id})">▶ Resume</button>`}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function loadContracts() {
    try {
        const res = await fetch('/admin/api/contracts?limit=400');
        if (!res.ok) throw new Error('Failed to fetch contracts.');
        const data = await res.json();
        renderContractsTable(Array.isArray(data) ? data : []);
    } catch (error) {
        showToast(error.message || 'Unable to load contracts.', 'error');
        renderContractsTable([]);
    }
}

async function runContractReminders() {
    try {
        const res = await fetch('/admin/api/contracts/reminders/run', { method: 'POST' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Failed to run reminders.');
        showToast(`Reminders processed: ${body.processed || 0}, sent: ${body.sent || 0}`, 'success');
        await loadContracts();
    } catch (error) {
        showToast(error.message || 'Unable to run reminders.', 'error');
    }
}

async function sendContractReminder(contractId, customerName) {
    if (!confirm(`Send an immediate reminder email to ${customerName || 'this customer'}?`)) return;
    try {
        const res = await fetch(`/admin/api/contracts/${contractId}/remind`, { method: 'POST' });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
            showToast(body.message || 'Reminder sent.', 'success');
            loadContracts();
        } else {
            showToast(body.error || 'Failed to send reminder.', 'error');
        }
    } catch (e) {
        showToast('Network error.', 'error');
    }
}

async function toggleContractReminder(contractId, currentlyEnabled) {
    try {
        const res = await fetch(`/admin/api/contracts/${contractId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reminder_enabled: !currentlyEnabled })
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
            showToast(currentlyEnabled ? 'Reminders disabled.' : 'Reminders enabled.', 'success');
            loadContracts();
        } else {
            showToast(body.error || 'Update failed.', 'error');
        }
    } catch (e) {
        showToast('Network error.', 'error');
    }
}

async function pauseContract(contractId) {
    if (!confirm('Pause this contract? The customer will stop receiving reminders.')) return;
    try {
        const res = await fetch(`/admin/api/contracts/${contractId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'paused' })
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { showToast('Contract paused.', 'success'); loadContracts(); }
        else showToast(body.error || 'Update failed.', 'error');
    } catch (e) { showToast('Network error.', 'error'); }
}

async function resumeContract(contractId) {
    try {
        const res = await fetch(`/admin/api/contracts/${contractId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'active' })
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { showToast('Contract resumed.', 'success'); loadContracts(); }
        else showToast(body.error || 'Update failed.', 'error');
    } catch (e) { showToast('Network error.', 'error'); }
}

function openContractScheduleModal(id, customerName, nextServiceDate, preferredTime, frequency, serviceDay) {
    document.getElementById('contract-schedule-id').value = id;
    document.getElementById('contract-schedule-customer').textContent = `Customer: ${customerName || '—'}`;
    document.getElementById('contract-schedule-date').value = nextServiceDate && nextServiceDate !== '—' ? nextServiceDate : '';
    document.getElementById('contract-schedule-time').value = preferredTime || '';
    const freqSelect = document.getElementById('contract-schedule-frequency');
    const freqVal = (frequency || '').toLowerCase().replace(/[- ]/g, '_');
    freqSelect.value = ['weekly','biweekly','monthly','quarterly'].includes(freqVal) ? freqVal : 'weekly';
    const daySelect = document.getElementById('contract-schedule-day');
    daySelect.value = serviceDay || '';
    const modal = document.getElementById('contract-schedule-modal');
    modal.style.display = 'flex';
}

function closeContractScheduleModal() {
    document.getElementById('contract-schedule-modal').style.display = 'none';
}

async function saveContractSchedule() {
    const id = document.getElementById('contract-schedule-id').value;
    const next_service_date = document.getElementById('contract-schedule-date').value;
    const preferred_time = document.getElementById('contract-schedule-time').value;
    const frequency = document.getElementById('contract-schedule-frequency').value;
    const service_day = document.getElementById('contract-schedule-day').value;
    if (!next_service_date) { showToast('Please set a next service date.', 'error'); return; }
    try {
        const res = await fetch(`/admin/api/contracts/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ next_service_date, preferred_time, frequency, ...(service_day ? { service_day } : {}) })
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
            showToast('Schedule updated.', 'success');
            closeContractScheduleModal();
            loadContracts();
        } else {
            showToast(body.error || 'Update failed.', 'error');
        }
    } catch (e) {
        showToast('Network error.', 'error');
    }
}

// Close modal on backdrop click
document.getElementById('contract-schedule-modal').addEventListener('click', function(e) {
    if (e.target === this) closeContractScheduleModal();
});

// ─── Service card grid ──────────────────────────────────────────────────
var _pricingModalServiceId = null; // tracks which service the pricing modal is open for

// Describe how each service is priced, not which page it was first built for
const PRICING_TYPE_LABELS = {
    'simple': 'Fixed price',
    'options': 'Packages',
    'tenancy': 'Size table',
    'deep': 'Hourly · size picker',
    'airbnb': 'Hourly',
    'itemized': 'Per item',
    'survey': 'Survey first'
};
const PRICING_TYPE_COLORS = {
    'simple':   '#e0f2fe:#0369a1',
    'options':  '#f3e8ff:#7c3aed',
    'tenancy':  '#fef9c3:#854d0e',
    'deep':     '#dcfce7:#166534',
    'airbnb':   '#ffe4e6:#be123c',
    'itemized': '#f1f5f9:#334155',
    'survey':   '#fff7ed:#c2410c'
};

let serviceFilter = 'all';

function setServiceFilter(filter) {
    serviceFilter = filter;
    document.querySelectorAll('.svc-filter__btn').forEach(btn => btn.classList.toggle('is-active', btn.dataset.filter === filter));
    renderServicesTable(window.servicesData || []);
}

function servicePricingSummary(service) {
    const type = service.pricing_type || service.pricing_model || 'simple';
    const count = (list, one, many) => {
        const n = Array.isArray(list) ? list.length : 0;
        return n ? `${n} ${n === 1 ? one : many}` : '';
    };
    if (type === 'survey') return 'Quote after survey';
    if (type === 'tenancy') return count(service.tenancy_rates, 'size', 'sizes') || 'No sizes yet';
    if (type === 'itemized') return count(service.pricing_items, 'item', 'items') || 'No items yet';
    if (['deep', 'airbnb', 'deep_tiers'].includes(type)) return count(service.pricing_tiers, 'price level', 'price levels') || 'No price levels yet';
    if (type === 'options') return count(service.options, 'package', 'packages') || 'No packages yet';
    return '';
}

function renderServicesTable(services) {
    // Keep legacy hidden table in sync (for any residual JS that references it)
    const tbody = document.querySelector('#services-table tbody');
    if (tbody) tbody.innerHTML = '';

    const grid = document.getElementById('services-cards-grid');
    if (!grid) return;
    const all = Array.isArray(services) ? services : [];
    const query = (document.getElementById('services-search')?.value || '').trim().toLowerCase();
    const visible = all.filter(service => {
        const live = isTruthyValue(service.is_active);
        if (serviceFilter === 'live' && !live) return false;
        if (serviceFilter === 'hidden' && live) return false;
        if (!query) return true;
        return `${service.name || ''} ${service.title || ''} ${service.short_description || ''}`.toLowerCase().includes(query);
    });
    const liveCount = all.filter(s => isTruthyValue(s.is_active)).length;
    const countEl = document.getElementById('services-count');
    if (countEl) countEl.textContent = `${liveCount} live · ${all.length - liveCount} hidden`;

    if (!all.length) {
        grid.innerHTML = '<p class="svc-empty">No services yet. Use “+ New service” to add your first one.</p>';
        return;
    }
    if (!visible.length) {
        grid.innerHTML = '<p class="svc-empty">No services match this filter.</p>';
        return;
    }

    grid.innerHTML = visible.map(service => {
        const type = service.pricing_type || service.pricing_model || 'simple';
        const usesSizes = (service.pricing_tiers || []).some(t => Array.isArray(t.rooms_config) && t.rooms_config.length);
        const typeLabel = (type === 'deep' && !usesSizes) ? 'Hourly' : (PRICING_TYPE_LABELS[type] || type);
        const [bgColor, txColor] = (PRICING_TYPE_COLORS[type] || '#f1f5f9:#334155').split(':');
        const live = isTruthyValue(service.is_active);
        const recurring = isTruthyValue(service.is_contract) || ['contract', 'hybrid'].includes(service.service_category);
        const name = service.name || service.title || 'Untitled service';
        const summary = truncateText(service.short_description || service.description || '', 110);
        const priceLabel = service.price_label || 'Custom quote';
        const pricingInfo = servicePricingSummary(service);
        return `
        <article class="svc-card ${live ? '' : 'svc-card--hidden'}" data-service-id="${service.id}">
            <header class="svc-card__head">
                <h4 class="svc-card__name" title="${escapeHtml(name)}">${escapeHtml(name)}</h4>
                <span class="svc-pill ${live ? 'svc-pill--live' : 'svc-pill--hidden'}">${live ? 'Live' : 'Hidden'}</span>
            </header>
            ${summary ? `<p class="svc-card__summary">${escapeHtml(summary)}</p>` : ''}
            <div class="svc-card__meta">
                <span class="svc-tag" style="background:${bgColor};color:${txColor};">${escapeHtml(typeLabel)}</span>
                <span class="svc-tag svc-tag--plain">${recurring ? 'Recurring' : 'One-off'}</span>
                <span class="svc-card__id">#${service.id}</span>
            </div>
            <div class="svc-card__price">
                <strong>${escapeHtml(priceLabel)}</strong>
                ${pricingInfo ? `<span>${escapeHtml(pricingInfo)}</span>` : ''}
            </div>
            <footer class="svc-card__actions">
                <button class="btn btn-sm btn-primary" type="button" onclick="openPricingModal(${service.id})">Prices</button>
                <button class="btn btn-sm" type="button" onclick="editService(${service.id})">Details</button>
                <button class="btn btn-sm" type="button" onclick="setServiceVisibility(${service.id}, ${live ? 'false' : 'true'})">${live ? 'Hide' : 'Show on website'}</button>
                <button class="btn btn-sm svc-card__delete" type="button" onclick="deleteService(${service.id})" aria-label="Delete ${escapeHtml(name)}">Delete</button>
            </footer>
        </article>`;
    }).join('');
}

async function setServiceVisibility(id, makeLive) {
    try {
        const res = await fetch(`/admin/api/services/${id}/visibility`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: makeLive })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not update the service.');
        await loadServices(true);
        showToast(body.message || (makeLive ? 'Service is live.' : 'Service hidden.'), 'success');
    } catch (error) {
        showToast(error.message || 'Could not update the service.', 'error');
    }
}

// Promise-based confirmation dialog (replaces the browser's confirm())
function confirmDialog({ title, message, confirmText = 'Confirm', cancelText = 'Cancel', danger = false, extraText = '', onExtra = null }) {
    return new Promise(resolve => {
        let modal = document.getElementById('confirm-dialog');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'confirm-dialog';
            modal.className = 'modal';
            modal.setAttribute('role', 'alertdialog');
            modal.setAttribute('aria-modal', 'true');
            modal.innerHTML = `<div class="modal__box confirm-dialog__box">
                <h2 class="confirm-dialog__title"></h2>
                <div class="confirm-dialog__message"></div>
                <div class="confirm-dialog__actions">
                    <button type="button" class="btn confirm-dialog__cancel"></button>
                    <button type="button" class="btn confirm-dialog__extra"></button>
                    <button type="button" class="btn confirm-dialog__ok"></button>
                </div>
            </div>`;
            document.body.appendChild(modal);
        }
        modal.querySelector('.confirm-dialog__title').textContent = title;
        modal.querySelector('.confirm-dialog__message').innerHTML = message;
        const ok = modal.querySelector('.confirm-dialog__ok');
        const cancel = modal.querySelector('.confirm-dialog__cancel');
        const extra = modal.querySelector('.confirm-dialog__extra');
        ok.textContent = confirmText;
        ok.style.display = confirmText ? '' : 'none';
        ok.className = 'btn confirm-dialog__ok ' + (danger ? 'btn-danger' : 'btn-primary');
        cancel.textContent = cancelText;
        extra.textContent = extraText;
        extra.style.display = extraText ? '' : 'none';
        const close = value => { modal.classList.remove('open'); resolve(value); };
        ok.onclick = () => close(true);
        cancel.onclick = () => close(false);
        extra.onclick = () => close('extra');
        modal.onclick = e => { if (e.target === modal) close(false); };
        modal.classList.add('open');
        (danger ? cancel : ok).focus();
    });
}

// ─── Pricing Manager Modal ──────────────────────────────────────────────

function openPricingModal(serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    if (!service) { showToast('Service not found.', 'error'); return; }
    _pricingModalServiceId = Number(serviceId);
    serviceOptionsState.selectedServiceId = _pricingModalServiceId;
    _renderPricingModalContent(service);
    document.getElementById('pricing-modal').classList.add('open');
}

function closePricingModal() {
    document.getElementById('pricing-modal').classList.remove('open');
    _pricingModalServiceId = null;
}

function refreshPricingModal() {
    if (!_pricingModalServiceId) return;
    const service = (window.servicesData || []).find(s => Number(s.id) === _pricingModalServiceId);
    if (service) _renderPricingModalContent(service);
}

function _renderPricingModalContent(service) {
    const type = service.pricing_model || service.pricing_type || 'simple';
    const typeLabel = PRICING_TYPE_LABELS[type] || type;
    document.getElementById('pricing-modal-title').textContent = escapeHtml(service.title || 'Pricing Manager');
    document.getElementById('pricing-modal-subtitle').textContent = `${typeLabel} pricing · Base: ${formatCurrencyLabel(service.price)}`;
    const body = document.getElementById('pricing-modal-body');

    if (type === 'simple') {
        body.innerHTML = `<div style="padding:1.5rem;text-align:center;color:#6b7280;border:1px dashed #d1d5db;border-radius:0.6rem;"><p style="margin:0;">This service uses <strong>Simple (Fixed Price)</strong> pricing — no tiers or options to configure.</p><p style="margin:0.5rem 0 0;font-size:0.85rem;">Change the Pricing Logic in Edit Service to unlock tier/option management.</p></div>`;
        return;
    }
    if (type === 'survey') {
        body.innerHTML = `<div style="padding:1.5rem;text-align:center;color:#6b7280;border:1px dashed #d1d5db;border-radius:0.6rem;"><p style="margin:0;font-weight:600;color:#1e3a5f;">Survey Required — no pricing configuration needed.</p><p style="margin:0.5rem 0 0;font-size:0.85rem;">Customers submit an enquiry; you confirm the price after a site visit.</p></div>`;
        return;
    }

    if (type === 'tenancy') { _renderTenancyModalBody(body, service); return; }
    if (type === 'deep' || type === 'airbnb') { _renderDeepTierModalBody(body, service); return; }
    if (type === 'itemized') { _renderItemizedModalBody(body, service); return; }

    // options
    _renderOptionsModalBody(body, service);
}

// ── Tenancy modal body ──────────────────────────────────────────────────

function _renderTenancyModalBody(body, service) {
    const rates = Array.isArray(service.tenancy_rates) ? service.tenancy_rates : [];
    body.innerHTML = `
        <div id="pm-tenancy-list" style="display:flex;flex-direction:column;gap:0.5rem;margin-bottom:1rem;">
            ${rates.length ? rates.map(r => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;border:1px solid #e5e7eb;border-radius:0.6rem;background:#f9fafb;gap:0.5rem;flex-wrap:wrap;">
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(r.label || '')}</div>
                    <div style="font-size:0.8rem;color:#6b7280;margin-top:0.1rem;">
                        Standard: ${r.standard_price != null ? '£'+Number(r.standard_price).toFixed(2) : '—'}
                        &nbsp;·&nbsp; Deep: ${r.deep_clean_price != null ? '£'+Number(r.deep_clean_price).toFixed(2) : '—'}
                        ${r.is_blocker ? '&nbsp;·&nbsp; <span style="color:#b45309;font-weight:600;">Blocker</span>' : ''}
                    </div>
                </div>
                <div style="display:flex;gap:0.4rem;">
                    <button class="btn btn-sm btn-primary" type="button" onclick="_editTenancyRate(${r.id},${service.id})">Edit</button>
                    <button class="btn btn-sm btn-danger" type="button" onclick="deleteTenancyRate(${r.id})">Delete</button>
                </div>
            </div>`).join('') : '<p style="color:#6b7280;font-size:0.9rem;">No tenancy rates yet.</p>'}
        </div>
        <button class="btn btn-primary" type="button" onclick="_addTenancyRate(${service.id})">+ Add Rate</button>`;
}

window._addTenancyRate = function(serviceId) {
    _openItemSheet('tenancy-new', null, serviceId);
};
window._editTenancyRate = function(rateId, serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    const rate = service && Array.isArray(service.tenancy_rates) ? service.tenancy_rates.find(r => Number(r.id) === Number(rateId)) : null;
    _openItemSheet('tenancy-edit', rate, serviceId);
};

// ── Deep/Airbnb tier modal body ─────────────────────────────────────────

function _renderDeepTierModalBody(body, service) {
    const tiers = Array.isArray(service.pricing_tiers) ? service.pricing_tiers : [];
    body.innerHTML = `
        <div id="pm-tier-list" style="display:flex;flex-direction:column;gap:0.5rem;margin-bottom:1rem;">
            ${tiers.length ? tiers.map(t => {
                const hasRooms = Array.isArray(t.rooms_config) && t.rooms_config.length > 0;
                const meta = [
                    t.hourly_rate != null ? `£${Number(t.hourly_rate).toFixed(2)}/hr` : null,
                    t.fixed_staff ? `${t.fixed_staff} staff (fixed)` : t.min_staff ? `Min ${t.min_staff} staff` : null,
                    t.fixed_hours ? `${t.fixed_hours}hrs (fixed)` : t.min_hours ? `Min ${t.min_hours}hrs` : null,
                    t.equipment_fee > 0 ? `Equip £${Number(t.equipment_fee).toFixed(2)}` : null,
                    hasRooms ? `${t.rooms_config.length} room type${t.rooms_config.length > 1 ? 's' : ''}` : null
                ].filter(Boolean).join(' · ');
                return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;border:1px solid #e5e7eb;border-radius:0.6rem;background:#f9fafb;gap:0.5rem;flex-wrap:wrap;">
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(t.tier_name || '')}</div>
                    ${meta ? `<div style="font-size:0.8rem;color:#6b7280;margin-top:0.1rem;">${meta}</div>` : ''}
                </div>
                <div style="display:flex;gap:0.4rem;">
                    <button class="btn btn-sm btn-primary" type="button" onclick="_editDeepTier(${t.id},${service.id})">Edit</button>
                    <button class="btn btn-sm btn-danger" type="button" onclick="deleteTier(${t.id})">Delete</button>
                </div>
            </div>`;
            }).join('') : '<p style="color:#6b7280;font-size:0.9rem;">No tiers yet.</p>'}
        </div>
        <button class="btn btn-primary" type="button" onclick="_addDeepTier(${service.id})">+ Add price level</button>`;
}

window._addDeepTier = function(serviceId) {
    _openItemSheet('tier-new', null, serviceId);
};
window._editDeepTier = function(tierId, serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    const tier = service && Array.isArray(service.pricing_tiers) ? service.pricing_tiers.find(t => Number(t.id) === Number(tierId)) : null;
    _openItemSheet('tier-edit', tier, serviceId);
};

// ── Itemized modal body ─────────────────────────────────────────────────

function _renderItemizedModalBody(body, service) {
    const items = Array.isArray(service.pricing_items) ? service.pricing_items : [];
    body.innerHTML = `
        <div id="pm-item-list" style="display:flex;flex-direction:column;gap:0.5rem;margin-bottom:1rem;">
            ${items.length ? items.map(item => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;border:1px solid #e5e7eb;border-radius:0.6rem;background:#f9fafb;gap:0.5rem;flex-wrap:wrap;">
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(item.item_name || '')}</div>
                    <div style="font-size:0.8rem;color:#6b7280;margin-top:0.1rem;">${item.price != null ? '£'+Number(item.price).toFixed(2) : '—'}</div>
                </div>
                <div style="display:flex;gap:0.4rem;">
                    <button class="btn btn-sm btn-primary" type="button" onclick="_editPricingItem(${item.id},${service.id})">Edit</button>
                    <button class="btn btn-sm btn-danger" type="button" onclick="deleteItem(${item.id})">Delete</button>
                </div>
            </div>`).join('') : '<p style="color:#6b7280;font-size:0.9rem;">No items yet.</p>'}
        </div>
        <button class="btn btn-primary" type="button" onclick="_addPricingItem(${service.id})">+ Add Item</button>`;
}

window._addPricingItem = function(serviceId) {
    _openItemSheet('item-new', null, serviceId);
};
window._editPricingItem = function(itemId, serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    const item = service && Array.isArray(service.pricing_items) ? service.pricing_items.find(i => Number(i.id) === Number(itemId)) : null;
    _openItemSheet('item-edit', item, serviceId);
};

// ── Options modal body ──────────────────────────────────────────────────

function _renderOptionsModalBody(body, service) {
    const options = sortServiceOptions(service.options || []);
    body.innerHTML = `
        <div id="pm-option-list" style="display:flex;flex-direction:column;gap:0.5rem;margin-bottom:1rem;">
            ${options.length ? options.map(opt => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;border:1px solid #e5e7eb;border-radius:0.6rem;background:#f9fafb;gap:0.5rem;flex-wrap:wrap;">
                <div style="flex:1;min-width:0;">
                    <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(opt.label || '')}</div>
                    <div style="font-size:0.8rem;color:#6b7280;margin-top:0.1rem;">
                        ${opt.price != null && opt.price !== '' ? '£'+Number(opt.price).toFixed(2) : 'Custom quote'}
                        &nbsp;·&nbsp; Sort: ${opt.sort_order ?? 0}
                        &nbsp;·&nbsp; ${opt.is_active ? '<span style="color:#166534;font-weight:600;">Active</span>' : '<span style="color:#991b1b;">Hidden</span>'}
                    </div>
                </div>
                <div style="display:flex;gap:0.4rem;">
                    <button class="btn btn-sm" type="button" onclick="handleReorderOption_modal(${opt.id},'up',${service.id})" title="Move up">↑</button>
                    <button class="btn btn-sm" type="button" onclick="handleReorderOption_modal(${opt.id},'down',${service.id})" title="Move down">↓</button>
                    <button class="btn btn-sm btn-primary" type="button" onclick="_editOption(${opt.id},${service.id})">Edit</button>
                    <button class="btn btn-sm btn-danger" type="button" onclick="handleDeleteServiceOption_modal(${opt.id},${service.id})">Delete</button>
                </div>
            </div>`).join('') : '<p style="color:#6b7280;font-size:0.9rem;">No options yet.</p>'}
        </div>
        <button class="btn btn-primary" type="button" onclick="_addOption(${service.id})">+ Add Option</button>`;
}

window._addOption = function(serviceId) {
    _openItemSheet('option-new', null, serviceId);
};
window._editOption = function(optionId, serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    const opt = service && Array.isArray(service.options) ? service.options.find(o => Number(o.id) === Number(optionId)) : null;
    _openItemSheet('option-edit', opt, serviceId);
};

window.handleReorderOption_modal = async function(optionId, direction, serviceId) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(serviceId));
    if (!service) return;
    const ordered = sortServiceOptions(service.options || []);
    const idx = ordered.findIndex(o => Number(o.id) === Number(optionId));
    const target = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || target < 0 || target >= ordered.length) return;
    const ids = ordered.map(o => Number(o.id));
    const [moved] = ids.splice(idx, 1);
    ids.splice(target, 0, moved);
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options/reorder`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({order: ids}) });
        const rb = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(rb.error || 'Unable to reorder.');
        await loadServices(true);
        showToast('Order updated.', 'success');
    } catch(e) { showToast(e.message || 'Failed.', 'error'); }
};

window.handleDeleteServiceOption_modal = async function(optionId, serviceId) {
    if (!confirm('Delete this option?')) return;
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options/${optionId}`, { method: 'DELETE' });
        const rb = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(rb.error || 'Failed to delete option.');
        await loadServices(true);
        showToast('Option deleted.', 'success');
    } catch(e) { showToast(e.message || 'Unable to delete option.', 'error'); }
};

// ─── Item Edit Sheet ────────────────────────────────────────────────────

function openItemEditModal() { /* external API – use _openItemSheet */ }
function closeItemEditModal() {
    document.getElementById('item-edit-modal').classList.remove('open');
}

function _openItemSheet(mode, data, serviceId) {
    const modal = document.getElementById('item-edit-modal');
    const titleEl = document.getElementById('item-edit-title');
    const bodyEl = document.getElementById('item-edit-body');
    const footerEl = document.getElementById('item-edit-footer');

    if (mode === 'tier-new' || mode === 'tier-edit') {
        titleEl.textContent = mode === 'tier-new' ? 'Add price level' : 'Edit price level';
        const d = data || {};
        bodyEl.innerHTML = `
        <div style="display:grid;gap:0.85rem;">
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;"><span>Name customers see <span style="color:#ef4444">*</span></span><input id="ies-name" type="text" value="${escapeHtml(d.tier_name||'')}" required style="padding:0.45rem 0.65rem;border:1px solid #d1d5db;border-radius:0.45rem;font-size:0.9rem;"></label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Rate per cleaner per hour (£)<input id="ies-rate" type="number" step="0.01" min="0" value="${escapeHtml(d.hourly_rate!=null?String(d.hourly_rate):'')}"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Equipment Fee (£)<input id="ies-equip" type="number" step="0.01" min="0" value="${escapeHtml(d.equipment_fee!=null?String(d.equipment_fee):'')}"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Materials Fee (£)<input id="ies-det" type="number" step="0.01" min="0" value="${escapeHtml(d.detergent_fee!=null?String(d.detergent_fee):'')}"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Minimum cleaners<input id="ies-mstaff" type="number" step="1" min="1" value="${escapeHtml(d.min_staff!=null?String(d.min_staff):'')}" placeholder="1"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Fixed Staff<input id="ies-fstaff" type="number" step="1" min="1" value="${escapeHtml(d.fixed_staff!=null?String(d.fixed_staff):'')}">
                    <span style="font-size:0.75rem;color:#6b7280;">Locks staff input to this number</span></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Staff Label<input id="ies-slabel" type="text" value="${escapeHtml(d.staff_label||'')}" placeholder="Number of Staff"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Minimum hours<input id="ies-mhours" type="number" step="0.5" min="0.5" value="${escapeHtml(d.min_hours!=null?String(d.min_hours):'')}"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Fixed Hours<input id="ies-fhours" type="number" step="0.5" min="0.5" value="${escapeHtml(d.fixed_hours!=null?String(d.fixed_hours):'')}">
                    <span style="font-size:0.75rem;color:#6b7280;">Locks hours input to this number</span></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Hours Label<input id="ies-hlabel" type="text" value="${escapeHtml(d.hours_label||'')}" placeholder="Hours Required"></label>
            </div>
            <div id="ies-rooms-wrap">${renderRoomsEditor('ies-rooms', d.rooms_config || null)}</div>
        </div>`;
        // bind rooms editor
        const re = bodyEl.querySelector('#ies-rooms');
        if (re) bindRoomsEditor(re);
        footerEl.innerHTML = `<button class="btn" type="button" onclick="closeItemEditModal()">Cancel</button><button class="btn btn-primary" type="button" id="ies-save-btn">${mode === 'tier-new' ? 'Add price level' : 'Save Changes'}</button>`;
        footerEl.querySelector('#ies-save-btn').addEventListener('click', async () => {
            const payload = {
                tier_name: document.getElementById('ies-name').value.trim(),
                hourly_rate: document.getElementById('ies-rate').value,
                equipment_fee: document.getElementById('ies-equip').value,
                detergent_fee: document.getElementById('ies-det').value,
                min_staff: document.getElementById('ies-mstaff').value,
                fixed_staff: document.getElementById('ies-fstaff').value,
                staff_label: document.getElementById('ies-slabel').value.trim(),
                min_hours: document.getElementById('ies-mhours').value,
                fixed_hours: document.getElementById('ies-fhours').value,
                hours_label: document.getElementById('ies-hlabel').value.trim(),
                rooms_config: collectRoomsConfig(bodyEl.querySelector('#ies-rooms'))
            };
            if (!payload.tier_name) { showToast('Please give this price level a name.', 'error'); return; }
            if (validatePriceField(payload.hourly_rate, 'Hourly rate') === false) return;
            if (validatePriceField(payload.equipment_fee, 'Equipment fee') === false) return;
            if (validatePriceField(payload.detergent_fee, 'Materials fee') === false) return;
            try {
                const url = mode === 'tier-new' ? `/admin/api/services/${serviceId}/pricing/tiers` : `/admin/api/pricing/tiers/${data.id}`;
                const method = mode === 'tier-new' ? 'POST' : 'PUT';
                const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
                const rb = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(rb.error || 'Unable to save tier.');
                closeItemEditModal();
                await loadServices(true);
                showToast(mode === 'tier-new' ? 'Price level added.' : 'Price level saved.', 'success');
            } catch(e) { showToast(e.message || 'Failed.', 'error'); }
        });

    } else if (mode === 'tenancy-new' || mode === 'tenancy-edit') {
        titleEl.textContent = mode === 'tenancy-new' ? 'Add Tenancy Rate' : 'Edit Tenancy Rate';
        const d = data || {};
        bodyEl.innerHTML = `
        <div style="display:grid;gap:0.85rem;">
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;"><span>Label <span style="color:#ef4444">*</span></span><input id="ies-label" type="text" value="${escapeHtml(d.label||'')}" required></label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Standard Price (£)<input id="ies-std" type="number" step="0.01" min="0" value="${escapeHtml(d.standard_price!=null?String(d.standard_price):'')}"></label>
                <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Deep Clean Price (£)<input id="ies-deep" type="number" step="0.01" min="0" value="${escapeHtml(d.deep_clean_price!=null?String(d.deep_clean_price):'')}"></label>
            </div>
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="ies-blocker" type="checkbox" ${d.is_blocker ? 'checked' : ''}> This rate is a blocker (prevents booking)</label>
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Blocker Message<input id="ies-bmsg" type="text" value="${escapeHtml(d.blocker_msg||'')}" placeholder="We need a site survey first."></label>
        </div>`;
        footerEl.innerHTML = `<button class="btn" type="button" onclick="closeItemEditModal()">Cancel</button><button class="btn btn-primary" type="button" id="ies-save-btn">${mode === 'tenancy-new' ? 'Add Rate' : 'Save Changes'}</button>`;
        footerEl.querySelector('#ies-save-btn').addEventListener('click', async () => {
            const payload = {
                label: document.getElementById('ies-label').value.trim(),
                standard_price: document.getElementById('ies-std').value,
                deep_clean_price: document.getElementById('ies-deep').value,
                is_blocker: document.getElementById('ies-blocker').checked ? 1 : 0,
                blocker_msg: document.getElementById('ies-bmsg').value.trim()
            };
            if (!payload.label) { showToast('Label is required.', 'error'); return; }
            try {
                const url = mode === 'tenancy-new' ? `/admin/api/services/${serviceId}/pricing/tenancy` : `/admin/api/pricing/tenancy/${data.id}`;
                const method = mode === 'tenancy-new' ? 'POST' : 'PUT';
                const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
                const rb = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(rb.error || 'Unable to save rate.');
                closeItemEditModal();
                await loadServices(true);
                showToast(mode === 'tenancy-new' ? 'Rate added.' : 'Rate saved.', 'success');
            } catch(e) { showToast(e.message || 'Failed.', 'error'); }
        });

    } else if (mode === 'item-new' || mode === 'item-edit') {
        titleEl.textContent = mode === 'item-new' ? 'Add Item' : 'Edit Item';
        const d = data || {};
        bodyEl.innerHTML = `
        <div style="display:grid;gap:0.85rem;">
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;"><span>Item Name <span style="color:#ef4444">*</span></span><input id="ies-iname" type="text" value="${escapeHtml(d.item_name||'')}" required></label>
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;"><span>Price (£) <span style="color:#ef4444">*</span></span><input id="ies-iprice" type="number" step="0.01" min="0" value="${escapeHtml(d.price!=null?String(d.price):'')}" required></label>
        </div>`;
        footerEl.innerHTML = `<button class="btn" type="button" onclick="closeItemEditModal()">Cancel</button><button class="btn btn-primary" type="button" id="ies-save-btn">${mode === 'item-new' ? 'Add Item' : 'Save Changes'}</button>`;
        footerEl.querySelector('#ies-save-btn').addEventListener('click', async () => {
            const payload = {
                item_name: document.getElementById('ies-iname').value.trim(),
                price: document.getElementById('ies-iprice').value
            };
            if (!payload.item_name) { showToast('Item name is required.', 'error'); return; }
            if (validatePriceField(payload.price, 'Price') === false) return;
            try {
                const url = mode === 'item-new' ? `/admin/api/services/${serviceId}/pricing/items` : `/admin/api/pricing/items/${data.id}`;
                const method = mode === 'item-new' ? 'POST' : 'PUT';
                const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
                const rb = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(rb.error || 'Unable to save item.');
                closeItemEditModal();
                await loadServices(true);
                showToast(mode === 'item-new' ? 'Item added.' : 'Item saved.', 'success');
            } catch(e) { showToast(e.message || 'Failed.', 'error'); }
        });

    } else if (mode === 'option-new' || mode === 'option-edit') {
        titleEl.textContent = mode === 'option-new' ? 'Add Option' : 'Edit Option';
        const d = data || {};
        bodyEl.innerHTML = `
        <div style="display:grid;gap:0.85rem;">
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;"><span>Label <span style="color:#ef4444">*</span></span><input id="ies-olabel" type="text" value="${escapeHtml(d.label||'')}" required></label>
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Price (£) <span style="color:#6b7280;font-weight:400;">(optional)</span><input id="ies-oprice" type="number" step="0.01" min="0" value="${escapeHtml(d.price!=null&&d.price!==''?String(d.price):'')}"></label>
            <label style="display:flex;flex-direction:column;gap:0.3rem;font-size:0.9rem;">Sort Order<input id="ies-osort" type="number" step="1" min="0" value="${escapeHtml(d.sort_order!=null?String(d.sort_order):'0')}"></label>
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="ies-oactive" type="checkbox" ${d.is_active || mode==='option-new' ? 'checked' : ''}> Active (visible to customers)</label>
        </div>`;
        footerEl.innerHTML = `<button class="btn" type="button" onclick="closeItemEditModal()">Cancel</button><button class="btn btn-primary" type="button" id="ies-save-btn">${mode === 'option-new' ? 'Add Option' : 'Save Changes'}</button>`;
        footerEl.querySelector('#ies-save-btn').addEventListener('click', async () => {
            const payload = {
                label: document.getElementById('ies-olabel').value.trim(),
                price: document.getElementById('ies-oprice').value,
                sort_order: document.getElementById('ies-osort').value,
                is_active: document.getElementById('ies-oactive').checked ? 1 : 0
            };
            if (!payload.label) { showToast('Label is required.', 'error'); return; }
            try {
                const url = mode === 'option-new' ? `/admin/api/services/${serviceId}/options` : `/admin/api/services/${serviceId}/options/${data.id}`;
                const method = mode === 'option-new' ? 'POST' : 'PUT';
                const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
                const rb = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(rb.error || 'Unable to save option.');
                closeItemEditModal();
                await loadServices(true);
                showToast(mode === 'option-new' ? 'Option added.' : 'Option saved.', 'success');
            } catch(e) { showToast(e.message || 'Failed.', 'error'); }
        });
    }

    modal.classList.add('open');
}

function renderStatusBadge(isActive) {
    const active = Boolean(isActive);
    const styles = active
        ? 'background:#dcfce7; color:#166534;'
        : 'background:#fee2e2; color:#991b1b;';
    const label = active ? 'Active' : 'Hidden';
    return `<span style="display:inline-flex; align-items:center; font-weight:600; font-size:0.85rem; border-radius:999px; padding:0.15rem 0.65rem; ${styles}">${label}</span>`;
}

function renderServiceCategoryBadge(category) {
    const normalized = String(category || 'one_time').toLowerCase();
    const isContract = normalized === 'contract' || normalized === 'contract_based';
    const styles = isContract
        ? 'background:#e0e7ff; color:#3730a3;'
        : 'background:#f1f5f9; color:#334155;';
    const label = isContract ? 'Contract-Based' : 'One-Time';
    return `<span style="display:inline-flex; align-items:center; font-weight:600; font-size:0.85rem; border-radius:999px; padding:0.15rem 0.65rem; ${styles}">${label}</span>`;
}

function truncateText(value, maxLength = 80) {
    if (!value) {
        return '';
    }
    const trimmed = String(value).trim();
    if (trimmed.length <= maxLength) {
        return trimmed;
    }
    return `${trimmed.slice(0, maxLength - 1).trim()}...`;
}

function formatCurrencyLabel(value) {
    if (value === null || value === undefined || value === '') {
        return 'Custom quote';
    }
    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
        return String(value);
    }
    return `£${numeric.toFixed(2)}`;
}

function sortServiceOptions(options) {
    return Array.isArray(options) ? [...options].sort((a, b) => {
        const orderA = Number(a.sort_order) || 0;
        const orderB = Number(b.sort_order) || 0;
        if (orderA === orderB) {
            return Number(a.id) - Number(b.id);
        }
        return orderA - orderB;
    }) : [];
}

function selectServiceForOptions(serviceId) {
    const numericId = Number(serviceId);
    if (!Number.isFinite(numericId)) {
        return;
    }
    const selected = (window.servicesData || []).find(service => Number(service.id) === numericId);
    if (!selected) {
        showToast('Service not found.', 'error');
        return;
    }
    serviceOptionsState.selectedServiceId = numericId;
    openPricingModal(numericId);
}

async function refreshSelectedServiceOptions() {
    if (!serviceOptionsState.selectedServiceId) {
        showToast('Select a service from the list first.', 'info');
        return;
    }
    await loadServices(true);
}

function renderTenancyRatesUI(service) {
    const rows = Array.isArray(service.tenancy_rates) ? service.tenancy_rates : [];
    const body = rows.length ? rows.map(rate => {
        const std = rate.standard_price ?? '';
        const deep = rate.deep_clean_price ?? '';
        const blocker = rate.is_blocker ? 'checked' : '';
        const blockerMsg = escapeHtml(rate.blocker_msg || '');
        return `
            <tr data-rate-id="${rate.id}">
                <td><input type="text" name="rate-label" value="${escapeHtml(rate.label || '')}" required></td>
                <td><input type="number" step="0.01" min="0" name="rate-standard" value="${escapeHtml(std === '' ? '' : String(std))}"></td>
                <td><input type="number" step="0.01" min="0" name="rate-deep" value="${escapeHtml(deep === '' ? '' : String(deep))}"></td>
                <td style="white-space:nowrap;">
                    <label style="display:flex; align-items:center; gap:0.35rem; font-weight:600;">
                        <input type="checkbox" name="rate-blocker" ${blocker}> Blocker
                    </label>
                    <input type="text" name="rate-blocker-msg" value="${blockerMsg}" placeholder="Blocker message" style="margin-top:0.35rem; width:100%;">
                </td>
                <td style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    <button class="btn btn-sm btn-primary" type="button" data-tenancy-action="save">Save</button>
                    <button class="btn btn-sm btn-danger" type="button" data-tenancy-action="delete">Delete</button>
                </td>
            </tr>
        `;
    }).join('') : '<tr><td colspan="5" style="text-align:center; padding:0.75rem; color:#6b7280;">No tenancy rates yet.</td></tr>';

    return `
        <div style="overflow:auto; margin-top:0.75rem;">
            <table style="width:100%; min-width:640px; border-collapse:separate; border-spacing:0;">
                <thead>
                    <tr>
                        <th>Label</th>
                        <th>Standard (£)</th>
                        <th>Deep (£)</th>
                        <th>Blocker</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>${body}</tbody>
            </table>
        </div>
        <form id="tenancy-add-form" style="margin-top:1rem; display:grid; gap:0.75rem;">
            <h4 style="margin:0;">Add Rate</h4>
            <div style="display:grid; gap:0.75rem; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));">
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Label<input type="text" name="label" required></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Standard (£)<input type="number" step="0.01" min="0" name="standard_price"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Deep (£)<input type="number" step="0.01" min="0" name="deep_clean_price"></label>
                <label style="display:flex; align-items:center; gap:0.4rem; font-weight:600;"><input type="checkbox" name="is_blocker"> Blocker</label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Blocker message<input type="text" name="blocker_msg" placeholder="We need a survey"></label>
            </div>
            <div style="display:flex; justify-content:flex-end;"><button class="btn btn-primary" type="submit">Add Rate</button></div>
        </form>`;
}

function renderRoomsEditor(containerId, existingRooms) {
    // existingRooms: array of {name, hours} or null
    const rooms = Array.isArray(existingRooms) ? existingRooms : [];
    return `<div class="rooms-editor" id="${containerId}" style="margin-top:0.75rem;border:1px solid #e5e7eb;border-radius:0.5rem;padding:0.75rem;background:#f9fafb;">
        <div style="font-size:0.82rem;font-weight:600;color:#374151;margin-bottom:0.5rem;">
            Room Types &amp; Hours
            <span style="font-weight:400;color:#6b7280;margin-left:0.5rem;">— each room type added here replaces the Hours input for customers</span>
        </div>
        <div class="rooms-list" style="display:flex;flex-direction:column;gap:0.35rem;margin-bottom:0.5rem;">
            ${rooms.map((r, i) => `
            <div class="room-row" style="display:flex;gap:0.5rem;align-items:center;">
                <input type="text" class="room-name" placeholder="e.g. Bedroom" value="${escapeHtml(r.name||'')}" style="flex:1;padding:0.35rem 0.5rem;border:1px solid #d1d5db;border-radius:0.4rem;font-size:0.85rem;">
                <input type="number" class="room-hours" placeholder="hrs" value="${r.hours||''}" min="0.5" step="0.5" style="width:70px;padding:0.35rem 0.5rem;border:1px solid #d1d5db;border-radius:0.4rem;font-size:0.85rem;" title="Hours per room">
                <button type="button" class="btn btn-sm btn-danger room-remove" style="padding:0.25rem 0.5rem;">✕</button>
            </div>`).join('')}
        </div>
        <button type="button" class="btn btn-sm room-add-btn" style="font-size:0.82rem;">+ Add Room Type</button>
        <p style="margin:0.4rem 0 0;font-size:0.78rem;color:#6b7280;">Leave empty to use a manual Hours input instead.</p>
    </div>`;
}

function collectRoomsConfig(editorEl) {
    const rows = editorEl ? editorEl.querySelectorAll('.room-row') : [];
    const result = [];
    rows.forEach(row => {
        const name = row.querySelector('.room-name').value.trim();
        const hrs = parseFloat(row.querySelector('.room-hours').value);
        if (name) result.push({ name, hours: isNaN(hrs) ? 0.5 : hrs });
    });
    return result.length ? result : null;
}

function bindRoomsEditor(editorEl) {
    editorEl.querySelector('.room-add-btn').addEventListener('click', () => {
        const list = editorEl.querySelector('.rooms-list');
        const row = document.createElement('div');
        row.className = 'room-row';
        row.style.cssText = 'display:flex;gap:0.5rem;align-items:center;';
        row.innerHTML = `<input type="text" class="room-name" placeholder="e.g. Bedroom" style="flex:1;padding:0.35rem 0.5rem;border:1px solid #d1d5db;border-radius:0.4rem;font-size:0.85rem;">
            <input type="number" class="room-hours" placeholder="hrs" min="0.5" step="0.5" style="width:70px;padding:0.35rem 0.5rem;border:1px solid #d1d5db;border-radius:0.4rem;font-size:0.85rem;" title="Hours per room">
            <button type="button" class="btn btn-sm btn-danger room-remove" style="padding:0.25rem 0.5rem;">✕</button>`;
        row.querySelector('.room-remove').addEventListener('click', () => row.remove());
        list.appendChild(row);
    });
    editorEl.querySelectorAll('.room-remove').forEach(btn => {
        btn.addEventListener('click', () => btn.closest('.room-row').remove());
    });
}

function renderDeepTierUI(service) {
    const rows = Array.isArray(service.pricing_tiers) ? service.pricing_tiers : [];
    const body = rows.length ? rows.map(tier => {
        const rate = tier.hourly_rate ?? '';
        const equip = tier.equipment_fee ?? '';
        const det = tier.detergent_fee ?? '';
        const minStaff = tier.min_staff ?? '';
        const minHours = tier.min_hours ?? '';
        const staffLabel = tier.staff_label ?? '';
        const hoursLabel = tier.hours_label ?? '';
        const fixedStaff = tier.fixed_staff ?? '';
        const fixedHours = tier.fixed_hours ?? '';
        const hasRooms = Array.isArray(tier.rooms_config) && tier.rooms_config.length > 0;
        return `
            <tr data-tier-id="${tier.id}">
                <td><input type="text" name="tier-name" value="${escapeHtml(tier.tier_name || '')}" required></td>
                <td><input type="number" step="0.01" min="0" name="tier-rate" value="${escapeHtml(rate === '' ? '' : String(rate))}"></td>
                <td><input type="number" step="1" min="1" name="tier-staff" value="${escapeHtml(minStaff === '' ? '' : String(minStaff))}" placeholder="1" title="Minimum — user cannot go below this"></td>
                <td><input type="number" step="1" min="1" name="tier-fixed-staff" value="${escapeHtml(fixedStaff === '' ? '' : String(fixedStaff))}" placeholder="Leave blank" title="Fixed — locks the input to this exact number"></td>
                <td><input type="text" name="tier-staff-label" value="${escapeHtml(staffLabel)}" placeholder="Number of Staff"></td>
                <td><input type="number" step="0.5" min="0.5" name="tier-hours" value="${escapeHtml(minHours === '' ? '' : String(minHours))}" placeholder="1" title="Minimum — user cannot go below this"></td>
                <td><input type="number" step="0.5" min="0.5" name="tier-fixed-hours" value="${escapeHtml(fixedHours === '' ? '' : String(fixedHours))}" placeholder="Leave blank" title="Fixed — locks the input to this exact number"></td>
                <td><input type="text" name="tier-hours-label" value="${escapeHtml(hoursLabel)}" placeholder="Hours Required"></td>
                <td><input type="number" step="0.01" min="0" name="tier-equip" value="${escapeHtml(equip === '' ? '' : String(equip))}"></td>
                <td><input type="number" step="0.01" min="0" name="tier-det" value="${escapeHtml(det === '' ? '' : String(det))}"></td>
                <td style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    <button class="btn btn-sm btn-primary" type="button" data-tier-action="save">Save</button>
                    <button class="btn btn-sm" type="button" data-tier-action="rooms" style="background:#f3f4f6;border:1px solid #d1d5db;">${hasRooms ? 'Rooms (' + tier.rooms_config.length + ')' : 'Rooms'}</button>
                    <button class="btn btn-sm btn-danger" type="button" data-tier-action="delete">Delete</button>
                </td>
            </tr>
            <tr class="tier-rooms-row" data-tier-rooms-for="${tier.id}" style="display:none;">
                <td colspan="11" style="padding:0 0.5rem 0.75rem;">
                    ${renderRoomsEditor('rooms-editor-' + tier.id, tier.rooms_config)}
                </td>
            </tr>`;
    }).join('') : '<tr><td colspan="11" style="text-align:center; padding:0.75rem; color:#6b7280;">No tiers yet.</td></tr>';

    return `
        <div style="overflow:auto; margin-top:0.75rem;">
            <table style="width:100%; min-width:1100px; border-collapse:separate; border-spacing:0;">
                <thead>
                    <tr>
                        <th>Name customers see</th>
                        <th>Hourly (£)</th>
                        <th>Min Staff</th>
                        <th>Fixed Staff</th>
                        <th>Staff Label</th>
                        <th>Min Hours</th>
                        <th>Fixed Hours</th>
                        <th>Hours Label</th>
                        <th>Equipment (£)</th>
                        <th>Detergent (£)</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>${body}</tbody>
            </table>
        </div>
        <p style="font-size:0.82rem; color:#6b7280; margin:0.5rem 0 0;">
            <strong>Min</strong> = customer can't go below. &nbsp;|&nbsp;
            <strong>Fixed</strong> = input locked completely. &nbsp;|&nbsp;
            <strong>Rooms</strong> = replaces Hours input with a room picker (hours calculated automatically).
        </p>
        <form id="tier-add-form" style="margin-top:1rem; display:grid; gap:0.75rem;">
            <h4 style="margin:0;">Add price level</h4>
            <div style="display:grid; gap:0.75rem; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));">
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Name<input type="text" name="tier_name" required></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Hourly (£)<input type="number" step="0.01" min="0" name="hourly_rate" required></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Min Staff<input type="number" step="1" min="1" name="min_staff" placeholder="1"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Fixed Staff<input type="number" step="1" min="1" name="fixed_staff" placeholder="Leave blank"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Staff Label<input type="text" name="staff_label" placeholder="Number of Staff"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Min Hours<input type="number" step="0.5" min="0.5" name="min_hours" placeholder="1"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Fixed Hours<input type="number" step="0.5" min="0.5" name="fixed_hours" placeholder="Leave blank"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Hours Label<input type="text" name="hours_label" placeholder="Hours Required"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Equipment (£)<input type="number" step="0.01" min="0" name="equipment_fee"></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Detergent (£)<input type="number" step="0.01" min="0" name="detergent_fee"></label>
            </div>
            <div id="new-tier-rooms-wrap">${renderRoomsEditor('rooms-editor-new', null)}</div>
            <div style="display:flex; justify-content:flex-end;"><button class="btn btn-primary" type="submit">Add price level</button></div>
        </form>`;
}

function renderItemizedUI(service) {
    const rows = Array.isArray(service.pricing_items) ? service.pricing_items : [];
    const body = rows.length ? rows.map(item => {
        const price = item.price ?? '';
        return `
            <tr data-item-id="${item.id}">
                <td><input type="text" name="item-name" value="${escapeHtml(item.item_name || '')}" required></td>
                <td><input type="number" step="0.01" min="0" name="item-price" value="${escapeHtml(price === '' ? '' : String(price))}" required></td>
                <td style="display:flex; gap:0.35rem; flex-wrap:wrap;">
                    <button class="btn btn-sm btn-primary" type="button" data-item-action="save">Save</button>
                    <button class="btn btn-sm btn-danger" type="button" data-item-action="delete">Delete</button>
                </td>
            </tr>
        `;
    }).join('') : '<tr><td colspan="3" style="text-align:center; padding:0.75rem; color:#6b7280;">No items yet.</td></tr>';

    return `
        <div style="overflow:auto; margin-top:0.75rem;">
            <table style="width:100%; min-width:520px; border-collapse:separate; border-spacing:0;">
                <thead><tr><th>Item</th><th>Price (£)</th><th>Actions</th></tr></thead>
                <tbody>${body}</tbody>
            </table>
        </div>
        <form id="item-add-form" style="margin-top:1rem; display:grid; gap:0.75rem;">
            <h4 style="margin:0;">Add Item</h4>
            <div style="display:grid; gap:0.75rem; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));">
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Name<input type="text" name="item_name" required></label>
                <label style="display:flex; flex-direction:column; gap:0.35rem; font-size:0.9rem;">Price (£)<input type="number" step="0.01" min="0" name="price" required></label>
            </div>
            <div style="display:flex; justify-content:flex-end;"><button class="btn btn-primary" type="submit">Add Item</button></div>
        </form>`;
}

function wireTenancyHandlers(panel, serviceId) {
    panel.querySelectorAll('[data-tenancy-action]').forEach(button => {
        const row = button.closest('tr[data-rate-id]');
        const rateId = row ? row.getAttribute('data-rate-id') : null;
        if (!row || !rateId) return;
        const action = button.getAttribute('data-tenancy-action');
        if (action === 'save') button.addEventListener('click', () => saveTenancyRate(row, rateId));
        if (action === 'delete') button.addEventListener('click', () => deleteTenancyRate(rateId));
    });
    const addForm = panel.querySelector('#tenancy-add-form');
    if (addForm) addForm.addEventListener('submit', event => handleCreateTenancyRate(event, serviceId));
}

function wireDeepTierHandlers(panel, serviceId) {
    panel.querySelectorAll('[data-tier-action]').forEach(button => {
        const row = button.closest('tr[data-tier-id]');
        const tierId = row ? row.getAttribute('data-tier-id') : null;
        if (!row || !tierId) return;
        const action = button.getAttribute('data-tier-action');
        if (action === 'save') button.addEventListener('click', () => saveTier(row, tierId));
        if (action === 'delete') button.addEventListener('click', () => deleteTier(tierId));
        if (action === 'rooms') {
            button.addEventListener('click', () => {
                const roomsRow = panel.querySelector(`tr[data-tier-rooms-for="${tierId}"]`);
                if (!roomsRow) return;
                const hidden = roomsRow.style.display === 'none';
                roomsRow.style.display = hidden ? 'table-row' : 'none';
                if (hidden) {
                    const editor = roomsRow.querySelector('.rooms-editor');
                    if (editor && !editor.dataset.bound) {
                        bindRoomsEditor(editor);
                        editor.dataset.bound = '1';
                    }
                }
            });
        }
    });
    // Bind new-tier rooms editor
    const newEditor = panel.querySelector('#rooms-editor-new');
    if (newEditor) bindRoomsEditor(newEditor);
    const addForm = panel.querySelector('#tier-add-form');
    if (addForm) addForm.addEventListener('submit', event => handleCreateTier(event, serviceId));
}

function wireItemizedHandlers(panel, serviceId) {
    panel.querySelectorAll('[data-item-action]').forEach(button => {
        const row = button.closest('tr[data-item-id]');
        const itemId = row ? row.getAttribute('data-item-id') : null;
        if (!row || !itemId) return;
        const action = button.getAttribute('data-item-action');
        if (action === 'save') button.addEventListener('click', () => saveItem(row, itemId));
        if (action === 'delete') button.addEventListener('click', () => deleteItem(itemId));
    });
    const addForm = panel.querySelector('#item-add-form');
    if (addForm) addForm.addEventListener('submit', event => handleCreateItem(event, serviceId));
}

function renderServiceOptionsPanel(service) { /* replaced by openPricingModal */ }

async function handleCreateServiceOption(event, serviceId) {
    event.preventDefault();
    const form = event.target;
    const payload = {
        label: (form.option_label.value || '').trim(),
        price: form.option_price.value,
        sort_order: form.option_sort.value,
        is_active: form.option_active.checked ? 1 : 0
    };

    if (!payload.label) {
        showToast('Option label is required.', 'error');
        return;
    }

    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Failed to add option.');
        }
        form.reset();
        form.option_active.checked = true;
        await loadServices(true);
        showToast('Option added.', 'success');
    } catch (error) {
        showToast(error.message || 'Unable to add option.', 'error');
    }
}

function serializeOptionRow(row) {
    const labelInput = row.querySelector('[name="option-label"]');
    const priceInput = row.querySelector('[name="option-price"]');
    const sortInput = row.querySelector('[name="option-sort"]');
    const activeInput = row.querySelector('[name="option-active"]');
    return {
        label: labelInput ? labelInput.value.trim() : '',
        price: priceInput ? priceInput.value : '',
        sort_order: sortInput ? sortInput.value : '',
        is_active: activeInput && activeInput.checked ? 1 : 0
    };
}

async function handleSaveServiceOption(button, serviceId) {
    const row = button.closest('tr[data-option-id]');
    if (!row) {
        return;
    }
    const optionId = Number(row.getAttribute('data-option-id'));
    const payload = serializeOptionRow(row);
    if (!payload.label) {
        showToast('Option label is required.', 'error');
        return;
    }
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options/${optionId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to save option.');
        }
        await loadServices(true);
        showToast('Option saved.', 'success');
    } catch (error) {
        showToast(error.message || 'Unable to save option.', 'error');
    }
}

async function handleDeleteServiceOption(button, serviceId) {
    const row = button.closest('tr[data-option-id]');
    if (!row) {
        return;
    }
    const optionId = Number(row.getAttribute('data-option-id'));
    if (!confirm('Delete this option?')) {
        return;
    }
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options/${optionId}`, {
            method: 'DELETE'
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Failed to delete option.');
        }
        await loadServices(true);
        showToast('Option deleted.', 'success');
    } catch (error) {
        showToast(error.message || 'Unable to delete option.', 'error');
    }
}

async function handleReorderOption(button, direction, serviceId) {
    const row = button.closest('tr[data-option-id]');
    if (!row) {
        return;
    }
    const optionId = Number(row.getAttribute('data-option-id'));
    const service = (window.servicesData || []).find(item => Number(item.id) === Number(serviceId));
    if (!service) {
        return;
    }
    const orderedOptions = sortServiceOptions(service.options || []);
    const currentIndex = orderedOptions.findIndex(option => Number(option.id) === optionId);
    if (currentIndex === -1) {
        return;
    }
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= orderedOptions.length) {
        return;
    }
    const orderIds = orderedOptions.map(option => Number(option.id));
    const [moved] = orderIds.splice(currentIndex, 1);
    orderIds.splice(targetIndex, 0, moved);
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/options/reorder`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: orderIds })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Unable to reorder options.');
        }
        await loadServices(true);
        showToast('Option order updated.', 'success');
    } catch (error) {
        showToast(error.message || 'Unable to reorder options.', 'error');
    }
}

async function handleCreateTenancyRate(event, serviceId) {
    event.preventDefault();
    const form = event.target;
    const payload = {
        label: (form.label.value || '').trim(),
        standard_price: form.standard_price.value,
        deep_clean_price: form.deep_clean_price.value,
        is_blocker: form.is_blocker.checked ? 1 : 0,
        blocker_msg: (form.blocker_msg.value || '').trim()
    };
    if (!payload.label) {
        showToast('Label is required.', 'error');
        return;
    }
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/pricing/tenancy`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to add rate.');
        form.reset();
        await loadServices(true);
        showToast('Rate added.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to add rate.', 'error');
    }
}

async function saveTenancyRate(row, rateId) {
    const payload = {
        label: row.querySelector('[name="rate-label"]').value.trim(),
        standard_price: row.querySelector('[name="rate-standard"]').value,
        deep_clean_price: row.querySelector('[name="rate-deep"]').value,
        is_blocker: row.querySelector('[name="rate-blocker"]').checked ? 1 : 0,
        blocker_msg: row.querySelector('[name="rate-blocker-msg"]').value.trim()
    };
    if (!payload.label) {
        showToast('Label is required.', 'error');
        return;
    }
    try {
        const res = await fetch(`/admin/api/pricing/tenancy/${rateId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to save rate.');
        await loadServices(true);
        showToast('Rate saved.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to save rate.', 'error');
    }
}

async function deleteTenancyRate(rateId) {
    if (!confirm('Delete this rate?')) return;
    try {
        const res = await fetch(`/admin/api/pricing/tenancy/${rateId}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to delete rate.');
        await loadServices(true);
        showToast('Rate deleted.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to delete rate.', 'error');
    }
}

function validatePriceField(value, label) {
    if (value === '' || value === null || value === undefined) return null; // optional
    const n = parseFloat(value);
    if (isNaN(n)) { showToast(`${label} must be a valid number.`, 'error'); return false; }
    if (n < 0) { showToast(`${label} cannot be negative.`, 'error'); return false; }
    return true;
}

async function handleCreateTier(event, serviceId) {
    event.preventDefault();
    const form = event.target;
    const newRoomsEditor = form.querySelector('#rooms-editor-new');
    const payload = {
        tier_name: (form.tier_name.value || '').trim(),
        hourly_rate: form.hourly_rate.value,
        min_staff: form.min_staff.value,
        fixed_staff: form.fixed_staff.value,
        staff_label: form.staff_label.value.trim(),
        min_hours: form.min_hours.value,
        fixed_hours: form.fixed_hours.value,
        hours_label: form.hours_label.value.trim(),
        equipment_fee: form.equipment_fee.value,
        detergent_fee: form.detergent_fee.value,
        rooms_config: collectRoomsConfig(newRoomsEditor)
    };
    if (!payload.tier_name) { showToast('Please give this price level a name.', 'error'); return; }
    if (validatePriceField(payload.hourly_rate, 'Hourly rate') === false) return;
    if (validatePriceField(payload.equipment_fee, 'Equipment fee') === false) return;
    if (validatePriceField(payload.detergent_fee, 'Materials fee') === false) return;
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/pricing/tiers`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to add tier.');
        form.reset();
        await loadServices(true);
        showToast('Price level added.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to add tier.', 'error');
    }
}

async function saveTier(row, tierId) {
    const roomsRow = row.closest('tbody') && row.closest('tbody').querySelector(`tr[data-tier-rooms-for="${tierId}"]`);
    const roomsEditor = roomsRow ? roomsRow.querySelector('.rooms-editor') : null;
    const payload = {
        tier_name: row.querySelector('[name="tier-name"]').value.trim(),
        hourly_rate: row.querySelector('[name="tier-rate"]').value,
        min_staff: row.querySelector('[name="tier-staff"]').value,
        fixed_staff: row.querySelector('[name="tier-fixed-staff"]').value,
        staff_label: row.querySelector('[name="tier-staff-label"]').value.trim(),
        min_hours: row.querySelector('[name="tier-hours"]').value,
        fixed_hours: row.querySelector('[name="tier-fixed-hours"]').value,
        hours_label: row.querySelector('[name="tier-hours-label"]').value.trim(),
        equipment_fee: row.querySelector('[name="tier-equip"]').value,
        detergent_fee: row.querySelector('[name="tier-det"]').value,
        rooms_config: collectRoomsConfig(roomsEditor)
    };
    if (!payload.tier_name) { showToast('Please give this price level a name.', 'error'); return; }
    if (validatePriceField(payload.hourly_rate, 'Hourly rate') === false) return;
    if (validatePriceField(payload.equipment_fee, 'Equipment fee') === false) return;
    if (validatePriceField(payload.detergent_fee, 'Materials fee') === false) return;
    try {
        const res = await fetch(`/admin/api/pricing/tiers/${tierId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to save tier.');
        await loadServices(true);
        showToast('Price level saved.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to save tier.', 'error');
    }
}

async function deleteTier(tierId) {
    if (!confirm('Delete this tier?')) return;
    try {
        const res = await fetch(`/admin/api/pricing/tiers/${tierId}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to delete tier.');
        await loadServices(true);
        showToast('Price level deleted.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to delete tier.', 'error');
    }
}

async function handleCreateItem(event, serviceId) {
    event.preventDefault();
    const form = event.target;
    const payload = {
        item_name: (form.item_name.value || '').trim(),
        price: form.price.value
    };
    if (!payload.item_name) { showToast('Item name is required.', 'error'); return; }
    if (validatePriceField(payload.price, 'Price') === false) return;
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/pricing/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to add item.');
        form.reset();
        await loadServices(true);
        showToast('Item added.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to add item.', 'error');
    }
}

async function saveItem(row, itemId) {
    const payload = {
        item_name: row.querySelector('[name="item-name"]').value.trim(),
        price: row.querySelector('[name="item-price"]').value
    };
    if (!payload.item_name) { showToast('Item name is required.', 'error'); return; }
    if (validatePriceField(payload.price, 'Price') === false) return;
    try {
        const res = await fetch(`/admin/api/pricing/items/${itemId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to save item.');
        await loadServices(true);
        showToast('Item saved.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to save item.', 'error');
    }
}

async function deleteItem(itemId) {
    if (!confirm('Delete this item?')) return;
    try {
        const res = await fetch(`/admin/api/pricing/items/${itemId}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Unable to delete item.');
        await loadServices(true);
        showToast('Item deleted.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to delete item.', 'error');
    }
}

async function loadTestimonials() {
    const res = await fetch('/api/testimonials?include_all=1');
    const data = await res.json();
    
    // Separate pending and approved
    const pending = data.filter(t => t.status === 'pending');
    const approved = data.filter(t => t.status === 'approved');
    
    // Render pending testimonials
    const pendingCard = document.getElementById('pending-testimonials-card');
    const pendingTbody = document.querySelector('#pending-testimonials-table tbody');
    const pendingCount = document.getElementById('pending-count');
    
    if (pending.length > 0) {
        pendingCard.style.display = 'block';
        pendingCount.textContent = pending.length;
        pendingTbody.innerHTML = pending.map(item => `
            <tr>
                <td><strong>${escapeHtml(item.name)}</strong></td>
                <td>${item.email ? escapeHtml(item.email) : '<em style="color:#9ca3af">Not provided</em>'}</td>
                <td>${renderStars(item.rating || 5)}</td>
                <td style="max-width: 300px;">${escapeHtml(item.message).substring(0, 100)}${item.message.length > 100 ? '...' : ''}</td>
                <td style="font-size: 0.85rem; color: #6b7280;">${formatDate(item.created_at)}</td>
                <td style="white-space: nowrap;">
                    <button class="btn btn-sm" style="background: #059669; color: white;" onclick="approveTestimonial(${item.id})">Approve</button>
                    <button class="btn btn-sm btn-danger" onclick="rejectTestimonial(${item.id})">Reject</button>
                </td>
            </tr>
        `).join('');
    } else {
        pendingCard.style.display = 'none';
    }
    
    // Render approved testimonials
    const tbody = document.querySelector('#testimonials-table tbody');
    tbody.innerHTML = approved.map(item => `
        <tr>
            <td>${item.id}</td>
            <td>${escapeHtml(item.name)}</td>
            <td>${renderStars(item.rating || 5)}</td>
            <td style="max-width: 300px;">${escapeHtml(item.message).substring(0, 50)}...</td>
            <td>${item.is_verified_customer ? '<span style="color: #059669; font-weight: 600;">Verified</span>' : '<span style="color: #9ca3af;">—</span>'}</td>
            <td>
                <button class="btn btn-sm btn-primary" onclick="editTestimonial(${item.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteTestimonial(${item.id})">Delete</button>
            </td>
        </tr>
    `).join('');
    window.testimonialsData = data;
}

function renderStars(rating) {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
        stars.push(i <= rating ? '★' : '☆');
    }
    return '<span style="color: #f59e0b; letter-spacing: 2px;">' + stars.join('') + '</span>';
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function approveTestimonial(id) {
    if (!confirm('Approve this testimonial? It will be displayed on the website.')) return;
    try {
        const res = await fetch(`/api/testimonials/approve/${id}`, { method: 'POST' });
        const result = await res.json();
        if (res.ok) {
            showToast('Testimonial approved!', 'success');
            loadTestimonials();
        } else {
            showToast(result.error || 'Failed to approve', 'error');
        }
    } catch (err) {
        showToast('Error approving testimonial', 'error');
    }
}

async function rejectTestimonial(id) {
    if (!confirm('Reject this testimonial? It will be permanently deleted.')) return;
    try {
        const res = await fetch(`/api/testimonials/reject/${id}`, { method: 'POST' });
        const result = await res.json();
        if (res.ok) {
            showToast('Testimonial rejected', 'success');
            loadTestimonials();
        } else {
            showToast(result.error || 'Failed to reject', 'error');
        }
    } catch (err) {
        showToast('Error rejecting testimonial', 'error');
    }
}

// Modals
function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) {
        return;
    }

    modal.classList.remove('open');

    if (id === 'service-modal') {
        setImagePreviewFromPath('service-image-preview', '');
    }
    if (id === 'job-position-modal') {
        setImagePreviewFromPath('job-image-preview', '');
    }

    window.setTimeout(unlockBodyScrollIfNeeded, 0);
}

// Toggle visibility of service config fields based on pricing model
function toggleServiceConfigFields() {
    const pricingModel = document.getElementById('service-pricing-model').value;
    const selectedCat = (document.querySelector('input[name="service_category"]:checked') || {}).value || 'one_time';
    const isContractLike = selectedCat === 'contract' || selectedCat === 'hybrid';
    // Sync hidden is_contract field (backend expects it for contract/hybrid)
    const isContractHidden = document.getElementById('service-is-contract');
    if (isContractHidden) isContractHidden.value = isContractLike ? '1' : '0';

    const tenancyConfig = document.getElementById('service-config-tenancy');
    const multiselectConfig = document.getElementById('service-config-multiselect');
    const discountConfig = document.getElementById('service-config-discount');
    const contractPricingConfig = document.getElementById('service-config-contract-pricing');
    const contractIntroConfig = document.getElementById('service-config-contract-intro');
    const roomCardsConfig = document.getElementById('service-config-room-cards');

    // Hide all config sections first
    if (tenancyConfig) tenancyConfig.style.display = 'none';
    if (multiselectConfig) multiselectConfig.style.display = 'none';
    if (discountConfig) discountConfig.style.display = 'none';
    if (contractPricingConfig) contractPricingConfig.style.display = 'none';
    if (contractIntroConfig) contractIntroConfig.style.display = 'none';
    if (roomCardsConfig) roomCardsConfig.style.display = 'none';

    if (isContractLike) {
        if (contractPricingConfig) contractPricingConfig.style.display = 'block';
        if (contractIntroConfig) contractIntroConfig.style.display = 'block';
        if (roomCardsConfig) roomCardsConfig.style.display = 'block';
        // Load room cards if a service is being edited
        const serviceId = document.getElementById('service-id')?.value;
        if (serviceId) loadRoomCards(serviceId);
    }

    // Survey — no config sections at all
    if (pricingModel === 'survey') return;

    // Show relevant config based on pricing model
    if (pricingModel === 'tenancy') {
        if (tenancyConfig) tenancyConfig.style.display = 'block';
    } else if (pricingModel === 'simple' || pricingModel === 'options') {
        if (multiselectConfig) multiselectConfig.style.display = 'block';
        if (discountConfig) discountConfig.style.display = 'block';
    } else if (pricingModel === 'itemized') {
        if (discountConfig) discountConfig.style.display = 'block';
    }
}

function isTruthyValue(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value == null) return false;
    const normalized = String(value).trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 't' || normalized === 'yes' || normalized === 'on';
}

// Service CRUD
function openServiceModal(id = null) {
    document.getElementById('service-modal').classList.add('open');
    lockBodyScroll();
    const submitBtn = document.querySelector('#service-form button[type="submit"]');
    const activeToggle = document.getElementById('service-active');
    const pricingModelSelect = document.getElementById('service-pricing-model');
    const isContractToggle = document.getElementById('service-is-contract');
    const categoryHidden = document.getElementById('service-category');
    const contractWeeklyInput = document.getElementById('service-contract-weekly');
    const contractFortnightlyInput = document.getElementById('service-contract-fortnightly');
    const contractMonthlyInput = document.getElementById('service-contract-monthly');

    // Config field elements
    const headerCol1 = document.getElementById('service-header-col1');
    const headerCol2 = document.getElementById('service-header-col2');
    const headerCol3 = document.getElementById('service-header-col3');
    const allowMultiselect = document.getElementById('service-allow-multiselect');

    // Contract intro field elements
    const contractSectionTitle = document.getElementById('service-contract-section-title');
    const contractSectionSubtitle = document.getElementById('service-contract-section-subtitle');
    const contractIntroTitle = document.getElementById('service-contract-intro-title');
    const contractIntroBody = document.getElementById('service-contract-intro-body');
    const contractTrustBody = document.getElementById('service-contract-trust-body');
    const contractContinuityBody = document.getElementById('service-contract-continuity-body');

    // Clear previous values
    document.getElementById('service-image-file').value = '';
    document.getElementById('service-existing-image').value = '';
    document.getElementById('room-cards-list').innerHTML = '';
    resetRoomCardForm();

    if (id) {
        const serviceCollection = Array.isArray(window.servicesData) ? window.servicesData : [];
        const service = serviceCollection.find(s => s.id == id);
        if (!service) {
            showToast('Selected service could not be loaded.', 'error');
            closeModal('service-modal');
            return;
        }
        document.getElementById('service-id').value = service.id;
        document.getElementById('service-title').value = service.title || '';
        document.getElementById('service-short-desc').value = service.short_description || (service.description || '').slice(0, 150);
        document.getElementById('service-desc').value = service.description || '';
        document.getElementById('service-price').value = service.price != null ? service.price : '';
        document.getElementById('service-discount-threshold').value = service.discount_threshold != null ? service.discount_threshold : '';
        document.getElementById('service-discount-percent').value = service.discount_percent != null ? service.discount_percent : '';
        document.getElementById('service-existing-image').value = service.image_path || '';
        if (pricingModelSelect) {
            const model = service.pricing_model || service.pricing_type || 'simple';
            pricingModelSelect.value = model;
        }
        // Set service type radio button
        const existingCat = String(service.service_category || '').toLowerCase();
        const catRadio = document.querySelector(`input[name="service_category"][value="${existingCat}"]`)
            || document.getElementById('scat-one-time');
        if (catRadio) catRadio.checked = true;
        const contractPlans = Array.isArray(service.contract_pricing_plans) ? service.contract_pricing_plans : [];
        const weekly = contractPlans.find(p => p && p.key === 'weekly');
        const fortnightly = contractPlans.find(p => p && p.key === 'fortnightly');
        const monthly = contractPlans.find(p => p && p.key === 'monthly');
        if (contractWeeklyInput) contractWeeklyInput.value = weekly && weekly.price != null ? weekly.price : '';
        if (contractFortnightlyInput) contractFortnightlyInput.value = fortnightly && fortnightly.price != null ? fortnightly.price : '';
        if (contractMonthlyInput) contractMonthlyInput.value = monthly && monthly.price != null ? monthly.price : '';
        if (activeToggle) {
            activeToggle.checked = isTruthyValue(service.is_active);
        }
        // Populate config fields
        if (headerCol1) headerCol1.value = service.table_header_col1 || 'Property Type';
        if (headerCol2) headerCol2.value = service.table_header_col2 || 'Standard Price';
        if (headerCol3) headerCol3.value = service.table_header_col3 || 'Upgrade Option';
        if (allowMultiselect) allowMultiselect.checked = isTruthyValue(service.allow_multiselect);

        // Populate contract intro fields
        if (contractSectionTitle) contractSectionTitle.value = service.contract_section_title || '';
        if (contractSectionSubtitle) contractSectionSubtitle.value = service.contract_section_subtitle || '';
        if (contractIntroTitle) contractIntroTitle.value = service.contract_intro_title || '';
        if (contractIntroBody) contractIntroBody.value = service.contract_intro_body || '';
        if (contractTrustBody) contractTrustBody.value = service.contract_trust_body || '';
        if (contractContinuityBody) contractContinuityBody.value = service.contract_continuity_body || '';

        // Trust / continuity images
        const trustImgExisting = document.getElementById('service-contract-trust-image-existing');
        const contImgExisting = document.getElementById('service-contract-continuity-image-existing');
        const removeTrust = document.getElementById('service-contract-remove-trust-image');
        const removeCont = document.getElementById('service-contract-remove-continuity-image');
        if (trustImgExisting) trustImgExisting.value = service.contract_trust_image || '';
        if (contImgExisting) contImgExisting.value = service.contract_continuity_image || '';
        if (removeTrust) removeTrust.value = 'false';
        if (removeCont) removeCont.value = 'false';
        // Show thumbs if images exist
        const trustPreview = document.getElementById('service-trust-image-preview');
        const trustThumb = document.getElementById('service-trust-image-thumb');
        if (trustPreview && trustThumb) {
            if (service.contract_trust_image) {
                trustThumb.src = normalizeMediaPath(service.contract_trust_image);
                trustPreview.style.display = 'block';
            } else {
                trustPreview.style.display = 'none';
                trustThumb.src = '';
            }
        }
        const contPreview = document.getElementById('service-continuity-image-preview');
        const contThumb = document.getElementById('service-continuity-image-thumb');
        if (contPreview && contThumb) {
            if (service.contract_continuity_image) {
                contThumb.src = normalizeMediaPath(service.contract_continuity_image);
                contPreview.style.display = 'block';
            } else {
                contPreview.style.display = 'none';
                contThumb.src = '';
            }
        }

        document.getElementById('service-modal-title').innerText = 'Edit Service';
        submitBtn.innerText = 'Save Changes';
        const imagePath = normalizeMediaPath(service.image_path || '');
        setImagePreviewFromPath('service-image-preview', imagePath);
    } else {
        document.getElementById('service-form').reset();
        document.getElementById('service-id').value = '';
        document.getElementById('service-short-desc').value = '';
        document.getElementById('service-discount-threshold').value = '';
        document.getElementById('service-discount-percent').value = '';
        document.getElementById('service-existing-image').value = '';
        if (pricingModelSelect) pricingModelSelect.value = 'simple';
        if (isContractToggle) isContractToggle.checked = false;
        if (categoryHidden) categoryHidden.value = 'one_time';
        if (contractWeeklyInput) contractWeeklyInput.value = '';
        if (contractFortnightlyInput) contractFortnightlyInput.value = '';
        if (contractMonthlyInput) contractMonthlyInput.value = '';
        if (activeToggle) activeToggle.checked = true;
        if (headerCol1) headerCol1.value = 'Property Type';
        if (headerCol2) headerCol2.value = 'Standard Price';
        if (headerCol3) headerCol3.value = 'Upgrade Option';
        if (allowMultiselect) allowMultiselect.checked = false;
        if (contractSectionTitle) contractSectionTitle.value = '';
        if (contractSectionSubtitle) contractSectionSubtitle.value = '';
        if (contractIntroTitle) contractIntroTitle.value = '';
        if (contractIntroBody) contractIntroBody.value = '';
        if (contractTrustBody) contractTrustBody.value = '';
        if (contractContinuityBody) contractContinuityBody.value = '';
        // Reset trust/continuity images
        const rTrustEx = document.getElementById('service-contract-trust-image-existing');
        const rContEx = document.getElementById('service-contract-continuity-image-existing');
        const rRmTrust = document.getElementById('service-contract-remove-trust-image');
        const rRmCont = document.getElementById('service-contract-remove-continuity-image');
        if (rTrustEx) rTrustEx.value = '';
        if (rContEx) rContEx.value = '';
        if (rRmTrust) rRmTrust.value = 'false';
        if (rRmCont) rRmCont.value = 'false';
        const rTrustPrev = document.getElementById('service-trust-image-preview');
        const rContPrev = document.getElementById('service-continuity-image-preview');
        if (rTrustPrev) rTrustPrev.style.display = 'none';
        if (rContPrev) rContPrev.style.display = 'none';

        document.getElementById('service-modal-title').innerText = 'Add Service';
        submitBtn.innerText = 'Add Service';
        setImagePreviewFromPath('service-image-preview', '');
        const defaultCat = document.getElementById('scat-one-time');
        if (defaultCat) defaultCat.checked = true;
    }

    // Toggle config field visibility
    toggleServiceConfigFields();
}

document.getElementById('service-form').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('service-id').value;
    const form = document.getElementById('service-form');
    const formData = new FormData(form);
    formData.delete('is_active');
    formData.set('is_active', document.getElementById('service-active').checked ? '1' : '0');
    // is_contract is synced by toggleServiceConfigFields via the hidden input
    const selectedCat = (document.querySelector('input[name="service_category"]:checked') || {}).value || 'one_time';
    formData.set('is_contract', (selectedCat === 'contract' || selectedCat === 'hybrid') ? '1' : '0');

    const url = id ? `/api/services/edit/${id}` : '/api/services/add';
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            body: formData // Fetch automatically sets Content-Type to multipart/form-data
        });

        if (res.ok) {
            showToast(id ? 'Service updated successfully!' : 'Service added successfully!', 'success');
            closeModal('service-modal');
            await loadServices(true);
        } else {
            const err = await res.json();
            showToast('Error: ' + (err.error || 'Failed to save service'), 'error');
        }
    } catch (error) {
        showToast('Network error: ' + error.message, 'error');
    }
};

function editService(id) {
    openServiceModal(id);
}

async function deleteService(id) {
    const service = (window.servicesData || []).find(s => Number(s.id) === Number(id)) || {};
    const name = escapeHtml(service.name || service.title || 'this service');
    let usage = {};
    try {
        const res = await fetch(`/admin/api/services/${id}/usage`);
        usage = res.ok ? await res.json() : {};
    } catch (_) { usage = {}; }

    const live = isTruthyValue(service.is_active);
    if (usage.bookings || usage.contract_clients) {
        const parts = [];
        if (usage.bookings) parts.push(`<strong>${usage.bookings}</strong> booking${usage.bookings === 1 ? '' : 's'}`);
        if (usage.contract_clients) parts.push(`<strong>${usage.contract_clients}</strong> contract client${usage.contract_clients === 1 ? '' : 's'}`);
        const choice = await confirmDialog({
            title: `Can't delete ${name}`,
            message: `<p>This service has ${parts.join(' and ')}. Deleting it would break those records, so it can't be deleted.</p>` +
                     (live ? '<p>You can <strong>hide</strong> it instead: it disappears from the website but stays in your records, and you can show it again any time.</p>'
                           : '<p>It is already hidden from the website.</p>'),
            confirmText: '',
            cancelText: 'Close',
            extraText: live ? 'Hide from website' : ''
        });
        if (choice === 'extra') await setServiceVisibility(id, false);
        return;
    }

    const priceCount = (usage.options || 0) + (usage.tiers || 0) + (usage.items || 0) + (usage.tenancy_rates || 0);
    const confirmed = await confirmDialog({
        title: `Delete ${name}?`,
        message: `<p>This permanently removes the service${priceCount ? ` and its <strong>${priceCount}</strong> price entr${priceCount === 1 ? 'y' : 'ies'}` : ''}${usage.room_cards ? ` and <strong>${usage.room_cards}</strong> room card${usage.room_cards === 1 ? '' : 's'}` : ''}. This can't be undone.</p>` +
                 (live ? '<p>If you might offer it again, <strong>hide</strong> it instead.</p>' : ''),
        confirmText: 'Delete permanently',
        danger: true,
        extraText: live ? 'Hide instead' : ''
    });
    if (confirmed === 'extra') { await setServiceVisibility(id, false); return; }
    if (confirmed !== true) return;

    try {
        const res = await fetch(`/api/services/delete/${id}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(body.error || 'Failed to delete service');
        }
        if (Number(serviceOptionsState.selectedServiceId) === Number(id)) {
            serviceOptionsState.selectedServiceId = null;
            closePricingModal();
        }
        await loadServices(true);
        showToast('Service deleted.', 'success');
    } catch (error) {
        showToast(error.message || 'Failed to delete service', 'error');
    }
}

// Room Cards CRUD (for contract services)
async function loadRoomCards(serviceId) {
    const listEl = document.getElementById('room-cards-list');
    if (!listEl || !serviceId) return;
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/room-cards`);
        const cards = await res.json();
        if (!Array.isArray(cards) || cards.length === 0) {
            listEl.innerHTML = '<p style="color:#6b7280; font-size:0.85rem; text-align:center;">No room cards yet. Add one below.</p>';
            return;
        }
        listEl.innerHTML = cards.map(c => {
            const imgTag = c.image_path ? `<img src="${normalizeMediaPath(c.image_path)}" alt="${escapeHtml(c.room_name)}">` : '';
            return `<div class="room-card-item" data-card-id="${c.id}">
                ${imgTag}
                <div style="flex:1; min-width:0;">
                    <strong>${escapeHtml(c.room_name)}</strong>
                    <small style="display:block; color:#6b7280;">${escapeHtml(c.card_key)} &middot; Order: ${c.sort_order}</small>
                </div>
                <div class="room-card-actions">
                    <button type="button" class="btn btn-sm" onclick="editRoomCard(${c.id}, ${serviceId})">Edit</button>
                    <button type="button" class="btn btn-sm btn-danger" onclick="deleteRoomCard(${c.id}, ${serviceId})">Del</button>
                </div>
            </div>`;
        }).join('');
    } catch (e) {
        listEl.innerHTML = '<p style="color:#991b1b; font-size:0.85rem;">Failed to load room cards.</p>';
    }
}

async function saveRoomCard() {
    const serviceId = document.getElementById('service-id')?.value;
    if (!serviceId) {
        showToast('Save the service first before adding room cards.', 'error');
        return;
    }
    const editId = document.getElementById('room-card-edit-id')?.value;
    const formData = new FormData();
    formData.set('card_key', (document.getElementById('room-card-key')?.value || '').trim());
    formData.set('room_name', (document.getElementById('room-card-name')?.value || '').trim());
    formData.set('lifestyle_copy', (document.getElementById('room-card-copy')?.value || '').trim());
    formData.set('sort_order', document.getElementById('room-card-order')?.value || '0');
    const imageFile = document.getElementById('room-card-image')?.files?.[0];
    if (imageFile) formData.set('image', imageFile);
    const removeImage = document.getElementById('room-card-remove-image')?.value;
    if (removeImage === 'true') formData.set('remove_image', 'true');
    const existingImage = document.getElementById('room-card-existing-image')?.value;
    if (existingImage) formData.set('existing_image', existingImage);

    if (!formData.get('card_key') || !formData.get('room_name') || !formData.get('lifestyle_copy')) {
        showToast('Card key, room name, and description are required.', 'error');
        return;
    }

    try {
        const url = editId ? `/admin/api/services/room-cards/${editId}` : `/admin/api/services/${serviceId}/room-cards`;
        const method = editId ? 'PUT' : 'POST';
        const res = await fetch(url, { method, body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save card');
        showToast(editId ? 'Card updated.' : 'Card added.', 'success');
        resetRoomCardForm();
        await loadRoomCards(serviceId);
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function editRoomCard(cardId, serviceId) {
    try {
        const res = await fetch(`/admin/api/services/${serviceId}/room-cards`);
        const cards = await res.json();
        const card = cards.find(c => c.id === cardId);
        if (!card) return;
        document.getElementById('room-card-edit-id').value = card.id;
        document.getElementById('room-card-key').value = card.card_key || '';
        document.getElementById('room-card-name').value = card.room_name || '';
        document.getElementById('room-card-copy').value = card.lifestyle_copy || '';
        document.getElementById('room-card-order').value = card.sort_order || 0;
        document.getElementById('room-card-existing-image').value = card.image_path || '';
        const preview = document.getElementById('room-card-image-preview');
        const thumb = document.getElementById('room-card-image-thumb');
        const removeFlag = document.getElementById('room-card-remove-image');
        if (card.image_path && preview && thumb) {
            thumb.src = normalizeMediaPath(card.image_path);
            preview.style.display = 'block';
            if (removeFlag) removeFlag.value = 'false';
        } else if (preview) {
            preview.style.display = 'none';
        }
        document.querySelector('#room-card-form-wrap .btn-primary').textContent = 'Update Card';
        document.getElementById('room-card-form-wrap').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
        showToast('Failed to load card for editing.', 'error');
    }
}

function removeRoomCardImage() {
    const preview = document.getElementById('room-card-image-preview');
    const removeFlag = document.getElementById('room-card-remove-image');
    const existingField = document.getElementById('room-card-existing-image');
    if (preview) preview.style.display = 'none';
    if (removeFlag) removeFlag.value = 'true';
    if (existingField) existingField.value = '';
    const fileInput = document.getElementById('room-card-image');
    if (fileInput) fileInput.value = '';
}

async function deleteRoomCard(cardId, serviceId) {
    if (!confirm('Delete this room card?')) return;
    try {
        const res = await fetch(`/admin/api/services/room-cards/${cardId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete card');
        showToast('Card deleted.', 'success');
        await loadRoomCards(serviceId);
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function resetRoomCardForm() {
    const el = id => document.getElementById(id);
    if (el('room-card-edit-id')) el('room-card-edit-id').value = '';
    if (el('room-card-key')) el('room-card-key').value = '';
    if (el('room-card-name')) el('room-card-name').value = '';
    if (el('room-card-copy')) el('room-card-copy').value = '';
    if (el('room-card-order')) el('room-card-order').value = '0';
    if (el('room-card-image')) el('room-card-image').value = '';
    if (el('room-card-existing-image')) el('room-card-existing-image').value = '';
    if (el('room-card-remove-image')) el('room-card-remove-image').value = 'false';
    if (el('room-card-image-preview')) el('room-card-image-preview').style.display = 'none';
    const btn = document.querySelector('#room-card-form-wrap .btn-primary');
    if (btn) btn.textContent = 'Add Card';
}

// Testimonial CRUD
function openTestimonialModal(id = null) {
    document.getElementById('testimonial-modal').classList.add('open');
    lockBodyScroll();
    const submitBtn = document.querySelector('#testimonial-form button[type="submit"]');

    if (id) {
        const t = window.testimonialsData.find(s => s.id == id);
        if (t) {
            document.getElementById('testimonial-id').value = t.id;
            document.getElementById('testimonial-name').value = t.name;
            document.getElementById('testimonial-message').value = t.message;
            document.getElementById('testimonial-image').value = t.image_url;
            document.getElementById('testimonial-modal-title').innerText = 'Edit Testimonial';
            submitBtn.innerText = 'Save Changes';
        }
    } else {
        document.getElementById('testimonial-form').reset();
        document.getElementById('testimonial-id').value = '';
        document.getElementById('testimonial-modal-title').innerText = 'Add Testimonial';
        submitBtn.innerText = 'Add Testimonial';
    }
}

document.getElementById('testimonial-form').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('testimonial-id').value;
    const data = {
        name: document.getElementById('testimonial-name').value,
        message: document.getElementById('testimonial-message').value,
        image_url: document.getElementById('testimonial-image').value
    };

    const url = id ? `/api/testimonials/edit/${id}` : '/api/testimonials/add';
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            showToast(id ? 'Testimonial updated successfully!' : 'Testimonial added successfully!', 'success');
            closeModal('testimonial-modal');
            loadTestimonials();
        } else {
            const err = await res.json();
            showToast('Error: ' + (err.error || 'Failed to save testimonial'), 'error');
        }
    } catch (error) {
        showToast('Network error: ' + error.message, 'error');
    }
};

function editTestimonial(id) {
    openTestimonialModal(id);
}

async function deleteTestimonial(id) {
    if (confirm('Are you sure you want to delete this testimonial?')) {
        const res = await fetch(`/api/testimonials/delete/${id}`, { method: 'DELETE' });
        if (res.ok) {
            loadTestimonials();
            showToast('Testimonial deleted.', 'success');
        } else {
            showToast('Failed to delete testimonial', 'error');
        }
    }
}

async function loadJobPositions() {
    const res = await fetch('/api/job-positions');
    const data = await res.json();
    const tbody = document.querySelector('#positions-table tbody');
    tbody.innerHTML = data.map(item => `
        <tr>
            <td>${item.id}</td>
            <td>${item.title}</td>
            <td>${item.description ? item.description.substring(0, 60) : '—'}</td>
            <td>
                <button class="btn btn-sm btn-primary" onclick="editJobPosition(${item.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteJobPosition(${item.id})">Delete</button>
            </td>
        </tr>
    `).join('');
    window.jobPositionsData = data;
}

function openJobPositionModal(id = null) {
    document.getElementById('job-position-modal').classList.add('open');
    lockBodyScroll();
    document.getElementById('job-position-form').reset();
    document.getElementById('job-position-id').value = '';
    document.getElementById('job-position-image').value = '';
    document.getElementById('job-position-existing-image').value = '';
    const submitBtn = document.querySelector('#job-position-form button[type="submit"]');

    if (id) {
        const job = (window.jobPositionsData || []).find(j => j.id == id);
        if (job) {
            document.getElementById('job-position-id').value = job.id;
            document.getElementById('job-position-title').value = job.title;
            document.getElementById('job-position-description').value = job.description;
            document.getElementById('job-position-existing-image').value = job.image_path || '';
            document.getElementById('job-position-modal-title').innerText = 'Edit Job Position';
            submitBtn.innerText = 'Save Changes';
            const jobImagePath = normalizeMediaPath(job.image_path || '');
            setImagePreviewFromPath('job-image-preview', jobImagePath);
        }
    } else {
        document.getElementById('job-position-modal-title').innerText = 'Add Job Position';
        submitBtn.innerText = 'Add Job';
        setImagePreviewFromPath('job-image-preview', '');
    }
}

document.getElementById('job-position-form').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('job-position-id').value;
    const form = document.getElementById('job-position-form');
    const formData = new FormData(form);
    const url = id ? `/api/job-positions/edit/${id}` : '/api/job-positions/add';
    const method = id ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method: method,
            body: formData
        });

        if (res.ok) {
            showToast(id ? 'Job position updated successfully!' : 'Job position added successfully!', 'success');
            closeModal('job-position-modal');
            loadJobPositions();
        } else {
            const err = await res.json();
            showToast('Error: ' + (err.error || 'Failed to save job position'), 'error');
        }
    } catch (error) {
        showToast('Network error: ' + error.message, 'error');
    }
};

function editJobPosition(id) {
    openJobPositionModal(id);
}

async function deleteJobPosition(id) {
    if (confirm('Are you sure you want to delete this job position?')) {
        const res = await fetch(`/api/job-positions/delete/${id}`, { method: 'DELETE' });
        if (res.ok) {
            loadJobPositions();
            showToast('Job position deleted.', 'success');
        } else {
            showToast('Failed to delete job position', 'error');
        }
    }
}

// Initial Load (silent: the "refreshed" toast is only for the Refresh button)
loadRequests(false);
loadEmailSettings();
refreshAnalytics(false);
loadTravelSettings();

// ============================================
// LIVE DASHBOARD - Real-time Polling Engine
// ============================================

let liveDashboardInterval = null;
let liveAnalyticsInterval = null;
let lastLiveData = null;
let lastAnalyticsData = null;
let knownRequestIds = new Set();
const LIVE_POLL_INTERVAL = 5000; // 5 seconds
const ANALYTICS_POLL_INTERVAL = 10000; // 10 seconds for analytics (less frequent)

// Notification sound (soft ding)
const notificationSound = new Audio('data:audio/wav;base64,UklGRl9vT19teleXWXZlZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YU' + 'tvT19' + 'AAAAAAA==');
notificationSound.volume = 0.3;

// ============================================
// LIVE ANALYTICS POLLING
// ============================================

async function fetchLiveAnalytics() {
    try {
        const period = document.getElementById('analytics-period')?.value || '30';
        const res = await fetch(`/admin/api/analytics/live?days=${period}`, {
            credentials: 'same-origin'
        });
        if (!res.ok) throw new Error('Failed to fetch analytics');
        return await res.json();
    } catch (err) {
        console.error('Live analytics error:', err);
        return null;
    }
}

function updateAnalyticsValue(selector, newValue, prefix = '', suffix = '') {
    const el = document.querySelector(selector);
    if (!el) return;
    
    const displayValue = `${prefix}${newValue}${suffix}`;
    if (el.textContent !== displayValue) {
        el.textContent = displayValue;
        flashElement(el.closest('.analytics-card') || el);
    }
}

function updateAnalyticsField(fieldName, newValue) {
    const el = document.querySelector(`[data-analytics-field="${fieldName}"]`);
    if (!el) return;
    
    const displayValue = String(newValue);
    if (el.textContent !== displayValue) {
        el.textContent = displayValue;
        flashElement(el.closest('.analytics-card') || el);
    }
}

function applyLiveAnalytics(data) {
    if (!data) return;

    // Update period metrics
    if (data.period) {
        updateAnalyticsField('visits', data.period.visits);
        updateAnalyticsField('service_views', data.period.service_views);
        updateAnalyticsField('bookings', data.period.bookings);
        updateAnalyticsField('job_applications', data.period.job_applications);
        updateAnalyticsField('contact_submissions', data.period.contact_submissions);
        updateAnalyticsField('conversion_rate', data.period.conversion_rate == null ? '—' : `${data.period.conversion_rate}%`);
    }

    // Update revenue
    if (data.revenue) {
        updateAnalyticsValue('#revenue-period', data.revenue.period.toFixed(2), '£');
        updateAnalyticsValue('#revenue-today', data.revenue.today.toFixed(2), '£');
        updateAnalyticsValue('#revenue-week', data.revenue.week.toFixed(2), '£');
        updateAnalyticsValue('#revenue-month', data.revenue.month.toFixed(2), '£');
    }

    // Update funnel
    if (data.funnel) {
        const funnelEl = (id) => document.getElementById(id);
        
        const updateFunnel = (id, value) => {
            const el = funnelEl(id);
            if (el && el.textContent !== String(value)) {
                el.textContent = value;
                flashElement(el.closest('.funnel-step') || el);
            }
        };

        updateFunnel('funnel-visits', data.funnel.visits);
        updateFunnel('funnel-views', data.funnel.views);
        updateFunnel('funnel-requests', data.funnel.requests);
        updateFunnel('funnel-confirmed', data.funnel.confirmed);
        updateFunnel('funnel-completed', data.funnel.completed);

        // Calculate rates
        const viewRate = data.funnel.visits > 0 
            ? ((data.funnel.requests / data.funnel.visits) * 100).toFixed(1) 
            : 0;
        const completionRate = data.funnel.visits > 0 
            ? ((data.funnel.completed / data.funnel.visits) * 100).toFixed(1) 
            : 0;

        const viewRateEl = funnelEl('funnel-view-rate');
        const completionRateEl = funnelEl('funnel-completion-rate');
        if (viewRateEl) viewRateEl.textContent = `${viewRate}%`;
        if (completionRateEl) completionRateEl.textContent = `${completionRate}%`;
    }
}

async function pollLiveAnalytics() {
    const data = await fetchLiveAnalytics();
    if (!data) return;

    // Check for significant changes that warrant a chart refresh
    if (lastAnalyticsData) {
        const oldBookings = lastAnalyticsData.period?.bookings || 0;
        const newBookings = data.period?.bookings || 0;
        
        // If bookings changed, reload charts (infrequently)
        if (newBookings !== oldBookings) {
            // Silently refresh charts in background
            loadChartData().catch(() => {});
        }
    }

    applyLiveAnalytics(data);
    lastAnalyticsData = data;
}

function createLiveIndicator() {
    // Remove existing indicator if any
    const existing = document.querySelector('.live-indicator');
    if (existing) existing.remove();

    const indicator = document.createElement('div');
    indicator.className = 'live-indicator';
    indicator.id = 'live-indicator';
    indicator.innerHTML = `
        <span class="live-indicator__dot"></span>
        <span>LIVE</span>
    `;
    document.body.appendChild(indicator);
    return indicator;
}

function updateLiveIndicator(status = 'ok') {
    const indicator = document.getElementById('live-indicator');
    if (!indicator) return;

    if (status === 'error') {
        indicator.classList.add('live-indicator--error');
        indicator.querySelector('span:last-child').textContent = 'OFFLINE';
    } else {
        indicator.classList.remove('live-indicator--error');
        indicator.querySelector('span:last-child').textContent = 'LIVE';
    }
}

function flashElement(element) {
    if (!element) return;
    element.classList.remove('flash-update');
    void element.offsetWidth; // Trigger reflow
    element.classList.add('flash-update');
}

function playNotificationSound() {
    try {
        notificationSound.currentTime = 0;
        notificationSound.play().catch(() => {}); // Ignore autoplay restrictions
    } catch (e) {}
}

function showBrowserNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/static/favicon.ico' });
    }
}

async function fetchLiveStats() {
    try {
        const res = await fetch('/admin/api/dashboard/live-stats', {
            credentials: 'same-origin'
        });
        if (!res.ok) throw new Error('Failed to fetch');
        const data = await res.json();
        updateLiveIndicator('ok');
        return data;
    } catch (err) {
        console.error('Live stats error:', err);
        updateLiveIndicator('error');
        return null;
    }
}

function updateStatusCounts(counts) {
    if (!counts) return;

    const statusMap = {
        'pending': 'requests-summary-pending',
        'in_progress': 'requests-summary-in_progress',
        'completed': 'requests-summary-completed',
        'cancelled': 'requests-summary-cancelled',
        'survey_needed': 'requests-summary-survey_needed'
    };

    for (const [status, elementId] of Object.entries(statusMap)) {
        const el = document.getElementById(elementId);
        if (el) {
            const newValue = counts[status] || 0;
            const currentValue = parseInt(el.textContent, 10) || 0;
            
            if (newValue !== currentValue) {
                el.textContent = newValue;
                flashElement(el.closest('.request-overview__item') || el);
            }
        }
    }
}

function detectNewRequests(recentRequests) {
    if (!recentRequests || !Array.isArray(recentRequests)) return [];

    const newRequests = [];
    for (const req of recentRequests) {
        if (!knownRequestIds.has(req.id)) {
            newRequests.push(req);
            knownRequestIds.add(req.id);
        }
    }
    return newRequests;
}

function detectStatusChanges(recentRequests) {
    if (!lastLiveData || !lastLiveData.recent_requests) return [];

    const changes = [];
    const oldMap = new Map(lastLiveData.recent_requests.map(r => [r.id, r.status]));

    for (const req of recentRequests) {
        const oldStatus = oldMap.get(req.id);
        if (oldStatus && oldStatus !== req.status) {
            changes.push({ id: req.id, ref_id: req.ref_id, oldStatus, newStatus: req.status });
        }
    }
    return changes;
}

function highlightTableRow(requestId, className) {
    // Find row by request ID in the table
    const rows = document.querySelectorAll('#requests-table-body tr');
    for (const row of rows) {
        const refCell = row.querySelector('td:nth-child(2)'); // Client column often has ref
        const actionBtn = row.querySelector('[onclick*="openRequestModal"]');
        if (actionBtn) {
            const onclickStr = actionBtn.getAttribute('onclick') || '';
            const match = onclickStr.match(/openRequestModal\((\d+)/);
            if (match && parseInt(match[1], 10) === requestId) {
                row.classList.remove(className);
                void row.offsetWidth;
                row.classList.add(className);
                return row;
            }
        }
    }
    return null;
}

async function pollLiveDashboard() {
    const data = await fetchLiveStats();
    if (!data) return;

    // Initialize known IDs on first run
    if (!lastLiveData && data.recent_requests) {
        data.recent_requests.forEach(r => knownRequestIds.add(r.id));
    }

    // Update status counts with flash animation
    updateStatusCounts(data.counts);

    // Detect new requests
    const newRequests = detectNewRequests(data.recent_requests || []);
    if (newRequests.length > 0 && lastLiveData) {
        // New request(s) came in!
        playNotificationSound();
        
        for (const req of newRequests) {
            showBrowserNotification(
                'New Request',
                `${req.name} - ${req.service_name || req.request_type}`
            );
        }

        // Reload the requests table to show new entries
        await loadRequests(false);
        
        // Flash the new rows
        setTimeout(() => {
            for (const req of newRequests) {
                highlightTableRow(req.id, 'new-request-row');
            }
        }, 200);
    }

    // Detect status changes
    const statusChanges = detectStatusChanges(data.recent_requests || []);
    if (statusChanges.length > 0) {
        // Reload table to reflect changes
        await loadRequests(false);
        
        // Highlight changed rows
        setTimeout(() => {
            for (const change of statusChanges) {
                const row = highlightTableRow(change.id, 'status-changed');
                if (row) {
                    // Update the status badge in the row if visible
                    const statusSelect = row.querySelector('select');
                    if (statusSelect) {
                        statusSelect.value = change.newStatus;
                    }
                }
            }
        }, 200);
    }

    // Store for next comparison
    lastLiveData = data;
}

function initLiveDashboard() {
    // Create live indicator
    createLiveIndicator();

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }

    // Initial poll - requests
    pollLiveDashboard();

    // Initial poll - analytics
    pollLiveAnalytics();

    // Start polling intervals
    if (liveDashboardInterval) {
        clearInterval(liveDashboardInterval);
    }
    liveDashboardInterval = setInterval(pollLiveDashboard, LIVE_POLL_INTERVAL);

    // Start analytics polling (less frequent)
    if (liveAnalyticsInterval) {
        clearInterval(liveAnalyticsInterval);
    }
    liveAnalyticsInterval = setInterval(pollLiveAnalytics, ANALYTICS_POLL_INTERVAL);

    console.log('Live Dashboard activated - requests polling every', LIVE_POLL_INTERVAL / 1000, 's, analytics every', ANALYTICS_POLL_INTERVAL / 1000, 's');
}

// Start live dashboard
initLiveDashboard();
