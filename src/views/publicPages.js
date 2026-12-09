'use strict';

const { isCitizen, isAdmin, currentUser } = require('../auth');
const {
    escapeHtml,
    nl2br,
    formatDateTime,
    formatJurisdiction,
    statusBadgeClass,
} = require('../helpers');
const { csrfField, renderLayout, renderComplaintTimeline } = require('./layout');

function renderHomePage(req, { statsRow, citizensCount, panchayatCount }) {
    let ctaButtons = `
        <a href="/register" class="btn btn-primary btn-lg">Citizen Registration</a>
        <a href="/login" class="btn btn-light btn-lg">Citizen Login</a>
        <a href="/admin/register" class="btn btn-outline-light btn-lg">Official / Admin Registration</a>`;
    if (isCitizen(req)) {
        ctaButtons = `
            <a href="/citizen/submit-complaint" class="btn btn-primary btn-lg">Submit New Complaint</a>
            <a href="/citizen/dashboard" class="btn btn-light btn-lg">Go to My Dashboard</a>`;
    } else if (isAdmin(req)) {
        ctaButtons = `
            <a href="/admin/dashboard" class="btn btn-primary btn-lg">Open Admin Dashboard</a>
            <a href="/admin/complaints" class="btn btn-light btn-lg">Manage Complaints</a>`;
    }

    const categories = [
        [
            'Water Supply',
            'Leaking pipes, low pressure, handpump issues, or drinking water shortage.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
        ],
        [
            'Road Damage',
            'Potholes, damaged village roads, culverts, and broken approach paths.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19L8 5M16 5l4 14M12 6v3M12 12v3M12 18v2"/></svg>',
        ],
        [
            'Streetlight Problems',
            'Non-working LED or solar lamps, broken poles, or dark village lanes.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2h6c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg>',
        ],
        [
            'Garbage Collection',
            'Missed waste pickup vans, overflowing bins, and solid waste accumulation.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
        ],
        [
            'Drainage Problems',
            'Blocked gutters, choked stormwater drains, and street waterlogging.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>',
        ],
        [
            'Sanitation',
            'Public cleanliness, community toilets, and village hygiene maintenance.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
        ],
        [
            'Other Issues',
            'Any other civic, school, library, or Gram Panchayat public facility concern.',
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
        ],
    ];

    const content = `
        <section class="hero-section">
            <div class="container hero-grid">
                <div class="hero-content">
                    <span class="hero-badge">Open Multi-Panchayat Digital Grievance Portal</span>
                    <h1>Empowering Every Village &amp; Gram Panchayat</h1>
                    <p class="hero-lead">
                        Register your Gram Panchayat, District, and Village to report local civic issues directly to your Panchayat officials and track every resolution step online.
                    </p>
                    <div class="hero-actions">${ctaButtons}</div>
                    <form action="/track" method="get" class="hero-track-form">
                        <label for="quickTrackId" class="sr-only">Enter Complaint ID</label>
                        <input type="text" id="quickTrackId" name="code" placeholder="Track by Complaint ID (e.g., GP-2026-0001)" required pattern="[A-Za-z0-9\\-]{4,25}">
                        <button type="submit" class="btn btn-accent">Track Status</button>
                    </form>
                </div>

                <div class="hero-visual-stack">
                    <div class="hero-illustration-card">
                        <img src="/assets/images/gram-panchayat-hero.jpg" alt="Gram Panchayat Bhavan and Village Courtyard" class="hero-illustration-img">
                    </div>
                    <div class="hero-stats-strip">
                        <div class="mini-stat">
                            <span class="mini-stat-num">${Number(panchayatCount || 0)}</span>
                            <span class="mini-stat-label">Gram Panchayats</span>
                        </div>
                        <div class="mini-stat">
                            <span class="mini-stat-num">${Number(statsRow.total_complaints || 0)}</span>
                            <span class="mini-stat-label">Total Complaints</span>
                        </div>
                        <div class="mini-stat mini-stat-green">
                            <span class="mini-stat-num">${Number(statsRow.resolved_complaints || 0)}</span>
                            <span class="mini-stat-label">Resolved</span>
                        </div>
                        <div class="mini-stat">
                            <span class="mini-stat-num">${Number(citizensCount || 0)}</span>
                            <span class="mini-stat-label">Citizens</span>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <section class="section-block">
            <div class="container">
                <div class="section-heading-center">
                    <h2>How It Works for Your Gram Panchayat</h2>
                    <p>Open to citizens and Panchayat officials from any State, District, Taluka, or Village</p>
                </div>
                <div class="steps-grid">
                    <div class="info-card">
                        <div class="step-circle">1</div>
                        <h3>Choose Your Panchayat</h3>
                        <p>Citizens and Panchayat officials register by selecting their State, District, Taluka, and Gram Panchayat.</p>
                    </div>
                    <div class="info-card">
                        <div class="step-circle">2</div>
                        <h3>Submit Grievance + Photo</h3>
                        <p>Describe the local problem, specify your village &amp; ward, and attach site photo evidence.</p>
                    </div>
                    <div class="info-card">
                        <div class="step-circle">3</div>
                        <h3>Live 5-Step Tracking</h3>
                        <p>Your local Gram Panchayat official assigns the concerned department and updates each milestone live.</p>
                    </div>
                    <div class="info-card">
                        <div class="step-circle">4</div>
                        <h3>Verify &amp; Rate Service</h3>
                        <p>Inspect official remarks, resolution details, and submit your 5-star citizen feedback.</p>
                    </div>
                </div>
            </div>
        </section>

        <section class="section-block section-charter">
            <div class="container charter-grid">
                <div class="charter-visual">
                    <img src="/assets/images/panchayat-seva-real.jpg" alt="Gram Panchayat Official Assisting Citizen at Seva Kendra" class="charter-img">
                </div>
                <div class="charter-content">
                    <span class="hero-badge badge-charter">Citizen Charter &amp; Accountability</span>
                    <h2>Built to Feel Like Your Own Local Panchayat Office</h2>
                    <p>
                        Whether your village is in Mysore, Pune, or anywhere else across the country, this platform adapts to your Gram Panchayat. Officials see only their Gram Panchayat's grievances and citizen directory, keeping governance focused and personal.
                    </p>
                    <ul class="charter-list">
                        <li><strong>Jurisdiction Routing:</strong> Complaints route automatically to the matching Gram Panchayat administration.</li>
                        <li><strong>Timestamped Audit Trail:</strong> Every review, department assignment, and field action is permanently logged.</li>
                        <li><strong>Accessible Anywhere:</strong> Mobile-friendly layout with Light &amp; Dark mode for comfortable reading day or night.</li>
                    </ul>
                    <div class="hero-actions mt-16">
                        <a href="/register" class="btn btn-primary">Register as Citizen</a>
                        <a href="/admin/register" class="btn btn-outline">Register Your Gram Panchayat</a>
                    </div>
                </div>
            </div>
        </section>

        <section class="section-block section-tinted">
            <div class="container">
                <div class="section-heading-center">
                    <h2>Civic Categories Supported</h2>
                    <p>Every essential village public service covered under one unified portal</p>
                </div>
                <div class="categories-grid">
                    ${categories.map(([cat, desc, icon]) => `
                        <div class="category-card">
                            <div class="category-icon-box" aria-hidden="true">${icon}</div>
                            <h3>${escapeHtml(cat)}</h3>
                            <p>${escapeHtml(desc)}</p>
                        </div>
                    `).join('')}
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Home', activeNav: 'home', content });
}

function renderRegisterPage(req, { errors = [], form = {}, knownGPs = [] }) {
    const errHtml = errors.length
        ? `<div class="alert alert-error"><ul class="error-list">${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`
        : '';

    const gpOptions = knownGPs
        .map((g) => `<option value="${escapeHtml(g.gram_panchayat)}">${escapeHtml(g.district ? `${g.gram_panchayat} (${g.district}, ${g.state})` : g.gram_panchayat)}</option>`)
        .join('');

    const content = `
        <section class="auth-section">
            <div class="container">
                <div class="auth-card auth-card-wide">
                    <div class="auth-header">
                        <span class="admin-role-pill">Citizen Enrollment</span>
                        <h1>Citizen Registration</h1>
                        <p>Choose your State, District, and Gram Panchayat to register your personal citizen portal account.</p>
                    </div>
                    ${errHtml}
                    <form method="post" action="/register" class="portal-form" novalidate>
                        ${csrfField(req)}
                        <div class="form-section-label">1. Personal Information</div>
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="full_name">Full Name <span class="req">*</span></label>
                                <input type="text" id="full_name" name="full_name" value="${escapeHtml(form.full_name || '')}" placeholder="Enter your full name" required>
                            </div>
                            <div class="form-group">
                                <label for="email">Email Address <span class="req">*</span></label>
                                <input type="email" id="email" name="email" value="${escapeHtml(form.email || '')}" placeholder="name@example.com" required>
                            </div>
                            <div class="form-group">
                                <label for="phone">Mobile Number <span class="req">*</span></label>
                                <input type="tel" id="phone" name="phone" value="${escapeHtml(form.phone || '')}" placeholder="10-digit mobile number" required>
                            </div>
                            <div class="form-group">
                                <label for="ward_no">Ward Number / Locality</label>
                                <input type="text" id="ward_no" name="ward_no" value="${escapeHtml(form.ward_no || '')}" placeholder="e.g., Ward 3">
                            </div>
                        </div>

                        <div class="form-section-label mt-16">2. Your Gram Panchayat &amp; Village Location</div>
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
                                <input type="text" id="gram_panchayat" name="gram_panchayat" list="knownGPsList" value="${escapeHtml(form.gram_panchayat || '')}" placeholder="Type or select your Gram Panchayat" required>
                                <datalist id="knownGPsList">${gpOptions}</datalist>
                            </div>
                            <div class="form-group">
                                <label for="village">Village Name <span class="req">*</span></label>
                                <input type="text" id="village" name="village" value="${escapeHtml(form.village || '')}" placeholder="Enter your village name" required>
                            </div>
                            <div class="form-group">
                                <label for="address">House / Street Address</label>
                                <input type="text" id="address" name="address" value="${escapeHtml(form.address || '')}" placeholder="Near landmark or street">
                            </div>
                        </div>

                        <div class="form-section-label mt-16">3. Account Security</div>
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
                        <button type="submit" class="btn btn-primary btn-block btn-lg">Create Citizen Account</button>
                    </form>
                    <div class="auth-footer-links">
                        Already registered? <a href="/login">Sign in to Citizen Portal</a> &bull;
                        Are you a Panchayat official? <a href="/admin/register">Register as Official</a>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Citizen Registration', activeNav: 'register', content });
}

function renderCitizenLoginPage(req, { error = '', email = '', citizenEmails = [] }) {
    const emailOptions = citizenEmails
        .map((u) => `<option value="${escapeHtml(u.email)}">${escapeHtml(`${u.full_name} — ${u.gram_panchayat || u.village || ''}`)}</option>`)
        .join('');

    const content = `
        <section class="auth-section">
            <div class="container">
                <div class="auth-card">
                    <div class="auth-header">
                        <span class="admin-role-pill">Citizen Access</span>
                        <h1>Citizen Login</h1>
                        <p>Sign in with your registered email and password to submit complaints and track your Gram Panchayat updates.</p>
                    </div>
                    ${error ? `<div class="alert alert-error">${escapeHtml(error)}</div>` : ''}
                    <form method="post" action="/login" class="portal-form" autocomplete="off" data-login-role="citizen" ${email ? 'data-has-posted-email="true"' : ''}>
                        ${csrfField(req)}
                        <div class="form-group">
                            <label for="citizen_email">Citizen Email Address</label>
                            <input
                                type="email"
                                id="citizen_email"
                                name="citizen_email"
                                list="citizenEmailSuggestions"
                                value="${escapeHtml(email)}"
                                autocomplete="off"
                                data-initial-empty="${email ? 'false' : 'true'}"
                                placeholder="Select or type your citizen email"
                                required
                            >
                            <datalist id="citizenEmailSuggestions">${emailOptions}</datalist>
                        </div>
                        <div class="form-group">
                            <label for="citizen_password">Password</label>
                            <div class="password-input-wrap">
                                <input type="password" id="citizen_password" name="citizen_password" autocomplete="current-password" placeholder="Enter your password" required>
                                <button type="button" class="password-toggle-btn" data-target="citizen_password" aria-label="Show password" title="Show password"></button>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Sign In as Citizen</button>
                    </form>
                    <div class="auth-footer-links">
                        New villager? <a href="/register">Register Your Account</a><br>
                        Gram Panchayat Official? <a href="/admin/login">Official Login</a> &bull; <a href="/admin/register">Official Registration</a>
                    </div>
                </div>
            </div>
        </section>`;

    return renderLayout(req, { title: 'Citizen Login', activeNav: 'login', content });
}

function renderTrackPage(req, { code = '', searchPerformed = false, complaint = null, timelineData = null }) {
    const user = currentUser(req);
    let resultHtml = '';

    if (searchPerformed && !complaint) {
        resultHtml = `
            <div class="alert alert-warning">
                No complaint found matching ID <strong>${escapeHtml(code)}</strong>. Please verify your Complaint ID and try again.
            </div>`;
    } else if (complaint) {
        let actionLink = '';
        if (isCitizen(req) && Number(complaint.user_id) === Number(user.id)) {
            actionLink = `<div class="mt-16"><a href="/citizen/complaint-details?id=${Number(complaint.id)}" class="btn btn-primary btn-sm">Open Full Complaint &amp; Feedback Page</a></div>`;
        } else if (isAdmin(req)) {
            actionLink = `<div class="mt-16"><a href="/admin/complaint-details?id=${Number(complaint.id)}" class="btn btn-primary btn-sm">Manage This Complaint in Admin Panel</a></div>`;
        }

        const jurisdiction = formatJurisdiction(complaint);

        resultHtml = `
            <div class="card mb-24">
                <div class="detail-top-row">
                    <div>
                        <span class="code-pill">${escapeHtml(complaint.complaint_code)}</span>
                        <h2 class="detail-title">${escapeHtml(complaint.title)}</h2>
                    </div>
                    <span class="badge ${escapeHtml(statusBadgeClass(complaint.status))}">${escapeHtml(complaint.status)}</span>
                </div>
                <div class="meta-grid mt-16">
                    <div><span class="meta-label">Category</span><strong>${escapeHtml(complaint.category)}</strong></div>
                    <div><span class="meta-label">Gram Panchayat Jurisdiction</span><strong>${escapeHtml(jurisdiction || complaint.village)}</strong></div>
                    <div><span class="meta-label">Village &amp; Location</span><strong>${escapeHtml(complaint.village)} &mdash; ${escapeHtml(complaint.location)}</strong></div>
                    <div><span class="meta-label">Assigned Department</span><strong>${complaint.department_name ? escapeHtml(complaint.department_name) : 'Not assigned yet'}</strong></div>
                    <div><span class="meta-label">Submitted On</span><strong>${escapeHtml(formatDateTime(complaint.created_at))}</strong></div>
                </div>
                ${complaint.official_remarks ? `<div class="official-remark-box mt-16"><strong>Latest Official Remark:</strong><p>${nl2br(complaint.official_remarks)}</p></div>` : ''}
                ${actionLink}
            </div>
            ${renderComplaintTimeline(timelineData, complaint)}`;
    }

    const content = `
        <section class="page-section">
            <div class="container">
                <div class="page-header-bar">
                    <div>
                        <h1>Track Your Complaint</h1>
                        <p>Enter your unique Complaint ID (e.g., <code>GP-2026-0001</code>) to inspect live resolution milestones.</p>
                    </div>
                </div>
                <div class="card mb-24">
                    <form method="get" action="/track" class="search-inline-form">
                        <div class="search-input-wrap">
                            <label for="code" class="sr-only">Complaint ID</label>
                            <input type="text" id="code" name="code" value="${escapeHtml(code)}" placeholder="Enter your Complaint ID (e.g., GP-2026-0001)" required>
                        </div>
                        <button type="submit" class="btn btn-primary">Track Complaint</button>
                    </form>
                </div>
                ${resultHtml}
            </div>
        </section>`;

    return renderLayout(req, { title: 'Track Complaint', activeNav: 'track', content });
}

module.exports = {
    renderHomePage,
    renderRegisterPage,
    renderCitizenLoginPage,
    renderTrackPage,
};
