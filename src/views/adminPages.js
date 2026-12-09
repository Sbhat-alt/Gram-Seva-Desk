'use strict';

const {
    CATEGORIES,
    STATUSES,
    PRIORITIES,
    OFFICIAL_DESIGNATIONS,
    escapeHtml,
    nl2br,
    formatDateTime,
    formatDateOnly,
    formatJurisdiction,
    statusBadgeClass,
    priorityBadgeClass,
} = require('../helpers');
const { csrfField, renderLayout, renderComplaintTimeline } = require('./layout');

function renderAdminLoginPage(req, { error = '', email = '', adminEmails = [] }) {
    const emailOptions = adminEmails
        .map((u) => `<option value="${escapeHtml(u.email)}">${escapeHtml(`${u.full_name} (${u.designation || 'Official'} — ${u.gram_panchayat || ''})`)}</option>`)
        .join('');

    const content = `
        <section class="auth-section">
            <div class="container">
                <div class="auth-card auth-card-admin">
                    <div class="auth-header">
                        <span class="admin-role-pill">Authorized Officials Only</span>
                        <h1>Gram Panchayat Official Login</h1>
                        <p>Sign in with your official credentials to manage complaints for your registered Gram Panchayat.</p>
                    </div>
                    ${error ? `<div class="alert alert-error">${escapeHtml(error)}</div>` : ''}
                    <form method="post" action="/admin/login" class="portal-form" autocomplete="off" data-login-role="admin" ${email ? 'data-has-posted-email="true"' : ''}>
                        ${csrfField(req)}
                        <div class="form-group">
                            <label for="admin_email">Official Email</label>
                            <input
                                type="email"
                                id="admin_email"
                                name="admin_email"
                                list="adminEmailSuggestions"
                                value="${escapeHtml(email)}"
                                autocomplete="off"
                                data-initial-empty="${email ? 'false' : 'true'}"
                                placeholder="Select or type your official email"
                                required
                            >
                            <datalist id="adminEmailSuggestions">${emailOptions}</datalist>
                        </div>
                        <div class="form-group">
                            <label for="admin_password">Password</label>
                            <div class="password-input-wrap">
                                <input type="password" id="admin_password" name="admin_password" autocomplete="current-password" placeholder="Enter your password" required>
                                <button type="button" class="password-toggle-btn" data-target="admin_password" aria-label="Show password" title="Show password"></button>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Sign In to Admin Dashboard</button>
                    </form>
                    <div class="auth-footer-links">
                        New Gram Panchayat Official? <a href="/admin/register">Register Your Panchayat Account</a><br>
                        Are you a villager? <a href="/login">Go to Citizen Login</a>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Official Login', activeNav: 'admin_login', content });
}

function renderAdminRegisterPage(req, { errors = [], form = {}, knownGPs = [] }) {
    const errHtml = errors.length
        ? `<div class="alert alert-error"><ul class="error-list">${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`
        : '';

    const gpOptions = knownGPs
        .map((g) => `<option value="${escapeHtml(g.gram_panchayat)}">${escapeHtml(g.district ? `${g.gram_panchayat} (${g.district}, ${g.state})` : g.gram_panchayat)}</option>`)
        .join('');

    const content = `
        <section class="auth-section">
            <div class="container">
                <div class="auth-card auth-card-wide auth-card-admin">
                    <div class="auth-header">
                        <span class="admin-role-pill">Official Jurisdiction Enrollment</span>
                        <h1>Gram Panchayat Official Registration</h1>
                        <p>Register as a Gram Panchayat administrator for your specific State, District, Taluka, and Gram Panchayat. Your dashboard will automatically manage complaints for your jurisdiction.</p>
                    </div>
                    ${errHtml}
                    <form method="post" action="/admin/register" class="portal-form" novalidate>
                        ${csrfField(req)}
                        <div class="form-section-label">1. Official Identity &amp; Role</div>
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="full_name">Officer Full Name <span class="req">*</span></label>
                                <input type="text" id="full_name" name="full_name" value="${escapeHtml(form.full_name || '')}" placeholder="e.g., Shri Manjunath Gowda" required>
                            </div>
                            <div class="form-group">
                                <label for="designation">Official Designation <span class="req">*</span></label>
                                <select id="designation" name="designation" required>
                                    <option value="">-- Select Designation --</option>
                                    ${OFFICIAL_DESIGNATIONS.map((d) => `<option value="${escapeHtml(d)}" ${form.designation === d ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="employee_id">Official Employee / Panchayat ID <span class="req">*</span></label>
                                <input type="text" id="employee_id" name="employee_id" value="${escapeHtml(form.employee_id || '')}" placeholder="e.g., KA-MYS-1042" required>
                            </div>
                            <div class="form-group">
                                <label for="phone">Official Mobile Number <span class="req">*</span></label>
                                <input type="tel" id="phone" name="phone" value="${escapeHtml(form.phone || '')}" placeholder="10-digit mobile number" required>
                            </div>
                            <div class="form-group">
                                <label for="email">Official Email Address <span class="req">*</span></label>
                                <input type="email" id="email" name="email" value="${escapeHtml(form.email || '')}" placeholder="officer@panchayat.gov.in" required>
                            </div>
                            <div class="form-group">
                                <label for="address">Panchayat Office Address</label>
                                <input type="text" id="address" name="address" value="${escapeHtml(form.address || '')}" placeholder="Gram Panchayat Bhavan address">
                            </div>
                        </div>

                        <div class="form-section-label mt-16">2. Gram Panchayat Jurisdiction</div>
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="state">State <span class="req">*</span></label>
                                <input type="text" id="state" name="state" value="${escapeHtml(form.state || '')}" placeholder="e.g., Karnataka" required>
                            </div>
                            <div class="form-group">
                                <label for="district">District <span class="req">*</span></label>
                                <input type="text" id="district" name="district" value="${escapeHtml(form.district || '')}" placeholder="e.g., Mysore" required>
                            </div>
                            <div class="form-group">
                                <label for="taluka">Taluka / Block / Tehsil <span class="req">*</span></label>
                                <input type="text" id="taluka" name="taluka" value="${escapeHtml(form.taluka || '')}" placeholder="e.g., Mysuru Taluk" required>
                            </div>
                            <div class="form-group">
                                <label for="gram_panchayat">Gram Panchayat Name <span class="req">*</span></label>
                                <input type="text" id="gram_panchayat" name="gram_panchayat" list="knownGPsList" value="${escapeHtml(form.gram_panchayat || '')}" placeholder="e.g., Chamundeshwari Gram Panchayat" required>
                                <datalist id="knownGPsList">${gpOptions}</datalist>
                            </div>
                        </div>

                        <div class="form-section-label mt-16">3. Account Password</div>
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="password">Password <span class="req">*</span></label>
                                <div class="password-input-wrap">
                                    <input type="password" id="password" name="password" minlength="6" placeholder="Minimum 6 characters" required>
                                    <button type="button" class="password-toggle-btn" data-target="password" aria-label="Show password" title="Show password"></button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="confirm_password">Confirm Password <span class="req">*</span></label>
                                <div class="password-input-wrap">
                                    <input type="password" id="confirm_password" name="confirm_password" minlength="6" placeholder="Re-enter password" required>
                                    <button type="button" class="password-toggle-btn" data-target="confirm_password" aria-label="Show password" title="Show password"></button>
                                </div>
                            </div>
                        </div>

                        <button type="submit" class="btn btn-primary btn-block btn-lg">Register Official Account</button>
                    </form>
                    <div class="auth-footer-links">
                        Already registered as an official? <a href="/admin/login">Sign In Here</a> &bull;
                        <a href="/register">Citizen Registration</a>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Official Registration', activeNav: 'admin_login', content });
}

function renderAdminDashboard(req, { admin, kpi, totalCitizens, avgRating, categoryRows, catCountsMap, statusMap, recentComplaints }) {
    const jurisdictionLabel = formatJurisdiction(admin);

    const catSummaryRows = categoryRows.length === 0
        ? '<tr><td colspan="5" class="text-muted">No complaints recorded in this Gram Panchayat yet.</td></tr>'
        : categoryRows.map((cRow) => {
            const tot = Number(cRow.total);
            const res = Number(cRow.resolved);
            const rate = tot > 0 ? Math.round((res / tot) * 100) : 0;
            return `
                <tr>
                    <td><strong>${escapeHtml(cRow.category)}</strong></td>
                    <td>${tot}</td>
                    <td>${Number(cRow.open_count)}</td>
                    <td>${res}</td>
                    <td>
                        <div class="progress-inline">
                            <div class="progress-bar-bg"><div class="progress-bar-fill" style="width: ${rate}%;"></div></div>
                            <span>${rate}%</span>
                        </div>
                    </td>
                </tr>`;
        }).join('');

    const recentRows = recentComplaints.length === 0
        ? '<div class="empty-state"><p>No complaints have been submitted for this Gram Panchayat yet.</p></div>'
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Complaint ID</th>
                           <th>Citizen</th>
                           <th>Title</th>
                           <th>Category</th>
                           <th>Department</th>
                           <th>Status</th>
                           <th>Submitted</th>
                           <th>Action</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${recentComplaints.map((item) => `
                           <tr>
                               <td><span class="code-pill">${escapeHtml(item.complaint_code)}</span></td>
                               <td>
                                   <strong>${escapeHtml(item.citizen_name)}</strong>
                                   <div class="table-subtext">${escapeHtml(item.village)}</div>
                               </td>
                               <td>${escapeHtml(item.title)}</td>
                               <td>${escapeHtml(item.category)}</td>
                               <td>${item.department_name ? escapeHtml(item.department_name) : '<span class="text-muted">Unassigned</span>'}</td>
                               <td><span class="badge ${escapeHtml(statusBadgeClass(item.status))}">${escapeHtml(item.status)}</span></td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(item.created_at))}</td>
                               <td class="nowrap"><a href="/admin/complaint-details?id=${Number(item.id)}" class="btn btn-primary btn-xs">Manage</a></td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="dashboard-welcome-banner admin-banner">
                    <div>
                        <span class="welcome-kicker">
                            ${escapeHtml(admin.designation || 'Gram Panchayat Official')}
                            ${admin.employee_id ? ` &bull; ID: ${escapeHtml(admin.employee_id)}` : ''}
                            &bull; ${escapeHtml(jurisdictionLabel)}
                        </span>
                        <h1>${escapeHtml(admin.gram_panchayat || 'Admin Control')} Dashboard</h1>
                        <p>Signed in as <strong>${escapeHtml(admin.full_name)}</strong>. Managing grievances and citizens under ${escapeHtml(jurisdictionLabel)}.</p>
                    </div>
                    <div class="welcome-actions">
                        <a href="/admin/complaints" class="btn btn-primary">Manage Complaints</a>
                        <a href="/admin/reports" class="btn btn-light">Generate Report</a>
                    </div>
                </div>

                <div class="stats-cards-grid stats-cards-5">
                    <div class="stat-card stat-card-indigo">
                        <div class="stat-card-label">Registered Citizens</div>
                        <div class="stat-card-value">${Number(totalCitizens)}</div>
                        <div class="stat-card-note"><a href="/admin/citizens">View Citizen Directory</a></div>
                    </div>
                    <div class="stat-card stat-card-blue">
                        <div class="stat-card-label">Total Complaints</div>
                        <div class="stat-card-value">${Number(kpi.total_complaints || 0)}</div>
                        <div class="stat-card-note">In ${escapeHtml(admin.gram_panchayat || 'your GP')}</div>
                    </div>
                    <div class="stat-card stat-card-amber">
                        <div class="stat-card-label">Pending Complaints</div>
                        <div class="stat-card-value">${Number(kpi.pending_complaints || 0)}</div>
                        <div class="stat-card-note">Submitted &amp; Under Review</div>
                    </div>
                    <div class="stat-card stat-card-cyan">
                        <div class="stat-card-label">In-Progress Complaints</div>
                        <div class="stat-card-value">${Number(kpi.in_progress_complaints || 0)}</div>
                        <div class="stat-card-note">Actively being resolved</div>
                    </div>
                    <div class="stat-card stat-card-green">
                        <div class="stat-card-label">Resolved Complaints</div>
                        <div class="stat-card-value">${Number(kpi.resolved_complaints || 0)}</div>
                        <div class="stat-card-note">Avg Rating: ${avgRating ? `${escapeHtml(avgRating)} / 5 &#9733;` : 'No ratings yet'}</div>
                    </div>
                </div>

                <div class="charts-grid mb-24">
                    <div class="card">
                        <h2 class="section-title">Category-Wise Complaint Analysis</h2>
                        <p class="section-subtitle mb-16">Live distribution for ${escapeHtml(admin.gram_panchayat)}</p>
                        <div class="chart-canvas-wrap">
                            <canvas id="categoryBarChart" height="260"
                                data-labels='${escapeHtml(JSON.stringify(Object.keys(catCountsMap)))}'
                                data-values='${escapeHtml(JSON.stringify(Object.values(catCountsMap)))}'></canvas>
                        </div>
                    </div>
                    <div class="card">
                        <h2 class="section-title">Complaints by Current Status</h2>
                        <p class="section-subtitle mb-16">Overall redressal breakdown</p>
                        <div class="chart-canvas-wrap">
                            <canvas id="statusDonutChart" height="260"
                                data-labels='${escapeHtml(JSON.stringify(Object.keys(statusMap)))}'
                                data-values='${escapeHtml(JSON.stringify(Object.values(statusMap)))}'></canvas>
                        </div>
                    </div>
                </div>

                <div class="card mb-24">
                    <div class="card-header-flex">
                        <div>
                            <h2 class="section-title">Category-Wise Statistics Summary</h2>
                            <p class="section-subtitle">Resolution performance across civic categories</p>
                        </div>
                        <a href="/admin/reports" class="btn btn-outline btn-sm">Full Reports</a>
                    </div>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Category</th>
                                    <th>Total</th>
                                    <th>Open / Active</th>
                                    <th>Resolved</th>
                                    <th>Resolution Rate</th>
                                </tr>
                            </thead>
                            <tbody>${catSummaryRows}</tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header-flex">
                        <div>
                            <h2 class="section-title">Recent Complaints</h2>
                            <p class="section-subtitle">Latest grievances submitted in ${escapeHtml(admin.gram_panchayat)}</p>
                        </div>
                        <a href="/admin/complaints" class="btn btn-primary btn-sm">Search &amp; Filter All</a>
                    </div>
                    ${recentRows}
                </div>
            </div>
        </section>`;

    return renderLayout(req, {
        title: 'Admin Dashboard',
        activeNav: 'admin_dashboard',
        extraScripts: ['/assets/js/charts.js'],
        content,
    });
}

function renderAdminComplaintsPage(req, { admin, complaints, searchCodeOrText, categoryFilter, statusFilter, dateFrom, dateTo, scope }) {
    const tableHtml = complaints.length === 0
        ? '<div class="empty-state"><p>No complaints matched your current filters.</p></div>'
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Complaint ID</th>
                           <th>Title &amp; Jurisdiction</th>
                           <th>Citizen</th>
                           <th>Category</th>
                           <th>Department</th>
                           <th>Priority</th>
                           <th>Status</th>
                           <th>Date</th>
                           <th>Action</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${complaints.map((row) => `
                           <tr>
                               <td><span class="code-pill">${escapeHtml(row.complaint_code)}</span></td>
                               <td>
                                   <strong>${escapeHtml(row.title)}</strong>
                                   <div class="table-subtext">${escapeHtml(row.gram_panchayat || row.village)} &bull; ${escapeHtml(row.village)} &bull; ${escapeHtml(row.location)}</div>
                               </td>
                               <td>
                                   ${escapeHtml(row.citizen_name)}
                                   <div class="table-subtext">${escapeHtml(row.citizen_phone)}</div>
                               </td>
                               <td>${escapeHtml(row.category)}</td>
                               <td>${row.department_name ? escapeHtml(row.department_name) : '<span class="text-muted">Unassigned</span>'}</td>
                               <td><span class="priority-tag ${escapeHtml(priorityBadgeClass(row.priority))}">${escapeHtml(row.priority)}</span></td>
                               <td><span class="badge ${escapeHtml(statusBadgeClass(row.status))}">${escapeHtml(row.status)}</span></td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(row.created_at))}</td>
                               <td class="nowrap">
                                   <a href="/admin/complaint-details?id=${Number(row.id)}" class="btn btn-primary btn-xs">View / Update</a>
                               </td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Citizen Complaints (${escapeHtml(scope === 'all' ? 'All Gram Panchayats' : admin.gram_panchayat)})</h1>
                        <p>Search by Complaint ID or filter by category, status, date, and Gram Panchayat scope.</p>
                    </div>
                    <a href="/admin/reports" class="btn btn-outline">Export / Reports</a>
                </div>

                <div class="card mb-24">
                    <form method="get" action="/admin/complaints" class="filter-bar filter-bar-6">
                        <div class="form-group">
                            <label for="q">Complaint ID / Keyword</label>
                            <input type="text" id="q" name="q" value="${escapeHtml(searchCodeOrText)}" placeholder="ID, title, citizen, village">
                        </div>
                        <div class="form-group">
                            <label for="scope">Jurisdiction Scope</label>
                            <select id="scope" name="scope">
                                <option value="mine" ${scope !== 'all' ? 'selected' : ''}>My GP (${escapeHtml(admin.gram_panchayat)})</option>
                                <option value="all" ${scope === 'all' ? 'selected' : ''}>All Gram Panchayats</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="category">Category</label>
                            <select id="category" name="category">
                                <option value="">All Categories</option>
                                ${CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${categoryFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="status">Status</label>
                            <select id="status" name="status">
                                <option value="">All Statuses</option>
                                ${STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${statusFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="date_from">From Date</label>
                            <input type="date" id="date_from" name="date_from" value="${escapeHtml(dateFrom)}">
                        </div>
                        <div class="form-group">
                            <label for="date_to">To Date</label>
                            <input type="date" id="date_to" name="date_to" value="${escapeHtml(dateTo)}">
                        </div>
                        <div class="filter-actions">
                            <button type="submit" class="btn btn-primary">Apply Filters</button>
                            <a href="/admin/complaints" class="btn btn-outline">Reset</a>
                        </div>
                    </form>
                </div>

                <div class="card">
                    <div class="card-header-flex mb-12">
                        <span class="section-subtitle">Showing <strong>${complaints.length}</strong> complaint(s)</span>
                    </div>
                    ${tableHtml}
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Manage Complaints', activeNav: 'admin_complaints', content });
}

function renderAdminComplaintDetailsPage(req, { complaint, departments, feedback, timelineData }) {
    const stars = (rating) => Array.from({ length: 5 }, (_, idx) =>
        `<span class="star ${idx + 1 <= Number(rating) ? 'filled' : ''}">&#9733;</span>`
    ).join('');

    const feedbackCard = feedback
        ? `<div class="card">
               <h2 class="section-title">Citizen Feedback</h2>
               <div class="star-display mt-8">${stars(feedback.rating)} <strong>(${Number(feedback.rating)}/5)</strong></div>
               <p class="mt-8">${nl2br(feedback.comments)}</p>
               <small class="text-muted">Submitted on ${escapeHtml(formatDateTime(feedback.created_at))}</small>
           </div>`
        : '';

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <span class="code-pill">${escapeHtml(complaint.complaint_code)}</span>
                        <h1>${escapeHtml(complaint.title)}</h1>
                    </div>
                    <a href="/admin/complaints" class="btn btn-outline">Back to All Complaints</a>
                </div>

                <div class="details-layout-grid mb-24">
                    <div class="side-stack">
                        <div class="card">
                            <div class="detail-top-row">
                                <h2 class="section-title">Complaint &amp; Citizen Details</h2>
                                <span class="badge ${escapeHtml(statusBadgeClass(complaint.status))}">${escapeHtml(complaint.status)}</span>
                            </div>
                            <div class="meta-grid mt-16">
                                <div><span class="meta-label">Citizen Name</span><strong>${escapeHtml(complaint.citizen_name)}</strong></div>
                                <div>
                                    <span class="meta-label">Mobile / Email</span>
                                    <strong>${escapeHtml(complaint.citizen_phone)}</strong>
                                    <div class="table-subtext">${escapeHtml(complaint.citizen_email)}</div>
                                </div>
                                <div><span class="meta-label">Category</span><strong>${escapeHtml(complaint.category)}</strong></div>
                                <div><span class="meta-label">Priority</span><span class="priority-tag ${escapeHtml(priorityBadgeClass(complaint.priority))}">${escapeHtml(complaint.priority)}</span></div>
                                <div><span class="meta-label">Gram Panchayat Jurisdiction</span><strong>${escapeHtml(formatJurisdiction(complaint) || complaint.village)}</strong></div>
                                <div><span class="meta-label">Village &amp; Location</span><strong>${escapeHtml(complaint.village)} &mdash; ${escapeHtml(complaint.location)}</strong></div>
                                <div><span class="meta-label">Submitted At</span><strong>${escapeHtml(formatDateTime(complaint.created_at))}</strong></div>
                                <div><span class="meta-label">Assigned Department</span><strong>${complaint.department_name ? escapeHtml(complaint.department_name) : 'Not Assigned'}</strong></div>
                            </div>
                            <div class="mt-20">
                                <span class="meta-label">Complaint Description</span>
                                <p class="detail-description">${nl2br(complaint.description)}</p>
                            </div>
                        </div>

                        <div class="card">
                            <h2 class="section-title">Uploaded Image Evidence</h2>
                            ${complaint.image_path
                                ? `<a href="${escapeHtml(complaint.image_path)}" target="_blank" rel="noopener" class="evidence-img-link">
                                       <img src="${escapeHtml(complaint.image_path)}" alt="Complaint evidence photo" class="evidence-img">
                                   </a>`
                                : '<div class="no-photo-box">No image uploaded by the citizen.</div>'}
                        </div>
                        ${feedbackCard}
                    </div>

                    <div class="card admin-action-card">
                        <h2 class="section-title">Update Status &amp; Assign Department</h2>
                        <p class="section-subtitle mb-16">Changes automatically update the citizen's complaint tracking timeline.</p>

                        <form method="post" action="/admin/complaint-details?id=${Number(complaint.id)}" class="portal-form">
                            ${csrfField(req)}
                            <div class="form-group">
                                <label for="department_id">Assign Department</label>
                                <select id="department_id" name="department_id">
                                    <option value="">-- Select Department --</option>
                                    ${departments.map((d) => `
                                        <option value="${Number(d.id)}" ${Number(complaint.department_id || 0) === Number(d.id) ? 'selected' : ''}>
                                            ${escapeHtml(d.name)} (${escapeHtml(d.head_name)})
                                        </option>
                                    `).join('')}
                                </select>
                            </div>

                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="status">Complaint Status <span class="req">*</span></label>
                                    <select id="status" name="status" required>
                                        ${STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${complaint.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="priority">Priority</label>
                                    <select id="priority" name="priority">
                                        ${PRIORITIES.map((p) => `<option value="${escapeHtml(p)}" ${complaint.priority === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                                    </select>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="official_remarks">Official Remarks / Action Taken</label>
                                <textarea id="official_remarks" name="official_remarks" rows="4" placeholder="Enter inspection notes, department instructions, or progress update for the citizen...">${escapeHtml(complaint.official_remarks || '')}</textarea>
                            </div>

                            <div class="form-group">
                                <label for="resolution_details">Resolution Details (Recommended when Resolved / Rejected)</label>
                                <textarea id="resolution_details" name="resolution_details" rows="3" placeholder="Summarize final work completed or closure explanation...">${escapeHtml(complaint.resolution_details || '')}</textarea>
                            </div>

                            <button type="submit" class="btn btn-primary btn-block btn-lg">Save Update &amp; Notify Timeline</button>
                        </form>
                    </div>
                </div>

                ${renderComplaintTimeline(timelineData, complaint)}
            </div>
        </section>`;

    return renderLayout(req, { title: `Manage ${complaint.complaint_code}`, activeNav: 'admin_complaints', content });
}

function renderDepartmentsPage(req, { admin, departments, errors = [] }) {
    const errHtml = errors.length
        ? `<div class="alert alert-error"><ul class="error-list">${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`
        : '';

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Departments (${escapeHtml(admin.gram_panchayat)})</h1>
                        <p>Standard Panchayat departments plus any custom units created for ${escapeHtml(admin.gram_panchayat)}.</p>
                    </div>
                    <a href="/admin/dashboard" class="btn btn-outline">Back to Dashboard</a>
                </div>
                ${errHtml}
                <div class="details-layout-grid">
                    <div class="card">
                        <h2 class="section-title mb-16">Available Departments</h2>
                        <div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Department</th>
                                        <th>Officer In Charge</th>
                                        <th>Contact</th>
                                        <th>Assigned</th>
                                        <th>Resolved</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${departments.map((dept) => `
                                        <tr>
                                            <td>
                                                <strong>${escapeHtml(dept.name)}</strong>
                                                ${dept.gram_panchayat ? `<span class="completed-pill">${escapeHtml(dept.gram_panchayat)}</span>` : '<span class="pending-pill">Standard</span>'}
                                                ${dept.description ? `<div class="table-subtext">${escapeHtml(dept.description)}</div>` : ''}
                                            </td>
                                            <td>${escapeHtml(dept.head_name)}</td>
                                            <td>
                                                ${escapeHtml(dept.contact_phone)}
                                                ${dept.contact_email ? `<div class="table-subtext">${escapeHtml(dept.contact_email)}</div>` : ''}
                                            </td>
                                            <td>${Number(dept.total_assigned || 0)}</td>
                                            <td>${Number(dept.resolved_count || 0)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="card">
                        <h2 class="section-title mb-16">Add Custom Department for ${escapeHtml(admin.gram_panchayat)}</h2>
                        <form method="post" action="/admin/departments" class="portal-form">
                            ${csrfField(req)}
                            <div class="form-group">
                                <label for="name">Department Name <span class="req">*</span></label>
                                <input type="text" id="name" name="name" placeholder="e.g., Village Health & Hygiene Unit" required>
                            </div>
                            <div class="form-group">
                                <label for="head_name">Department Head <span class="req">*</span></label>
                                <input type="text" id="head_name" name="head_name" placeholder="Officer name" required>
                            </div>
                            <div class="form-group">
                                <label for="contact_phone">Contact Phone <span class="req">*</span></label>
                                <input type="tel" id="contact_phone" name="contact_phone" placeholder="10-digit phone" required>
                            </div>
                            <div class="form-group">
                                <label for="contact_email">Contact Email</label>
                                <input type="email" id="contact_email" name="contact_email" placeholder="dept@panchayat.gov.in">
                            </div>
                            <div class="form-group">
                                <label for="description">Responsibilities</label>
                                <textarea id="description" name="description" rows="3" placeholder="Brief scope of work"></textarea>
                            </div>
                            <button type="submit" class="btn btn-primary btn-block">Add Department</button>
                        </form>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Departments', activeNav: 'admin_departments', content });
}

function renderCitizensPage(req, { admin, citizens, search }) {
    const tableHtml = citizens.length === 0
        ? '<div class="empty-state"><p>No registered citizens found in this Gram Panchayat yet.</p></div>'
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Name</th>
                           <th>Email &amp; Mobile</th>
                           <th>Village &amp; Ward</th>
                           <th>Total Complaints</th>
                           <th>Resolved</th>
                           <th>Joined Date</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${citizens.map((c) => `
                           <tr>
                               <td><strong>${escapeHtml(c.full_name)}</strong></td>
                               <td>
                                   ${escapeHtml(c.phone)}
                                   <div class="table-subtext">${escapeHtml(c.email)}</div>
                               </td>
                               <td>${escapeHtml(c.village)}${c.ward_no ? ` &bull; ${escapeHtml(c.ward_no)}` : ''}</td>
                               <td>${Number(c.total_complaints || 0)}</td>
                               <td>${Number(c.resolved_complaints || 0)}</td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(c.created_at))}</td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Registered Citizens (${citizens.length})</h1>
                        <p>Directory of villagers registered under <strong>${escapeHtml(formatJurisdiction(admin))}</strong>.</p>
                    </div>
                    <a href="/admin/dashboard" class="btn btn-outline">Back to Dashboard</a>
                </div>
                <div class="card mb-24">
                    <form method="get" action="/admin/citizens" class="search-inline-form">
                        <div class="search-input-wrap">
                            <label for="q" class="sr-only">Search citizens</label>
                            <input type="text" id="q" name="q" value="${escapeHtml(search)}" placeholder="Search by citizen name, village, phone, or email">
                        </div>
                        <button type="submit" class="btn btn-primary">Search</button>
                        ${search ? '<a href="/admin/citizens" class="btn btn-outline">Reset</a>' : ''}
                    </form>
                </div>
                <div class="card">${tableHtml}</div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Registered Citizens', activeNav: 'admin_citizens', content });
}

function renderFeedbackPage(req, { admin, summary, feedbackList }) {
    const stars = (rating) => Array.from({ length: 5 }, (_, idx) =>
        `<span class="star ${idx + 1 <= Number(rating) ? 'filled' : ''}">&#9733;</span>`
    ).join('');

    const tableHtml = feedbackList.length === 0
        ? '<div class="empty-state"><p>No citizen feedback submitted for this Gram Panchayat yet.</p></div>'
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Complaint ID</th>
                           <th>Complaint &amp; Category</th>
                           <th>Citizen</th>
                           <th>Rating</th>
                           <th>Feedback Comments</th>
                           <th>Submitted On</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${feedbackList.map((fb) => `
                           <tr>
                               <td><a href="/admin/complaint-details?id=${Number(fb.complaint_id)}" class="code-pill">${escapeHtml(fb.complaint_code)}</a></td>
                               <td>
                                   <strong>${escapeHtml(fb.complaint_title)}</strong>
                                   <div class="table-subtext">${escapeHtml(fb.category)}</div>
                               </td>
                               <td>
                                   ${escapeHtml(fb.citizen_name)}
                                   <div class="table-subtext">${escapeHtml(fb.village)}</div>
                               </td>
                               <td class="nowrap">
                                   <div class="star-display">${stars(fb.rating)} <span>(${Number(fb.rating)}/5)</span></div>
                               </td>
                               <td>${nl2br(fb.comments)}</td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(fb.created_at))}</td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Citizen Feedback &amp; Ratings</h1>
                        <p>Feedback submitted by villagers in <strong>${escapeHtml(admin.gram_panchayat)}</strong>.</p>
                    </div>
                    <a href="/admin/dashboard" class="btn btn-outline">Back to Dashboard</a>
                </div>
                <div class="stats-cards-grid stats-cards-2 mb-24">
                    <div class="stat-card stat-card-green">
                        <div class="stat-card-label">Total Feedback Received</div>
                        <div class="stat-card-value">${Number(summary.total_feedback || 0)}</div>
                    </div>
                    <div class="stat-card stat-card-blue">
                        <div class="stat-card-label">Average Satisfaction Rating</div>
                        <div class="stat-card-value">${summary.avg_rating ? `${escapeHtml(summary.avg_rating)} / 5 &#9733;` : 'N/A'}</div>
                    </div>
                </div>
                <div class="card">${tableHtml}</div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Citizen Feedback', activeNav: 'admin_feedback', content });
}

function renderReportsPage(req, { admin, rows, statusCounts, categoryCounts, dateFrom, dateTo, categoryFilter, statusFilter }) {
    const totalCount = rows.length;
    const csvQuery = new URLSearchParams({
        date_from: dateFrom,
        date_to: dateTo,
        category: categoryFilter,
        status: statusFilter,
        export: 'csv',
    }).toString();

    const catBreakdownHtml = Object.keys(categoryCounts).length === 0
        ? ''
        : `<div class="card mb-24">
               <h2 class="section-title mb-12">Category Breakdown (Filtered Period)</h2>
               <div class="table-responsive">
                   <table class="data-table compact-table">
                       <thead><tr><th>Category</th><th>Count</th><th>Share</th></tr></thead>
                       <tbody>
                           ${Object.entries(categoryCounts).map(([name, cnt]) => `
                               <tr>
                                   <td><strong>${escapeHtml(name)}</strong></td>
                                   <td>${Number(cnt)}</td>
                                   <td>${totalCount > 0 ? ((cnt / totalCount) * 100).toFixed(1) : 0}%</td>
                               </tr>
                           `).join('')}
                       </tbody>
                   </table>
               </div>
           </div>`;

    const detailRowsHtml = rows.length === 0
        ? '<div class="empty-state"><p>No records found for the selected report filters.</p></div>'
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>ID</th>
                           <th>Title</th>
                           <th>Category</th>
                           <th>Citizen</th>
                           <th>Village</th>
                           <th>Department</th>
                           <th>Status</th>
                           <th>Submitted</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${rows.map((r) => `
                           <tr>
                               <td><span class="code-pill">${escapeHtml(r.complaint_code)}</span></td>
                               <td>${escapeHtml(r.title)}</td>
                               <td>${escapeHtml(r.category)}</td>
                               <td>${escapeHtml(r.citizen_name)}</td>
                               <td>${escapeHtml(r.village)}</td>
                               <td>${r.department_name ? escapeHtml(r.department_name) : 'Unassigned'}</td>
                               <td><span class="badge ${escapeHtml(statusBadgeClass(r.status))}">${escapeHtml(r.status)}</span></td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(r.created_at))}</td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar no-print">
                    <div>
                        <h1>Complaint Reports (${escapeHtml(admin.gram_panchayat)})</h1>
                        <p>Generate filtered Gram Panchayat complaint reports for meetings, audits, and CSV downloads.</p>
                    </div>
                    <div class="welcome-actions">
                        <button type="button" onclick="window.print()" class="btn btn-outline">Print Report</button>
                        <a href="/admin/reports?${escapeHtml(csvQuery)}" class="btn btn-accent">Download CSV</a>
                    </div>
                </div>

                <div class="card mb-24 no-print">
                    <form method="get" action="/admin/reports" class="filter-bar filter-bar-5">
                        <div class="form-group">
                            <label for="date_from">From Date</label>
                            <input type="date" id="date_from" name="date_from" value="${escapeHtml(dateFrom)}">
                        </div>
                        <div class="form-group">
                            <label for="date_to">To Date</label>
                            <input type="date" id="date_to" name="date_to" value="${escapeHtml(dateTo)}">
                        </div>
                        <div class="form-group">
                            <label for="category">Category</label>
                            <select id="category" name="category">
                                <option value="">All Categories</option>
                                ${CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${categoryFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="status">Status</label>
                            <select id="status" name="status">
                                <option value="">All Statuses</option>
                                ${STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${statusFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="filter-actions">
                            <button type="submit" class="btn btn-primary">Generate</button>
                            <a href="/admin/reports" class="btn btn-outline">Reset</a>
                        </div>
                    </form>
                </div>

                <div class="stats-cards-grid stats-cards-5 mb-24">
                    <div class="stat-card stat-card-blue"><div class="stat-card-label">Matching Complaints</div><div class="stat-card-value">${totalCount}</div></div>
                    <div class="stat-card stat-card-amber"><div class="stat-card-label">Submitted / Review</div><div class="stat-card-value">${Number((statusCounts.Submitted || 0) + (statusCounts['Under Review'] || 0))}</div></div>
                    <div class="stat-card stat-card-cyan"><div class="stat-card-label">In Progress</div><div class="stat-card-value">${Number(statusCounts['In Progress'] || 0)}</div></div>
                    <div class="stat-card stat-card-green"><div class="stat-card-label">Resolved</div><div class="stat-card-value">${Number(statusCounts.Resolved || 0)}</div></div>
                    <div class="stat-card stat-card-slate"><div class="stat-card-label">Rejected</div><div class="stat-card-value">${Number(statusCounts.Rejected || 0)}</div></div>
                </div>

                ${catBreakdownHtml}

                <div class="card">
                    <div class="card-header-flex mb-12">
                        <div>
                            <h2 class="section-title">Detailed Complaint Report &mdash; ${escapeHtml(formatJurisdiction(admin))}</h2>
                            <p class="section-subtitle">Generated on ${escapeHtml(formatDateTime(new Date().toISOString()))} by ${escapeHtml(admin.full_name)} (${escapeHtml(admin.designation || 'Official')})</p>
                        </div>
                    </div>
                    ${detailRowsHtml}
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Complaint Reports', activeNav: 'admin_reports', content });
}

module.exports = {
    renderAdminLoginPage,
    renderAdminRegisterPage,
    renderAdminDashboard,
    renderAdminComplaintsPage,
    renderAdminComplaintDetailsPage,
    renderDepartmentsPage,
    renderCitizensPage,
    renderFeedbackPage,
    renderReportsPage,
};
