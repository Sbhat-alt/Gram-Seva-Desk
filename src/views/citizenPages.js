'use strict';

const {
    CATEGORIES,
    STATUSES,
    PRIORITIES,
    escapeHtml,
    nl2br,
    formatDateTime,
    formatDateOnly,
    formatJurisdiction,
    statusBadgeClass,
    priorityBadgeClass,
} = require('../helpers');
const { csrfField, renderLayout, renderComplaintTimeline } = require('./layout');

function renderCitizenDashboard(req, { user, stats, recentComplaints, trackCode, trackedComplaint, trackedTimeline }) {
    const jurisdictionLabel = formatJurisdiction(user) || user.village;

    const recentHtml = recentComplaints.length === 0
        ? `<div class="empty-state">
               <p>You have not submitted any complaints yet.</p>
               <a href="/citizen/submit-complaint" class="btn btn-primary">Submit Your First Complaint</a>
           </div>`
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Complaint ID</th>
                           <th>Title</th>
                           <th>Category</th>
                           <th>Department</th>
                           <th>Submitted Date</th>
                           <th>Status</th>
                           <th>Action</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${recentComplaints.map((item) => `
                           <tr>
                               <td><span class="code-pill">${escapeHtml(item.complaint_code)}</span></td>
                               <td><strong>${escapeHtml(item.title)}</strong></td>
                               <td>${escapeHtml(item.category)}</td>
                               <td>${item.department_name ? escapeHtml(item.department_name) : '<span class="text-muted">Pending Assignment</span>'}</td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(item.created_at))}</td>
                               <td><span class="badge ${escapeHtml(statusBadgeClass(item.status))}">${escapeHtml(item.status)}</span></td>
                               <td class="nowrap">
                                   <a href="/citizen/complaint-details?id=${Number(item.id)}" class="btn btn-primary btn-xs">View &amp; Track</a>
                               </td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    let trackNotice = '';
    if (trackCode && !trackedComplaint) {
        trackNotice = `<div class="alert alert-warning mt-16">No complaint belonging to your account was found with ID <strong>${escapeHtml(trackCode)}</strong>.</div>`;
    }

    const timelineBlock = trackedComplaint && trackedTimeline
        ? `<div class="mb-12">
               <p class="section-subtitle">
                   Showing live timeline for <strong>${escapeHtml(trackedComplaint.complaint_code)}</strong> &mdash; ${escapeHtml(trackedComplaint.title)}
                   (<a href="/citizen/complaint-details?id=${Number(trackedComplaint.id)}">Open full details</a>)
               </p>
           </div>
           ${renderComplaintTimeline(trackedTimeline, trackedComplaint)}`
        : '';

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="dashboard-welcome-banner">
                    <div>
                        <span class="welcome-kicker">Citizen Portal &bull; ${escapeHtml(jurisdictionLabel)}</span>
                        <h1>Welcome, ${escapeHtml(user.full_name)}!</h1>
                        <p>Report civic issues in ${escapeHtml(user.gram_panchayat || user.village)} and monitor live resolution updates from your local Panchayat officials.</p>
                    </div>
                    <div class="welcome-actions">
                        <a href="/citizen/submit-complaint" class="btn btn-primary btn-lg">+ Submit New Complaint</a>
                    </div>
                </div>

                <div class="stats-cards-grid">
                    <div class="stat-card stat-card-blue">
                        <div class="stat-card-label">Total Complaints Submitted</div>
                        <div class="stat-card-value">${Number(stats.total_count || 0)}</div>
                        <div class="stat-card-note">All grievances registered by you</div>
                    </div>
                    <div class="stat-card stat-card-amber">
                        <div class="stat-card-label">Pending / Active Complaints</div>
                        <div class="stat-card-value">${Number(stats.pending_count || 0)}</div>
                        <div class="stat-card-note">Submitted, Under Review, or In Progress</div>
                    </div>
                    <div class="stat-card stat-card-green">
                        <div class="stat-card-label">Resolved Complaints</div>
                        <div class="stat-card-value">${Number(stats.resolved_count || 0)}</div>
                        <div class="stat-card-note">Successfully completed by Panchayat</div>
                    </div>
                    <div class="stat-card stat-card-slate">
                        <div class="stat-card-label">Closed / Rejected</div>
                        <div class="stat-card-value">${Number(stats.rejected_count || 0)}</div>
                        <div class="stat-card-note">Closed or referred to external body</div>
                    </div>
                </div>

                <div class="card mb-24">
                    <div class="card-header-flex">
                        <div>
                            <h2 class="section-title">Recent Complaints</h2>
                            <p class="section-subtitle">Your most recently submitted civic complaints</p>
                        </div>
                        <a href="/citizen/my-complaints" class="btn btn-outline btn-sm">View All Complaints</a>
                    </div>
                    ${recentHtml}
                </div>

                <div class="card mb-24">
                    <div class="card-header-flex">
                        <div>
                            <h2 class="section-title">Quick Complaint Tracking</h2>
                            <p class="section-subtitle">Search your complaint ID to inspect its live 5-step progress timeline</p>
                        </div>
                    </div>
                    <form method="get" action="/citizen/dashboard" class="search-inline-form">
                        <div class="search-input-wrap">
                            <label for="track_code" class="sr-only">Complaint ID</label>
                            <input type="text" id="track_code" name="track_code" value="${escapeHtml(trackCode)}" placeholder="Enter your Complaint ID (e.g., GP-2026-0001)">
                        </div>
                        <button type="submit" class="btn btn-primary">Track Now</button>
                    </form>
                    ${trackNotice}
                </div>

                ${timelineBlock}
            </div>
        </section>`;

    return renderLayout(req, { title: 'Citizen Dashboard', activeNav: 'dashboard', content });
}

function renderSubmitComplaintPage(req, { errors = [], form = {}, knownGPs = [] }) {
    const errHtml = errors.length
        ? `<div class="alert alert-error"><ul class="error-list">${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`
        : '';

    const gpOptions = knownGPs
        .map((g) => `<option value="${escapeHtml(g.gram_panchayat)}">${escapeHtml(g.district ? `${g.gram_panchayat} (${g.district}, ${g.state})` : g.gram_panchayat)}</option>`)
        .join('');

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Submit a New Complaint</h1>
                        <p>Report a local issue to your chosen Gram Panchayat. A unique Complaint ID will be generated automatically.</p>
                    </div>
                    <a href="/citizen/dashboard" class="btn btn-outline">Back to Dashboard</a>
                </div>

                <div class="card form-card-max">
                    ${errHtml}
                    <form method="post" action="/citizen/submit-complaint" enctype="multipart/form-data" class="portal-form">
                        ${csrfField(req)}
                        <div class="form-group">
                            <label for="title">Complaint Title <span class="req">*</span></label>
                            <input type="text" id="title" name="title" value="${escapeHtml(form.title || '')}" placeholder="e.g., Broken water supply pipe near Government School" maxlength="200" required>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="category">Complaint Category <span class="req">*</span></label>
                                <select id="category" name="category" required>
                                    <option value="">-- Select Category --</option>
                                    ${CATEGORIES.map((cat) => `<option value="${escapeHtml(cat)}" ${form.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="priority">Urgency / Priority</label>
                                <select id="priority" name="priority">
                                    ${PRIORITIES.map((p) => `<option value="${escapeHtml(p)}" ${(form.priority || 'Medium') === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="state">State <span class="req">*</span></label>
                                <input type="text" id="state" name="state" value="${escapeHtml(form.state || '')}" placeholder="e.g., Karnataka" required>
                            </div>
                            <div class="form-group">
                                <label for="district">District <span class="req">*</span></label>
                                <input type="text" id="district" name="district" value="${escapeHtml(form.district || '')}" placeholder="e.g., Mysore" required>
                            </div>
                            <div class="form-group">
                                <label for="taluka">Taluka / Block <span class="req">*</span></label>
                                <input type="text" id="taluka" name="taluka" value="${escapeHtml(form.taluka || '')}" placeholder="e.g., Mysuru Taluk" required>
                            </div>
                            <div class="form-group">
                                <label for="gram_panchayat">Gram Panchayat <span class="req">*</span></label>
                                <input type="text" id="gram_panchayat" name="gram_panchayat" list="knownGPsList" value="${escapeHtml(form.gram_panchayat || '')}" placeholder="Your Gram Panchayat name" required>
                                <datalist id="knownGPsList">${gpOptions}</datalist>
                            </div>
                            <div class="form-group">
                                <label for="village">Village Name <span class="req">*</span></label>
                                <input type="text" id="village" name="village" value="${escapeHtml(form.village || '')}" placeholder="Enter village name" required>
                            </div>
                            <div class="form-group">
                                <label for="location">Exact Location / Ward / Landmark <span class="req">*</span></label>
                                <input type="text" id="location" name="location" value="${escapeHtml(form.location || '')}" placeholder="e.g., Ward 2, Near Primary School" required>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="description">Detailed Description <span class="req">*</span></label>
                            <textarea id="description" name="description" rows="5" placeholder="Describe the problem clearly: since when is it happening, how many houses/villagers are affected, etc." required>${escapeHtml(form.description || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label for="image">Upload Photo of Problem (Optional, JPG/PNG/WEBP/GIF up to 3 MB)</label>
                            <input type="file" id="image" name="image" accept="image/jpeg,image/png,image/webp,image/gif" class="file-input" data-preview="imagePreview">
                            <div id="imagePreview" class="image-preview-box hidden">
                                <img src="" alt="Selected complaint photo preview">
                            </div>
                        </div>

                        <div class="form-actions">
                            <button type="submit" class="btn btn-primary btn-lg">Submit Complaint</button>
                            <a href="/citizen/dashboard" class="btn btn-outline">Cancel</a>
                        </div>
                    </form>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Submit Complaint', activeNav: 'submit', content });
}

function renderMyComplaintsPage(req, { complaints, search, statusFilter, categoryFilter }) {
    const tableHtml = complaints.length === 0
        ? `<div class="empty-state">
               <p>No complaints matched your search criteria.</p>
               <a href="/citizen/submit-complaint" class="btn btn-primary">Submit a Complaint</a>
           </div>`
        : `<div class="table-responsive">
               <table class="data-table">
                   <thead>
                       <tr>
                           <th>Complaint ID</th>
                           <th>Title &amp; Place</th>
                           <th>Category</th>
                           <th>Assigned Dept</th>
                           <th>Submitted</th>
                           <th>Status</th>
                           <th>Action</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${complaints.map((row) => `
                           <tr>
                               <td><span class="code-pill">${escapeHtml(row.complaint_code)}</span></td>
                               <td>
                                   <strong>${escapeHtml(row.title)}</strong>
                                   <div class="table-subtext">${escapeHtml(row.gram_panchayat || row.village)} &bull; ${escapeHtml(row.location)}</div>
                               </td>
                               <td>${escapeHtml(row.category)}</td>
                               <td>${row.department_name ? escapeHtml(row.department_name) : '<span class="text-muted">Not Assigned</span>'}</td>
                               <td class="nowrap">${escapeHtml(formatDateOnly(row.created_at))}</td>
                               <td><span class="badge ${escapeHtml(statusBadgeClass(row.status))}">${escapeHtml(row.status)}</span></td>
                               <td class="nowrap">
                                   <a href="/citizen/complaint-details?id=${Number(row.id)}" class="btn btn-primary btn-xs">Details &amp; Timeline</a>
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
                        <h1>My Submitted Complaints</h1>
                        <p>View all complaints you have submitted and track their current resolution stage.</p>
                    </div>
                    <a href="/citizen/submit-complaint" class="btn btn-primary">+ Submit New Complaint</a>
                </div>

                <div class="card mb-24">
                    <form method="get" action="/citizen/my-complaints" class="filter-bar">
                        <div class="form-group">
                            <label for="q">Search ID or Title</label>
                            <input type="text" id="q" name="q" value="${escapeHtml(search)}" placeholder="e.g., GP-2026-0001 or water">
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
                            <button type="submit" class="btn btn-primary">Filter</button>
                            <a href="/citizen/my-complaints" class="btn btn-outline">Reset</a>
                        </div>
                    </form>
                </div>

                <div class="card">${tableHtml}</div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'My Complaints', activeNav: 'complaints', content });
}

function renderCitizenComplaintDetailsPage(req, { complaint, existingFeedback, timelineData }) {
    const stars = (rating) => Array.from({ length: 5 }, (_, idx) =>
        `<span class="star ${idx + 1 <= Number(rating) ? 'filled' : ''}">&#9733;</span>`
    ).join('');

    let feedbackHtml = `<p class="text-muted">Feedback &amp; star rating becomes available once your complaint status reaches <strong>Resolved</strong>.</p>`;
    if (existingFeedback) {
        feedbackHtml = `
            <div class="feedback-submitted-box">
                <div class="star-display" aria-label="Rated ${Number(existingFeedback.rating)} out of 5">
                    ${stars(existingFeedback.rating)}
                    <strong>(${Number(existingFeedback.rating)}/5)</strong>
                </div>
                <p class="mt-8">${nl2br(existingFeedback.comments)}</p>
                <small class="text-muted">Submitted on ${escapeHtml(formatDateTime(existingFeedback.created_at))}</small>
            </div>`;
    } else if (complaint.status === 'Resolved') {
        feedbackHtml = `
            <p class="section-subtitle mb-12">Your complaint is marked Resolved. Please rate your Gram Panchayat's service:</p>
            <form method="post" action="/citizen/complaint-details?id=${Number(complaint.id)}" class="portal-form">
                ${csrfField(req)}
                <input type="hidden" name="action" value="submit_feedback">
                <div class="form-group">
                    <label for="rating">Satisfaction Rating <span class="req">*</span></label>
                    <select id="rating" name="rating" required>
                        <option value="">-- Select Rating --</option>
                        <option value="5">5 - Excellent (Very Satisfied)</option>
                        <option value="4">4 - Good (Satisfied)</option>
                        <option value="3">3 - Average (Acceptable)</option>
                        <option value="2">2 - Poor (Needs Improvement)</option>
                        <option value="1">1 - Very Poor (Unsatisfied)</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="comments">Your Feedback Comments <span class="req">*</span></label>
                    <textarea id="comments" name="comments" rows="3" placeholder="Share how well and how quickly your issue was resolved..." required></textarea>
                </div>
                <button type="submit" class="btn btn-accent btn-block">Submit Feedback</button>
            </form>`;
    }

    const photoHtml = complaint.image_path
        ? `<a href="${escapeHtml(complaint.image_path)}" target="_blank" rel="noopener" class="evidence-img-link">
               <img src="${escapeHtml(complaint.image_path)}" alt="Uploaded complaint evidence" class="evidence-img">
           </a>
           <p class="table-subtext mt-8">Click image to view full resolution.</p>`
        : `<div class="no-photo-box"><span>No photo was attached with this complaint.</span></div>`;

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <span class="code-pill">${escapeHtml(complaint.complaint_code)}</span>
                        <h1>${escapeHtml(complaint.title)}</h1>
                    </div>
                    <a href="/citizen/my-complaints" class="btn btn-outline">Back to My Complaints</a>
                </div>

                <div class="details-layout-grid mb-24">
                    <div class="card">
                        <div class="detail-top-row">
                            <h2 class="section-title">Complaint Information</h2>
                            <span class="badge ${escapeHtml(statusBadgeClass(complaint.status))}">${escapeHtml(complaint.status)}</span>
                        </div>
                        <div class="meta-grid mt-16">
                            <div><span class="meta-label">Category</span><strong>${escapeHtml(complaint.category)}</strong></div>
                            <div><span class="meta-label">Priority</span><span class="priority-tag ${escapeHtml(priorityBadgeClass(complaint.priority))}">${escapeHtml(complaint.priority)}</span></div>
                            <div><span class="meta-label">Gram Panchayat Jurisdiction</span><strong>${escapeHtml(formatJurisdiction(complaint) || complaint.village)}</strong></div>
                            <div><span class="meta-label">Village &amp; Location</span><strong>${escapeHtml(complaint.village)} &mdash; ${escapeHtml(complaint.location)}</strong></div>
                            <div><span class="meta-label">Submitted On</span><strong>${escapeHtml(formatDateTime(complaint.created_at))}</strong></div>
                            <div><span class="meta-label">Last Updated</span><strong>${escapeHtml(formatDateTime(complaint.updated_at))}</strong></div>
                        </div>
                        <div class="mt-20">
                            <span class="meta-label">Detailed Description</span>
                            <p class="detail-description">${nl2br(complaint.description)}</p>
                        </div>
                        ${complaint.department_name ? `
                            <div class="dept-info-box mt-20">
                                <h3>Assigned Department</h3>
                                <p>
                                    <strong>${escapeHtml(complaint.department_name)}</strong><br>
                                    Officer in Charge: ${escapeHtml(complaint.department_head)} &bull; Contact: ${escapeHtml(complaint.department_phone)}
                                </p>
                            </div>` : ''}
                        ${complaint.official_remarks ? `<div class="official-remark-box mt-16"><strong>Latest Official Remarks:</strong><p>${nl2br(complaint.official_remarks)}</p></div>` : ''}
                        ${complaint.resolution_details ? `<div class="resolution-box mt-16"><strong>Resolution Details:</strong><p>${nl2br(complaint.resolution_details)}</p></div>` : ''}
                    </div>

                    <div class="side-stack">
                        <div class="card">
                            <h2 class="section-title">Uploaded Photo Evidence</h2>
                            ${photoHtml}
                        </div>
                        <div class="card">
                            <h2 class="section-title">Citizen Feedback &amp; Rating</h2>
                            ${feedbackHtml}
                        </div>
                    </div>
                </div>

                ${renderComplaintTimeline(timelineData, complaint)}
            </div>
        </section>`;

    return renderLayout(req, { title: `Complaint ${complaint.complaint_code}`, activeNav: 'complaints', content });
}

function renderCitizenProfilePage(req, { userRow, errors = [] }) {
    const errHtml = errors.length
        ? `<div class="alert alert-error"><ul class="error-list">${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`
        : '';

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>My Profile &amp; Gram Panchayat</h1>
                        <p>Keep your contact details, Gram Panchayat, and village address up to date.</p>
                    </div>
                    <a href="/citizen/dashboard" class="btn btn-outline">Back to Dashboard</a>
                </div>

                ${errHtml}

                <div class="details-layout-grid">
                    <div class="card">
                        <h2 class="section-title mb-16">Personal &amp; Panchayat Details</h2>
                        <form method="post" action="/citizen/profile" class="portal-form">
                            ${csrfField(req)}
                            <input type="hidden" name="action" value="update_profile">
                            <div class="form-group">
                                <label for="email">Registered Email (Read-Only)</label>
                                <input type="email" id="email" value="${escapeHtml(userRow.email)}" disabled>
                            </div>
                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="full_name">Full Name <span class="req">*</span></label>
                                    <input type="text" id="full_name" name="full_name" value="${escapeHtml(userRow.full_name)}" required>
                                </div>
                                <div class="form-group">
                                    <label for="phone">Mobile Number <span class="req">*</span></label>
                                    <input type="tel" id="phone" name="phone" value="${escapeHtml(userRow.phone)}" required>
                                </div>
                                <div class="form-group">
                                    <label for="state">State <span class="req">*</span></label>
                                    <input type="text" id="state" name="state" value="${escapeHtml(userRow.state || '')}" required>
                                </div>
                                <div class="form-group">
                                    <label for="district">District <span class="req">*</span></label>
                                    <input type="text" id="district" name="district" value="${escapeHtml(userRow.district || '')}" required>
                                </div>
                                <div class="form-group">
                                    <label for="taluka">Taluka / Block <span class="req">*</span></label>
                                    <input type="text" id="taluka" name="taluka" value="${escapeHtml(userRow.taluka || '')}" required>
                                </div>
                                <div class="form-group">
                                    <label for="gram_panchayat">Gram Panchayat <span class="req">*</span></label>
                                    <input type="text" id="gram_panchayat" name="gram_panchayat" value="${escapeHtml(userRow.gram_panchayat || '')}" required>
                                </div>
                                <div class="form-group">
                                    <label for="village">Village <span class="req">*</span></label>
                                    <input type="text" id="village" name="village" value="${escapeHtml(userRow.village)}" required>
                                </div>
                                <div class="form-group">
                                    <label for="ward_no">Ward Number</label>
                                    <input type="text" id="ward_no" name="ward_no" value="${escapeHtml(userRow.ward_no || '')}">
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="address">Address / Landmark</label>
                                <input type="text" id="address" name="address" value="${escapeHtml(userRow.address || '')}">
                            </div>
                            <button type="submit" class="btn btn-primary">Save Profile Changes</button>
                        </form>
                    </div>

                    <div class="card">
                        <h2 class="section-title mb-16">Change Password</h2>
                        <form method="post" action="/citizen/profile" class="portal-form">
                            ${csrfField(req)}
                            <input type="hidden" name="action" value="change_password">
                            <div class="form-group">
                                <label for="current_password">Current Password <span class="req">*</span></label>
                                <div class="password-input-wrap">
                                    <input type="password" id="current_password" name="current_password" required>
                                    <button type="button" class="password-toggle-btn" data-target="current_password" aria-label="Show password" title="Show password"></button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="new_password">New Password <span class="req">*</span></label>
                                <div class="password-input-wrap">
                                    <input type="password" id="new_password" name="new_password" minlength="6" required>
                                    <button type="button" class="password-toggle-btn" data-target="new_password" aria-label="Show password" title="Show password"></button>
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="confirm_password">Confirm New Password <span class="req">*</span></label>
                                <div class="password-input-wrap">
                                    <input type="password" id="confirm_password" name="confirm_password" minlength="6" required>
                                    <button type="button" class="password-toggle-btn" data-target="confirm_password" aria-label="Show password" title="Show password"></button>
                                </div>
                            </div>
                            <button type="submit" class="btn btn-outline">Update Password</button>
                        </form>
                        <p class="table-subtext mt-16">Member since ${escapeHtml(formatDateOnly(userRow.created_at))}</p>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'My Profile', activeNav: 'profile', content });
}

module.exports = {
    renderCitizenDashboard,
    renderSubmitComplaintPage,
    renderMyComplaintsPage,
    renderCitizenComplaintDetailsPage,
    renderCitizenProfilePage,
};
