// SUPABASE INITIALIZATION
const SUPABASE_URL = "https://zaelrlljmfjxizmabukg.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0QHNOoup5jQH_PI14-sHow_S3GAQtbJ";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// GLOBAL APP STATE
let currentUser = null;
let currentProfile = null;
let currentReportId = null;

// DOM ELEMENTS
const loginScreen = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');

// INITIALIZATION
document.addEventListener('DOMContentLoaded', async () => {
    populateYearDropdowns();
    populateMonthDropdowns();
    setupEventListeners();
    await checkExistingSession();
});

function populateYearDropdowns() {
    const currentYear = new Date().getFullYear();
    const yearSelects = [
        document.getElementById('dash-filter-year'),
        document.getElementById('report-year')
    ];

    yearSelects.forEach(select => {
        if (!select) return;
        select.innerHTML = '';
        for (let y = currentYear - 2; y <= currentYear + 2; y++) {
            const opt = document.createElement('option');
            opt.value = y;
            opt.textContent = y;
            if (y === currentYear) opt.selected = true;
            select.appendChild(opt);
        }
    });
}

function populateMonthDropdowns() {
    const monthSelect = document.getElementById('report-month');
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    monthSelect.innerHTML = '';
    months.forEach((m, idx) => {
        const opt = document.createElement('option');
        opt.value = idx + 1;
        opt.textContent = m;
        if (idx === new Date().getMonth()) opt.selected = true;
        monthSelect.appendChild(opt);
    });
}

function setupEventListeners() {
    loginForm.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);

    document.getElementById('nav-dash').addEventListener('click', () => switchView('view-dashboard'));
    document.getElementById('nav-new-report').addEventListener('click', createNewReportView);
    document.getElementById('nav-saved-reports').addEventListener('click', loadSavedReportsView);
    document.getElementById('nav-admin').addEventListener('click', loadAdminView);

    document.getElementById('report-month').addEventListener('change', generateMonthlyGrid);
    document.getElementById('report-year').addEventListener('change', generateMonthlyGrid);

    document.getElementById('print-report-btn').addEventListener('click', () => window.print());
    document.getElementById('save-report-btn').addEventListener('click', saveCurrentReport);
    document.getElementById('export-csv-btn').addEventListener('click', exportReportToCSV);
}

// SESSION MANAGEMENT
async function checkExistingSession() {
    try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session) {
            currentUser = session.user;
            await fetchUserProfile();
            showDashboard();
        } else {
            showLogin();
        }
    } catch (err) {
        console.error('Session check error:', err);
        showLogin();
    }
}

async function handleLogin(e) {
    e.preventDefault();
    loginError.textContent = '';

    const usernameInput = document.getElementById('login-email').value.trim().toLowerCase();
    const email = usernameInput.includes('@') ? usernameInput : `${usernameInput}@easternproducts.com`;
    const password = document.getElementById('login-password').value;

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
        loginError.textContent = error.message || 'Invalid username or password.';
    } else {
        currentUser = data.user;
        await fetchUserProfile();
        showDashboard();
    }
}

async function handleLogout() {
    await supabaseClient.auth.signOut();
    currentUser = null;
    currentProfile = null;
    showLogin();
}

async function fetchUserProfile() {
    const { data, error } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .single();

    if (error) {
        console.error('Profile fetch error:', error);
    }

    if (data) {
        currentProfile = data;
        document.getElementById('user-display-name').textContent = `Welcome, ${data.employee_name || data.username}`;

        document.getElementById('report-emp-name').value = data.employee_name || data.username;
        document.getElementById('report-emp-code').value = data.employee_code || '';
        document.getElementById('report-zone').value = data.zone || '';

        if (data.is_admin) {
            document.getElementById('admin-badge').classList.remove('hidden');
            document.getElementById('nav-admin').classList.remove('hidden');
        } else {
            document.getElementById('admin-badge').classList.add('hidden');
            document.getElementById('nav-admin').classList.add('hidden');
        }
    }
}

function showLogin() {
    loginScreen.classList.add('active-screen');
    loginScreen.classList.remove('hidden-screen');
    dashboardScreen.classList.add('hidden-screen');
    dashboardScreen.classList.remove('active-screen');
}

function showDashboard() {
    loginScreen.classList.add('hidden-screen');
    loginScreen.classList.remove('active-screen');
    dashboardScreen.classList.add('active-screen');
    dashboardScreen.classList.remove('hidden-screen');
    switchView('view-dashboard');
    loadDashboardMetrics();
}

function switchView(viewId) {
    document.querySelectorAll('.dashboard-view').forEach(v => v.classList.add('hidden-view'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    document.getElementById(viewId).classList.remove('hidden-view');
    if (viewId === 'view-dashboard') document.getElementById('nav-dash').classList.add('active');
    if (viewId === 'view-editor') document.getElementById('nav-new-report').classList.add('active');
    if (viewId === 'view-saved') document.getElementById('nav-saved-reports').classList.add('active');
    if (viewId === 'view-admin') document.getElementById('nav-admin').classList.add('active');
}

function createNewReportView() {
    currentReportId = null;

    if (currentProfile) {
        document.getElementById('report-emp-name').value = currentProfile.employee_name || '';
        document.getElementById('report-emp-code').value = currentProfile.employee_code || '';
        document.getElementById('report-zone').value = currentProfile.zone || '';
    }

    document.getElementById('report-date').valueAsDate = new Date();

    generateMonthlyGrid();
    switchView('view-editor');
}

function generateMonthlyGrid() {
    const month = parseInt(document.getElementById('report-month').value);
    const year = parseInt(document.getElementById('report-year').value);
    const tbody = document.getElementById('expense-table-body');
    tbody.innerHTML = '';

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month - 1, d);
        const dayName = daysOfWeek[dateObj.getDay()];

        const tr = document.createElement('tr');
        tr.dataset.day = d;
        tr.innerHTML = `
            <td>${d}</td>
            <td>${dayName}</td>
            <td><input type="text" class="field-market" placeholder="Enter visit..."></td>
            <td><input type="number" step="0.01" class="field-hotel calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-allowance calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-travel calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-mobile calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-postage calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-fare calc-field" value="0.00"></td>
            <td><input type="number" step="0.01" class="field-rent calc-field" value="0.00"></td>
            <td class="row-total">0.00</td>
        `;
        tbody.appendChild(tr);
    }

    document.querySelectorAll('.calc-field').forEach(input => {
        input.addEventListener('input', calculateSheetTotals);
        input.addEventListener('focus', function() { if (this.value === '0.00') this.value = ''; });
        input.addEventListener('blur', function() { if (this.value === '') this.value = '0.00'; });
    });

    calculateSheetTotals();
}

function calculateSheetTotals() {
    let totHotel = 0, totAllow = 0, totTravel = 0, totMobile = 0, totPost = 0, totFare = 0, totRent = 0, grandTotal = 0;

    const rows = document.querySelectorAll('#expense-table-body tr');
    rows.forEach(row => {
        const hotel = parseFloat(row.querySelector('.field-hotel').value) || 0;
        const allow = parseFloat(row.querySelector('.field-allowance').value) || 0;
        const travel = parseFloat(row.querySelector('.field-travel').value) || 0;
        const mobile = parseFloat(row.querySelector('.field-mobile').value) || 0;
        const post = parseFloat(row.querySelector('.field-postage').value) || 0;
        const fare = parseFloat(row.querySelector('.field-fare').value) || 0;
        const rent = parseFloat(row.querySelector('.field-rent').value) || 0;

        const rowTotal = hotel + allow + travel + mobile + post + fare + rent;
        row.querySelector('.row-total').textContent = rowTotal.toFixed(2);

        totHotel += hotel;
        totAllow += allow;
        totTravel += travel;
        totMobile += mobile;
        totPost += post;
        totFare += fare;
        totRent += rent;
        grandTotal += rowTotal;
    });

    document.getElementById('tot-hotel').textContent = totHotel.toFixed(2);
    document.getElementById('tot-allowance').textContent = totAllow.toFixed(2);
    document.getElementById('tot-travelling').textContent = totTravel.toFixed(2);
    document.getElementById('tot-mobile').textContent = totMobile.toFixed(2);
    document.getElementById('tot-postage').textContent = totPost.toFixed(2);
    document.getElementById('tot-monthly-fare').textContent = totFare.toFixed(2);
    document.getElementById('tot-house-rent').textContent = totRent.toFixed(2);
    document.getElementById('tot-grand-total').textContent = grandTotal.toFixed(2);
}

async function saveCurrentReport() {
    const month = parseInt(document.getElementById('report-month').value);
    const year = parseInt(document.getElementById('report-year').value);
    const empName = document.getElementById('report-emp-name').value;
    const empCode = document.getElementById('report-emp-code').value;
    const zone = document.getElementById('report-zone').value;
    const reportDate = document.getElementById('report-date').value;

    if (!empName || !empCode) {
        alert('Please complete the Employee Name and Code fields.');
        return;
    }

    const { data: report, error: reportErr } = await supabaseClient
        .from('expense_reports')
        .upsert({
            id: currentReportId || undefined,
            user_id: currentUser.id,
            employee_name: empName,
            employee_code: empCode,
            zone: zone,
            month: month,
            year: year,
            report_date: reportDate
        }, { onConflict: 'user_id, month, year' })
        .select()
        .single();

    if (reportErr) {
        alert('Error saving report header: ' + reportErr.message);
        return;
    }

    currentReportId = report.id;

    const rows = document.querySelectorAll('#expense-table-body tr');
    const items = [];
    rows.forEach(row => {
        const day = row.dataset.day;
        const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const dateObj = new Date(year, month - 1, day);
        const dayOfWeek = daysOfWeek[dateObj.getDay()];
        const formattedDate = `${year}-${month < 10 ? '0' + month : month}-${day < 10 ? '0' + day : day}`;

        items.push({
            report_id: currentReportId,
            expense_date: formattedDate,
            day_of_week: dayOfWeek,
            market_visit: row.querySelector('.field-market').value || '',
            hotel_stay: parseFloat(row.querySelector('.field-hotel').value) || 0,
            daily_allowance: parseFloat(row.querySelector('.field-allowance').value) || 0,
            travelling_expenses: parseFloat(row.querySelector('.field-travel').value) || 0,
            mobile_expenses: parseFloat(row.querySelector('.field-mobile').value) || 0,
            dd_postage: parseFloat(row.querySelector('.field-postage').value) || 0,
            monthly_fare: parseFloat(row.querySelector('.field-fare').value) || 0,
            house_rent: parseFloat(row.querySelector('.field-rent').value) || 0
        });
    });

    await supabaseClient.from('expense_items').delete().eq('report_id', currentReportId);
    const { error: itemsErr } = await supabaseClient.from('expense_items').insert(items);

    if (itemsErr) {
        alert('Error saving expense details: ' + itemsErr.message);
    } else {
        alert('Expense Report saved successfully!');
    }
}

async function loadDashboardMetrics() {
    const { data: reports, error } = await supabaseClient
        .from('expense_reports')
        .select(`
            id, month, year, report_date,
            expense_items ( monthly_fare, house_rent, travelling_expenses, daily_total )
        `)
        .eq('user_id', currentUser.id);

    if (error || !reports) return;

    let totFare = 0, totRent = 0, totTravel = 0, grandTotal = 0;

    reports.forEach(rep => {
        rep.expense_items.forEach(item => {
            totFare += Number(item.monthly_fare) || 0;
            totRent += Number(item.house_rent) || 0;
            totTravel += Number(item.travelling_expenses) || 0;
            grandTotal += Number(item.daily_total) || 0;
        });
    });

    document.getElementById('stat-monthly-fare').textContent = `PKR ${totFare.toFixed(2)}`;
    document.getElementById('stat-house-rent').textContent = `PKR ${totRent.toFixed(2)}`;
    document.getElementById('stat-travelling').textContent = `PKR ${totTravel.toFixed(2)}`;
    document.getElementById('stat-grand-total').textContent = `PKR ${grandTotal.toFixed(2)}`;
}

async function loadSavedReportsView() {
    switchView('view-saved');
    const tbody = document.getElementById('saved-reports-tbody');
    tbody.innerHTML = '<tr><td colspan="5">Loading reports...</td></tr>';

    const { data: reports, error } = await supabaseClient
        .from('expense_reports')
        .select(`*, expense_items(daily_total)`)
        .eq('user_id', currentUser.id)
        .order('year', { ascending: false })
        .order('month', { ascending: false });

    if (error) {
        tbody.innerHTML = '<tr><td colspan="5">Failed to load reports.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    reports.forEach(r => {
        const total = r.expense_items.reduce((acc, curr) => acc + Number(curr.daily_total), 0);
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${r.employee_name}</td>
            <td>${r.month} / ${r.year}</td>
            <td>${r.report_date}</td>
            <td><strong>PKR ${total.toFixed(2)}</strong></td>
            <td>
                <button class="btn btn-primary btn-sm" onclick="openReportForEdit('${r.id}')">Edit / Print</button>
                <button class="btn btn-danger btn-sm" onclick="deleteReport('${r.id}')">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.openReportForEdit = async function(reportId) {
    const { data: report } = await supabaseClient
        .from('expense_reports')
        .select(`*, expense_items(*)`)
        .eq('id', reportId)
        .single();

    if (!report) return;

    currentReportId = report.id;
    document.getElementById('report-emp-name').value = report.employee_name;
    document.getElementById('report-emp-code').value = report.employee_code;
    document.getElementById('report-zone').value = report.zone;
    document.getElementById('report-month').value = report.month;
    document.getElementById('report-year').value = report.year;
    document.getElementById('report-date').value = report.report_date;

    generateMonthlyGrid();

    report.expense_items.forEach(item => {
        const day = new Date(item.expense_date).getDate();
        const row = document.querySelector(`#expense-table-body tr[data-day="${day}"]`);
        if (row) {
            row.querySelector('.field-market').value = item.market_visit;
            row.querySelector('.field-hotel').value = item.hotel_stay;
            row.querySelector('.field-allowance').value = item.daily_allowance;
            row.querySelector('.field-travel').value = item.travelling_expenses;
            row.querySelector('.field-mobile').value = item.mobile_expenses;
            row.querySelector('.field-postage').value = item.dd_postage;
            row.querySelector('.field-fare').value = item.monthly_fare;
            row.querySelector('.field-rent').value = item.house_rent;
        }
    });

    calculateSheetTotals();
    switchView('view-editor');
};

window.deleteReport = async function(reportId) {
    if (confirm('Are you sure you want to delete this expense report?')) {
        await supabaseClient.from('expense_reports').delete().eq('id', reportId);
        loadSavedReportsView();
    }
};

function exportReportToCSV() {
    let csv = [];
    csv.push(['EASTERN PRODUCTS (PVT) LIMITED - A.S.O. EXPENSES DETAIL']);
    csv.push([`Employee: ${document.getElementById('report-emp-name').value}`, `Code: ${document.getElementById('report-emp-code').value}`, `Zone: ${document.getElementById('report-zone').value}`]);
    csv.push([`Month: ${document.getElementById('report-month').value}`, `Year: ${document.getElementById('report-year').value}`]);
    csv.push([]);
    csv.push(['Date', 'Day', 'Market Visit', 'Hotel Stay', 'Daily Allowance', 'Travelling', 'Mobile', 'DD+ Postage', 'Monthly Fare', 'House Rent', 'Total']);

    const rows = document.querySelectorAll('#expense-table-body tr');
    rows.forEach(row => {
        const rowData = [
            row.children[0].textContent,
            row.children[1].textContent,
            `"${row.querySelector('.field-market').value}"`,
            row.querySelector('.field-hotel').value,
            row.querySelector('.field-allowance').value,
            row.querySelector('.field-travel').value,
            row.querySelector('.field-mobile').value,
            row.querySelector('.field-postage').value,
            row.querySelector('.field-fare').value,
            row.querySelector('.field-rent').value,
            row.children[10].textContent
        ];
        csv.push(rowData.join(','));
    });

    const csvFile = new Blob([csv.join('\n')], { type: 'text/csv' });
    const downloadLink = document.createElement('a');
    downloadLink.download = `ASO_Expenses_${document.getElementById('report-month').value}_${document.getElementById('report-year').value}.csv`;
    downloadLink.href = window.URL.createObjectURL(csvFile);
    downloadLink.click();
}

async function loadAdminView() {
    switchView('view-admin');
    const tbody = document.getElementById('admin-users-tbody');
    tbody.innerHTML = '<tr><td colspan="3">Loading system users...</td></tr>';

    const { data: profiles } = await supabaseClient.from('profiles').select('*');
    if (profiles) {
        tbody.innerHTML = '';
        profiles.forEach(p => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${p.username} (${p.employee_name || 'Unassigned'})</td>
                <td>${p.is_admin ? '<span class="badge">ADMIN</span>' : 'A.S.O. User'}</td>
                <td>${new Date(p.updated_at).toLocaleDateString()}</td>
            `;
            tbody.appendChild(tr);
        });
    }
}