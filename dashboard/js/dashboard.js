/**
 * Smart Home Energy Monitor - Dashboard JavaScript
 * Real-time energy monitoring and visualization
 */

// ============================================================
// Configuration
// ============================================================

const CONFIG = {
    apiUrl: 'http://localhost:5000',
    updateInterval: 2000,
    chartPoints: 30,
    currency: 'PKR'
};

// ============================================================
// State
// ============================================================

let socket = null;
let charts = {};
let currentData = {
    rooms: {},
    totalPower: 0,
    totalCurrent: 0,
    voltage: 220
};
let chartData = {
    labels: [],
    power: []
};
let alerts = [];

// ============================================================
// Initialization
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    console.log('⚡ Smart Home Energy Monitor - Initializing...');

    initializeNavigation();
    initializeCharts();
    initializeEventListeners();
    connectWebSocket();
    startDataPolling();
    updateDateTime();
    setInterval(updateDateTime, 1000);

    console.log('✅ Dashboard initialized');
});

// ============================================================
// Navigation
// ============================================================

function initializeNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    const viewAllLinks = document.querySelectorAll('.view-all');
    const menuToggle = document.getElementById('menu-toggle');
    const sidebar = document.querySelector('.sidebar');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = link.dataset.page;
            navigateTo(page);
            if (window.innerWidth <= 992) {
                sidebar.classList.remove('open');
            }
        });
    });

    viewAllLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = link.dataset.page;
            navigateTo(page);
        });
    });

    if (menuToggle) {
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('open');
        });
    }

    // Alert badge click
    const alertBadge = document.getElementById('alert-badge');
    if (alertBadge) {
        alertBadge.addEventListener('click', () => navigateTo('alerts'));
    }
}

function navigateTo(page) {
    // Update nav links
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.toggle('active', link.dataset.page === page);
    });

    // Update pages
    document.querySelectorAll('.page').forEach(p => {
        p.classList.toggle('active', p.id === `${page}-page`);
    });

    // Update title
    const pageTitle = document.getElementById('page-title');
    if (pageTitle) {
        pageTitle.textContent = page.charAt(0).toUpperCase() + page.slice(1);
    }

    // Load page-specific data
    switch (page) {
        case 'analytics':
            loadAnalyticsData();
            break;
        case 'billing':
            loadBillingData();
            break;
        case 'alerts':
            loadAlerts();
            break;
        case 'rooms':
            loadRoomsDetail();
            break;
    }
}

// ============================================================
// WebSocket Connection
// ============================================================

function connectWebSocket() {
    if (typeof io === 'undefined') {
        console.warn('Socket.IO not available, using polling only');
        return;
    }

    try {
        socket = io(CONFIG.apiUrl, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionDelay: 3000
        });

        socket.on('connect', () => {
            console.log('🔌 WebSocket connected');
            updateConnectionStatus(true);
        });

        socket.on('disconnect', () => {
            console.log('🔌 WebSocket disconnected');
            updateConnectionStatus(false);
        });

        socket.on('energy_update', (data) => {
            handleEnergyUpdate(data);
        });

    } catch (error) {
        console.error('WebSocket error:', error);
    }
}

function updateConnectionStatus(connected) {
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.getElementById('connection-text');

    if (statusDot) {
        statusDot.classList.toggle('connected', connected);
    }
    if (statusText) {
        statusText.textContent = connected ? 'Connected' : 'Disconnected';
    }
}

// ============================================================
// Data Polling
// ============================================================

function startDataPolling() {
    fetchEnergyData();
    setInterval(fetchEnergyData, CONFIG.updateInterval);
}

async function fetchEnergyData() {
    try {
        const response = await fetch(`${CONFIG.apiUrl}/api/readings`);
        if (response.ok) {
            const data = await response.json();
            handleEnergyUpdate(data);
            updateConnectionStatus(true);
        }
    } catch (error) {
        console.warn('Fetch error, using simulated data');
        handleEnergyUpdate(generateSimulatedData());
    }
}

function generateSimulatedData() {
    const hour = new Date().getHours();
    const rooms = {
        living_room: generateRoomData('Living Room', '🛋️', 400, hour),
        kitchen: generateRoomData('Kitchen', '🍳', 500, hour),
        bedroom_master: generateRoomData('Master Bedroom', '🛏️', 300, hour),
        bedroom_kids: generateRoomData('Kids Bedroom', '🧒', 150, hour),
        bathroom: generateRoomData('Bathroom', '🚿', 200, hour),
        garage: generateRoomData('Garage', '🚗', 100, hour),
        outdoor: generateRoomData('Outdoor', '🌳', 80, hour)
    };

    let totalPower = 0;
    Object.values(rooms).forEach(room => {
        totalPower += room.total_power_watts;
    });

    return {
        rooms,
        total_power_watts: totalPower,
        total_current_amps: totalPower / 220,
        voltage: 220,
        timestamp: new Date().toISOString(),
        alerts: []
    };
}

function generateRoomData(name, icon, basePower, hour) {
    const factor = getTimeFactor(hour);
    const power = basePower * factor * (0.8 + Math.random() * 0.4);

    return {
        room_name: name,
        icon: icon,
        total_power_watts: Math.round(power * 100) / 100,
        total_current_amps: Math.round((power / 220) * 1000) / 1000,
        appliances: []
    };
}

function getTimeFactor(hour) {
    if (hour >= 6 && hour < 9) return 0.8;      // Morning
    if (hour >= 9 && hour < 17) return 0.5;     // Day (low)
    if (hour >= 17 && hour < 22) return 1.0;    // Evening (peak)
    return 0.3;                                  // Night
}

// ============================================================
// Data Handling
// ============================================================

function handleEnergyUpdate(data) {
    currentData = {
        rooms: data.rooms || {},
        totalPower: data.total_power_watts || 0,
        totalCurrent: data.total_current_amps || 0,
        voltage: data.voltage || 220
    };

    if (data.alerts && data.alerts.length > 0) {
        alerts = [...alerts, ...data.alerts];
        updateAlertBadge();
    }

    updateDashboard();
    updatePowerChart();
}

function updateDashboard() {
    // Summary cards
    const totalPowerEl = document.getElementById('total-power');
    if (totalPowerEl) {
        totalPowerEl.textContent = Math.round(currentData.totalPower);
    }

    // Calculate today's energy (estimated)
    const hourlyKwh = currentData.totalPower / 1000;
    const todayEnergy = hourlyKwh * new Date().getHours();
    const todayEnergyEl = document.getElementById('today-energy');
    if (todayEnergyEl) {
        todayEnergyEl.textContent = todayEnergy.toFixed(2);
    }

    // Calculate today's cost
    const rate = 25; // PKR per kWh
    const todayCost = todayEnergy * rate;
    const todayCostEl = document.getElementById('today-cost');
    if (todayCostEl) {
        todayCostEl.textContent = todayCost.toFixed(2);
    }

    // Voltage
    const voltageEl = document.getElementById('voltage');
    if (voltageEl) {
        voltageEl.textContent = currentData.voltage;
    }

    // Peak status
    const hour = new Date().getHours();
    const isPeak = hour >= 18 && hour < 22;
    const peakStatus = document.getElementById('peak-status');
    if (peakStatus) {
        peakStatus.textContent = isPeak ? 'Peak Hours' : 'Normal';
        peakStatus.classList.toggle('peak', isPeak);
    }

    // Update rooms grid
    updateRoomsGrid();
    updateRoomPieChart();
    updateTopConsumers();
}

function updateRoomsGrid() {
    const grid = document.getElementById('rooms-grid');
    if (!grid) return;

    let html = '';
    let maxPower = 0;

    // Find max power for percentage calculation
    Object.values(currentData.rooms).forEach(room => {
        if (room.total_power_watts > maxPower) {
            maxPower = room.total_power_watts;
        }
    });

    Object.entries(currentData.rooms).forEach(([id, room]) => {
        const percentage = maxPower > 0 ? (room.total_power_watts / maxPower * 100) : 0;

        html += `
            <div class="room-card" data-room="${id}">
                <div class="room-icon">${room.icon}</div>
                <div class="room-name">${room.room_name}</div>
                <div class="room-power">${Math.round(room.total_power_watts)}<span class="unit">W</span></div>
                <div class="room-bar">
                    <div class="room-bar-fill" style="width: ${percentage}%"></div>
                </div>
            </div>
        `;
    });

    grid.innerHTML = html;

    // Add click handlers
    grid.querySelectorAll('.room-card').forEach(card => {
        card.addEventListener('click', () => {
            navigateTo('rooms');
        });
    });
}

function updateTopConsumers() {
    const list = document.getElementById('consumers-list');
    if (!list) return;

    // Collect all appliances
    let consumers = [];
    Object.entries(currentData.rooms).forEach(([id, room]) => {
        if (room.appliances) {
            room.appliances.forEach(app => {
                if (app.power_watts > 0) {
                    consumers.push({
                        name: app.name,
                        room: room.room_name,
                        power: app.power_watts
                    });
                }
            });
        } else {
            // If no appliances, create a placeholder
            consumers.push({
                name: room.room_name,
                room: 'Combined',
                power: room.total_power_watts
            });
        }
    });

    // Sort and take top 5
    consumers.sort((a, b) => b.power - a.power);
    consumers = consumers.slice(0, 5);

    let html = '';
    consumers.forEach((consumer, index) => {
        html += `
            <div class="consumer-item">
                <div class="consumer-rank">${index + 1}</div>
                <div class="consumer-info">
                    <div class="consumer-name">${consumer.name}</div>
                    <div class="consumer-location">${consumer.room}</div>
                </div>
                <div class="consumer-power">${Math.round(consumer.power)}W</div>
            </div>
        `;
    });

    list.innerHTML = html;
}

// ============================================================
// Charts
// ============================================================

function initializeCharts() {
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js not available');
        return;
    }

    const chartDefaults = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false }
        },
        scales: {
            x: {
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#8899a6' }
            },
            y: {
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: '#8899a6' },
                beginAtZero: true
            }
        }
    };

    // Power chart
    const powerCtx = document.getElementById('power-chart');
    if (powerCtx) {
        charts.power = new Chart(powerCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Power (W)',
                    data: [],
                    borderColor: '#00d4aa',
                    backgroundColor: 'rgba(0, 212, 170, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2
                }]
            },
            options: chartDefaults
        });
    }

    // Room pie chart
    const pieCtx = document.getElementById('room-pie-chart');
    if (pieCtx) {
        charts.roomPie = new Chart(pieCtx, {
            type: 'doughnut',
            data: {
                labels: [],
                datasets: [{
                    data: [],
                    backgroundColor: [
                        '#00d4aa', '#00a8ff', '#f39c12', '#e74c3c',
                        '#9b59b6', '#1abc9c', '#34495e'
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#8899a6', padding: 12 }
                    }
                }
            }
        });
    }
}

function updatePowerChart() {
    if (!charts.power) return;

    const now = new Date();
    const timeLabel = now.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    chartData.labels.push(timeLabel);
    chartData.power.push(currentData.totalPower);

    if (chartData.labels.length > CONFIG.chartPoints) {
        chartData.labels.shift();
        chartData.power.shift();
    }

    charts.power.data.labels = chartData.labels;
    charts.power.data.datasets[0].data = chartData.power;
    charts.power.update('none');
}

function updateRoomPieChart() {
    if (!charts.roomPie) return;

    const labels = [];
    const data = [];

    Object.values(currentData.rooms).forEach(room => {
        labels.push(room.room_name);
        data.push(Math.round(room.total_power_watts));
    });

    charts.roomPie.data.labels = labels;
    charts.roomPie.data.datasets[0].data = data;
    charts.roomPie.update('none');
}

// ============================================================
// Analytics Page
// ============================================================

async function loadAnalyticsData() {
    try {
        // Load hourly data
        const hourlyRes = await fetch(`${CONFIG.apiUrl}/api/analytics/hourly`);
        if (hourlyRes.ok) {
            const hourlyData = await hourlyRes.json();
            updateHourlyChart(hourlyData);
        }

        // Load weekly data
        const weeklyRes = await fetch(`${CONFIG.apiUrl}/api/analytics/weekly`);
        if (weeklyRes.ok) {
            const weeklyData = await weeklyRes.json();
            updateWeeklyChart(weeklyData);
        }

        // Load monthly data
        const monthlyRes = await fetch(`${CONFIG.apiUrl}/api/analytics/monthly`);
        if (monthlyRes.ok) {
            const monthlyData = await monthlyRes.json();
            updateMonthlyChart(monthlyData);
        }

        // Load tips
        const tipsRes = await fetch(`${CONFIG.apiUrl}/api/tips`);
        if (tipsRes.ok) {
            const tips = await tipsRes.json();
            updateTips(tips);
        }

    } catch (error) {
        console.warn('Analytics load error:', error);
        loadSimulatedAnalytics();
    }
}

function loadSimulatedAnalytics() {
    // Simulated hourly data
    const hourlyData = [];
    for (let i = 0; i < 24; i++) {
        hourlyData.push({
            hour: i,
            label: `${i.toString().padStart(2, '0')}:00`,
            power_watts: 1000 + Math.sin(i / 24 * Math.PI * 2) * 500 + Math.random() * 300,
            is_peak: i >= 18 && i < 22
        });
    }
    updateHourlyChart(hourlyData);

    // Simulated weekly data
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weeklyData = days.map((day, i) => ({
        day,
        kwh: 15 + Math.random() * 10,
        cost: (15 + Math.random() * 10) * 25
    }));
    updateWeeklyChart(weeklyData);

    // Simulated monthly data
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyData = months.map(month => ({
        month,
        kwh: 400 + Math.random() * 200,
        cost: (400 + Math.random() * 200) * 25
    }));
    updateMonthlyChart(monthlyData);

    // Simulated tips
    updateTips([
        {
            category: 'standby',
            title: 'Reduce Standby Power',
            description: 'Use power strips to fully disconnect devices when not in use.',
            potential_savings: '15 kWh/month'
        },
        {
            category: 'timing',
            title: 'Shift High-Power Tasks',
            description: 'Run appliances during off-peak hours (before 6 PM or after 10 PM).',
            potential_savings: '12.50 PKR/kWh saved'
        },
        {
            category: 'cooling',
            title: 'Optimize AC Settings',
            description: 'Set AC to 24-26°C. Each degree lower increases energy use by 3-5%.',
            potential_savings: '10-15% on cooling'
        }
    ]);
}

function updateHourlyChart(data) {
    const ctx = document.getElementById('hourly-chart');
    if (!ctx) return;

    if (charts.hourly) charts.hourly.destroy();

    const colors = data.map(d => d.is_peak ? 'rgba(255, 184, 0, 0.8)' : 'rgba(0, 212, 170, 0.8)');

    charts.hourly = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.map(d => d.label),
            datasets: [{
                label: 'Power (W)',
                data: data.map(d => Math.round(d.power_watts)),
                backgroundColor: colors,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#8899a6' } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8899a6' } }
            }
        }
    });
}

function updateWeeklyChart(data) {
    const ctx = document.getElementById('weekly-chart');
    if (!ctx) return;

    if (charts.weekly) charts.weekly.destroy();

    charts.weekly = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.map(d => d.day),
            datasets: [{
                label: 'Energy (kWh)',
                data: data.map(d => d.kwh.toFixed(1)),
                backgroundColor: 'rgba(0, 168, 255, 0.8)',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#8899a6' } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8899a6' } }
            }
        }
    });
}

function updateMonthlyChart(data) {
    const ctx = document.getElementById('monthly-chart');
    if (!ctx) return;

    if (charts.monthly) charts.monthly.destroy();

    charts.monthly = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => d.month),
            datasets: [{
                label: 'Energy (kWh)',
                data: data.map(d => d.kwh.toFixed(0)),
                borderColor: '#9b59b6',
                backgroundColor: 'rgba(155, 89, 182, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#8899a6' } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8899a6' } }
            }
        }
    });
}

function updateTips(tips) {
    const list = document.getElementById('tips-list');
    if (!list) return;

    let html = '';
    tips.forEach(tip => {
        html += `
            <div class="tip-item">
                <div class="tip-category">${tip.category}</div>
                <div class="tip-title">${tip.title}</div>
                <div class="tip-description">${tip.description}</div>
                <div class="tip-savings">💰 ${tip.potential_savings}</div>
            </div>
        `;
    });

    list.innerHTML = html;
}

// ============================================================
// Billing Page
// ============================================================

async function loadBillingData() {
    try {
        const response = await fetch(`${CONFIG.apiUrl}/api/billing`);
        if (response.ok) {
            const data = await response.json();
            updateBillingUI(data);
        }
    } catch (error) {
        console.warn('Billing load error:', error);
        // Use simulated data
        updateBillingUI({
            period_start: '2024-12-01',
            period_end: '2024-12-31',
            days_elapsed: new Date().getDate(),
            days_remaining: 31 - new Date().getDate(),
            current_usage_kwh: 180.5,
            estimated_usage_kwh: 450,
            current_cost: 4512.5,
            estimated_cost: 11250,
            rate_per_kwh: 25,
            currency: 'PKR',
            is_peak_hour: new Date().getHours() >= 18 && new Date().getHours() < 22
        });
    }
}

function updateBillingUI(data) {
    // Period
    const periodEl = document.getElementById('billing-period');
    if (periodEl) {
        periodEl.textContent = `${data.period_start} to ${data.period_end}`;
    }

    // Usage and costs
    const currentUsageEl = document.getElementById('current-usage');
    if (currentUsageEl) currentUsageEl.textContent = data.current_usage_kwh.toFixed(2);

    const currentBillEl = document.getElementById('current-bill');
    if (currentBillEl) currentBillEl.textContent = data.current_cost.toFixed(2);

    const estimatedBillEl = document.getElementById('estimated-bill');
    if (estimatedBillEl) estimatedBillEl.textContent = data.estimated_cost.toFixed(2);

    // Progress
    const daysTotal = data.days_elapsed + data.days_remaining;
    const progressPercentage = (data.days_elapsed / daysTotal) * 100;

    const daysProgressEl = document.getElementById('days-progress');
    if (daysProgressEl) daysProgressEl.textContent = `${data.days_elapsed}/${daysTotal}`;

    const progressBarEl = document.getElementById('days-progress-bar');
    if (progressBarEl) progressBarEl.style.width = `${progressPercentage}%`;

    // Rates
    const standardRateEl = document.getElementById('standard-rate');
    if (standardRateEl) standardRateEl.textContent = `${data.rate_per_kwh.toFixed(2)} ${data.currency}/kWh`;

    const peakRateEl = document.getElementById('peak-rate');
    if (peakRateEl) peakRateEl.textContent = `${(data.rate_per_kwh * 1.5).toFixed(2)} ${data.currency}/kWh`;

    const currentRateEl = document.getElementById('current-rate');
    if (currentRateEl) {
        const rate = data.is_peak_hour ? data.rate_per_kwh * 1.5 : data.rate_per_kwh;
        currentRateEl.textContent = `${rate.toFixed(2)} ${data.currency}/kWh`;
    }

    // Cost chart
    updateCostChart();
}

function updateCostChart() {
    const ctx = document.getElementById('cost-chart');
    if (!ctx) return;

    if (charts.cost) charts.cost.destroy();

    // Generate last 7 days
    const days = [];
    const costs = [];
    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        days.push(date.toLocaleDateString('en-US', { weekday: 'short' }));
        costs.push(Math.round(400 + Math.random() * 200));
    }

    charts.cost = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: days,
            datasets: [{
                label: 'Cost (PKR)',
                data: costs,
                backgroundColor: 'rgba(243, 156, 18, 0.8)',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#8899a6' } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8899a6' } }
            }
        }
    });
}

// ============================================================
// Rooms Detail Page
// ============================================================

function loadRoomsDetail() {
    const grid = document.getElementById('rooms-detail-grid');
    if (!grid) return;

    let html = '';

    Object.entries(currentData.rooms).forEach(([id, room]) => {
        html += `
            <div class="card room-detail-card">
                <div class="room-detail-header">
                    <div class="room-detail-icon">${room.icon}</div>
                    <div class="room-detail-info">
                        <h3>${room.room_name}</h3>
                        <div class="room-detail-power">
                            Current: <span>${Math.round(room.total_power_watts)}W</span> |
                            ${room.total_current_amps.toFixed(2)}A
                        </div>
                    </div>
                </div>
                <div class="appliances-list">
                    ${generateAppliancesList(room)}
                </div>
            </div>
        `;
    });

    grid.innerHTML = html;
}

function generateAppliancesList(room) {
    if (!room.appliances || room.appliances.length === 0) {
        // Generate simulated appliances
        const appliances = [
            { name: 'Main Load', power_watts: room.total_power_watts * 0.6, is_active: true },
            { name: 'Lighting', power_watts: room.total_power_watts * 0.2, is_active: true },
            { name: 'Standby', power_watts: room.total_power_watts * 0.2, is_active: false }
        ];

        return appliances.map(app => `
            <div class="appliance-item">
                <div class="appliance-info">
                    <div class="appliance-status ${app.is_active ? 'active' : ''}"></div>
                    <div class="appliance-name">${app.name}</div>
                </div>
                <div class="appliance-power">${Math.round(app.power_watts)}W</div>
            </div>
        `).join('');
    }

    return room.appliances.map(app => `
        <div class="appliance-item">
            <div class="appliance-info">
                <div class="appliance-status ${app.is_active ? 'active' : ''}"></div>
                <div class="appliance-name">${app.name}</div>
            </div>
            <div class="appliance-power">${Math.round(app.power_watts)}W</div>
        </div>
    `).join('');
}

// ============================================================
// Alerts
// ============================================================

function loadAlerts() {
    const list = document.getElementById('alerts-list');
    if (!list) return;

    if (alerts.length === 0) {
        list.innerHTML = `
            <div class="alert-item info">
                <div class="alert-icon">ℹ️</div>
                <div class="alert-content">
                    <div class="alert-title">No Alerts</div>
                    <div class="alert-message">Your energy consumption is within normal parameters.</div>
                </div>
            </div>
        `;
        return;
    }

    let html = '';
    alerts.slice().reverse().forEach(alert => {
        const icon = alert.severity === 'warning' ? '⚠️' :
                    alert.severity === 'error' ? '🚨' : 'ℹ️';

        html += `
            <div class="alert-item ${alert.severity} ${!alert.read ? 'unread' : ''}">
                <div class="alert-icon">${icon}</div>
                <div class="alert-content">
                    <div class="alert-title">${alert.title}</div>
                    <div class="alert-message">${alert.message}</div>
                </div>
                <div class="alert-time">${formatTime(alert.timestamp)}</div>
            </div>
        `;
    });

    list.innerHTML = html;
}

function updateAlertBadge() {
    const badge = document.getElementById('alert-count');
    if (badge) {
        const unreadCount = alerts.filter(a => !a.read).length;
        badge.textContent = unreadCount;
        badge.style.display = unreadCount > 0 ? 'block' : 'none';
    }
}

// ============================================================
// Settings & Event Listeners
// ============================================================

function initializeEventListeners() {
    // Mark all alerts read
    const markReadBtn = document.getElementById('mark-all-read');
    if (markReadBtn) {
        markReadBtn.addEventListener('click', () => {
            alerts.forEach(a => a.read = true);
            updateAlertBadge();
            loadAlerts();
            showNotification('All alerts marked as read', 'success');
        });
    }

    // Test connection
    const testBtn = document.getElementById('test-connection');
    if (testBtn) {
        testBtn.addEventListener('click', async () => {
            try {
                const response = await fetch(`${CONFIG.apiUrl}/api/readings`);
                if (response.ok) {
                    showNotification('Connection successful!', 'success');
                } else {
                    showNotification('Connection failed', 'error');
                }
            } catch (error) {
                showNotification('Cannot reach server', 'error');
            }
        });
    }

    // Save settings
    const saveBtn = document.getElementById('save-settings');
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const settings = {
                rate: document.getElementById('setting-rate')?.value,
                threshold: document.getElementById('setting-threshold')?.value,
                theme: document.getElementById('setting-theme')?.value
            };
            localStorage.setItem('energy_settings', JSON.stringify(settings));

            // Apply theme
            if (settings.theme === 'light') {
                document.body.classList.add('light-theme');
            } else {
                document.body.classList.remove('light-theme');
            }

            showNotification('Settings saved!', 'success');
        });
    }

    // Theme change
    const themeSelect = document.getElementById('setting-theme');
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            document.body.classList.toggle('light-theme', e.target.value === 'light');
        });
    }

    // Load saved settings
    loadSettings();
}

function loadSettings() {
    const saved = localStorage.getItem('energy_settings');
    if (saved) {
        const settings = JSON.parse(saved);

        if (settings.rate) {
            const rateEl = document.getElementById('setting-rate');
            if (rateEl) rateEl.value = settings.rate;
        }
        if (settings.threshold) {
            const thresholdEl = document.getElementById('setting-threshold');
            if (thresholdEl) thresholdEl.value = settings.threshold;
        }
        if (settings.theme === 'light') {
            document.body.classList.add('light-theme');
            const themeEl = document.getElementById('setting-theme');
            if (themeEl) themeEl.value = 'light';
        }
    }
}

// ============================================================
// Utilities
// ============================================================

function updateDateTime() {
    const now = new Date();

    const dateEl = document.getElementById('current-date');
    if (dateEl) {
        dateEl.textContent = now.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
        });
    }

    const timeEl = document.getElementById('current-time');
    if (timeEl) {
        timeEl.textContent = now.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    }
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function showNotification(message, type = 'info') {
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();

    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button class="notification-close">&times;</button>
    `;

    document.body.appendChild(notification);

    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.remove();
    });

    setTimeout(() => {
        if (notification.parentNode) {
            notification.classList.add('fade-out');
            setTimeout(() => notification.remove(), 300);
        }
    }, 4000);
}

// Export for debugging
window.EnergyMonitor = {
    currentData,
    charts,
    CONFIG,
    navigateTo,
    showNotification
};

console.log('⚡ Smart Home Energy Monitor loaded. Debug: window.EnergyMonitor');
