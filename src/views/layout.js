'use strict';

const { currentUser, isCitizen, isAdmin, consumeFlash } = require('../auth');
const {
    APP_NAME,
    PORTAL_SUBTITLE,
    escapeHtml,
    nl2br,
    formatDateTime,
    statusBadgeClass,
} = require('../helpers');

function csrfField(req) {
    const token = req.session ? req.session.csrfToken : '';
    return `<input type="hidden" name="csrf_token" value="${escapeHtml(token)}">`;
}

function renderLayout(req, { title = '', activeNav = '', extraScripts = [], content = '' }) {
    const user = currentUser(req);
    const flash = consumeFlash(req);
    const fullTitle = title ? `${title} | ${APP_NAME}` : APP_NAME;
    const brandHref = isAdmin(req) ? '/admin/dashboard' : (isCitizen(req) ? '/citizen/dashboard' : '/');

    const dynamicSub = user && user.gram_panchayat
        ? `${user.gram_panchayat}${user.district ? `, ${user.district}` : ''}`
        : PORTAL_SUBTITLE;

    let navHtml = '';
    if (isCitizen(req)) {
        navHtml = `
            <a href="/citizen/dashboard" class="nav-link ${activeNav === 'dashboard' ? 'active' : ''}">Dashboard</a>
            <a href="/citizen/submit-complaint" class="nav-link ${activeNav === 'submit' ? 'active' : ''}">Submit Complaint</a>
            <a href="/citizen/my-complaints" class="nav-link ${activeNav === 'complaints' ? 'active' : ''}">My Complaints</a>
            <a href="/track" class="nav-link ${activeNav === 'track' ? 'active' : ''}">Track ID</a>
            <a href="/citizen/profile" class="nav-link ${activeNav === 'profile' ? 'active' : ''}">Profile</a>
            <a href="/logout" class="nav-link nav-cta-outline">Logout</a>
        `;
    } else if (isAdmin(req)) {
        navHtml = `
            <a href="/admin/dashboard" class="nav-link ${activeNav === 'admin_dashboard' ? 'active' : ''}">Dashboard</a>
            <a href="/admin/complaints" class="nav-link ${activeNav === 'admin_complaints' ? 'active' : ''}">Complaints</a>
            <a href="/admin/departments" class="nav-link ${activeNav === 'admin_departments' ? 'active' : ''}">Departments</a>
            <a href="/admin/citizens" class="nav-link ${activeNav === 'admin_citizens' ? 'active' : ''}">Citizens</a>
            <a href="/admin/feedback" class="nav-link ${activeNav === 'admin_feedback' ? 'active' : ''}">Feedback</a>
            <a href="/admin/reports" class="nav-link ${activeNav === 'admin_reports' ? 'active' : ''}">Reports</a>
            <a href="/logout" class="nav-link nav-cta-outline">Logout</a>
        `;
    } else {
        navHtml = `
            <a href="/" class="nav-link ${activeNav === 'home' ? 'active' : ''}">Home</a>
            <a href="/track" class="nav-link ${activeNav === 'track' ? 'active' : ''}">Track Complaint</a>
            <a href="/login" class="nav-link ${activeNav === 'login' ? 'active' : ''}">Citizen Login</a>
            <a href="/register" class="nav-link nav-cta ${activeNav === 'register' ? 'active' : ''}">Citizen Register</a>
            <a href="/admin/login" class="nav-link nav-cta-outline ${activeNav === 'admin_login' ? 'active' : ''}">Official Login</a>
        `;
    }

    const flashHtml = flash
        ? `<div class="container">
               <div class="alert alert-${escapeHtml(flash.type)}" role="alert">
                   <span>${escapeHtml(flash.message)}</span>
                   <button type="button" class="alert-close" aria-label="Close alert">&times;</button>
               </div>
           </div>`
        : '';

    const scriptsHtml = extraScripts
        .map((src) => `<script src="${escapeHtml(src)}"></script>`)
        .join('\n    ');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(fullTitle)}</title>
    <script>
        (function () {
            try {
                var saved = localStorage.getItem('gp_theme');
                if (saved === 'dark' || (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                    document.documentElement.setAttribute('data-theme', 'dark');
                }
            } catch (e) {}
        })();
    </script>
    <link rel="stylesheet" href="/assets/css/style.css">
</head>
<body>
    <div class="gov-tricolor-bar" aria-hidden="true">
        <span class="tri-saffron"></span>
        <span class="tri-white"></span>
        <span class="tri-green"></span>
    </div>

    <div class="top-gov-bar">
        <div class="container top-gov-inner">
            <span>Public Grievance &amp; Panchayat e-Governance Service &bull; All India Villages</span>
            <div class="top-gov-links">
                <span>Helpline: 1800-120-4500</span>
                ${user ? `<span class="user-pill">${user.role === 'admin' ? escapeHtml(user.designation || 'Official') : 'Citizen'}: <strong>${escapeHtml(user.full_name)}</strong></span>` : ''}
                <button type="button" id="themeToggle" class="theme-toggle-btn" aria-label="Toggle dark mode" title="Switch Light / Dark Mode">
                    <span class="theme-icon" id="themeIcon" aria-hidden="true">&#9790;</span>
                    <span id="themeLabel">Dark Mode</span>
                </button>
            </div>
        </div>
    </div>

    <header class="site-header">
        <div class="container nav-container">
            <a class="brand" href="${brandHref}">
                <img src="/assets/images/emblem.svg" alt="Gram Panchayat Emblem" class="brand-logo">
                <div class="brand-text">
                    <span class="brand-title">Gram Panchayat Portal</span>
                    <span class="brand-sub">${escapeHtml(dynamicSub)}</span>
                </div>
            </a>

            <button class="nav-toggle" id="navToggle" type="button" aria-label="Toggle navigation" aria-expanded="false">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <line x1="3" y1="6" x2="21" y2="6"></line>
                    <line x1="3" y1="12" x2="21" y2="12"></line>
                    <line x1="3" y1="18" x2="21" y2="18"></line>
                </svg>
            </button>

            <nav class="main-nav" id="mainNav" aria-label="Primary Navigation">
                ${navHtml}
            </nav>
        </div>
    </header>

    <main class="main-content">
        ${flashHtml}
        ${content}
    </main>

    <footer class="site-footer">
        <div class="container footer-grid">
            <div>
                <div class="footer-brand">
                    <img src="/assets/images/emblem.svg" alt="Emblem" width="40" height="40">
                    <div>
                        <strong>${escapeHtml(APP_NAME)}</strong>
                        <p class="footer-tagline">Open Citizen Grievance Platform for Every Gram Panchayat</p>
                    </div>
                </div>
                <p class="footer-note">
                    Built for villagers and Panchayat officials across all states and districts to register local civic issues, assign village departments, and track transparent resolution timelines.
                </p>
            </div>
            <div>
                <h4>Citizen &amp; Official Portals</h4>
                <ul class="footer-links">
                    <li><a href="/">Home Portal</a></li>
                    <li><a href="/track">Track Complaint Status</a></li>
                    <li><a href="/register">Citizen Registration</a></li>
                    <li><a href="/login">Citizen Login</a></li>
                    <li><a href="/admin/register">Official / Admin Registration</a></li>
                    <li><a href="/admin/login">Official / Admin Login</a></li>
                </ul>
            </div>
            <div>
                <h4>Citizen Seva Desk</h4>
                <p class="footer-contact">
                    Panchayat e-Governance Helpdesk<br>
                    Toll-Free Helpline: 1800-120-4500<br>
                    Email: support@panchayat.gov.in<br>
                    Service Hours: Mon &ndash; Sat, 9:30 AM to 5:30 PM
                </p>
            </div>
        </div>
        <div class="footer-bottom">
            <div class="container">
                <span>&copy; ${new Date().getFullYear()} ${escapeHtml(APP_NAME)}. Open Rural e-Governance Initiative.</span>
                <span>Accessible across all States, Districts &amp; Gram Panchayats</span>
            </div>
        </div>
    </footer>

    <script src="/assets/js/main.js"></script>
    ${scriptsHtml}
</body>
</html>`;
}

function renderComplaintTimeline(timelineData, complaint) {
    const { steps, history } = timelineData;

    const stepsHtml = steps.map((step) => {
        let stateClass = `step-${step.state}`;
        if (step.is_current) stateClass += ' step-active-highlight';

        let markerHtml = `<span>${Number(step.number)}</span>`;
        if (step.state === 'completed') {
            markerHtml = `
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>`;
        } else if (step.state === 'rejected') {
            markerHtml = `
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>`;
        }

        let pillHtml = '<span class="pending-pill">Pending</span>';
        if (step.is_current) pillHtml = '<span class="current-pill">Current Stage</span>';
        else if (step.state === 'completed') pillHtml = '<span class="completed-pill">Completed</span>';
        else if (step.state === 'skipped') pillHtml = '<span class="pending-pill">Skipped</span>';

        const remarksHtml = step.remarks
            ? `<div class="gp-step-remarks">
                   <strong>Official Remark:</strong>
                   <span>${nl2br(step.remarks)}</span>
                   ${step.actor_name ? `<small class="gp-step-actor">&mdash; Updated by ${escapeHtml(step.actor_name)}</small>` : ''}
               </div>`
            : '';

        return `
            <li class="gp-timeline-item ${escapeHtml(stateClass)}">
                <div class="gp-step-marker" aria-hidden="true">${markerHtml}</div>
                <div class="gp-step-content">
                    <div class="gp-step-top">
                        <div class="gp-step-title-wrap">
                            <h3 class="gp-step-title">${Number(step.number)}. ${escapeHtml(step.title)}</h3>
                            ${pillHtml}
                        </div>
                        <span class="gp-step-time">
                            ${step.timestamp ? escapeHtml(formatDateTime(step.timestamp)) : 'Awaiting update'}
                        </span>
                    </div>
                    <p class="gp-step-desc">${escapeHtml(step.desc)}</p>
                    ${remarksHtml}
                </div>
            </li>`;
    }).join('');

    const historyRowsHtml = history.length === 0
        ? '<p class="text-muted">No status updates recorded yet.</p>'
        : `<div class="table-responsive">
               <table class="data-table compact-table">
                   <thead>
                       <tr>
                           <th>Date &amp; Time</th>
                           <th>Status / Milestone</th>
                           <th>Remarks</th>
                           <th>Updated By</th>
                       </tr>
                   </thead>
                   <tbody>
                       ${[...history].reverse().map((entry) => `
                           <tr>
                               <td class="nowrap">${escapeHtml(formatDateTime(entry.created_at))}</td>
                               <td><span class="history-status-label">${escapeHtml(entry.status)}</span></td>
                               <td>${entry.remarks ? nl2br(entry.remarks) : '<span class="text-muted">No additional remarks</span>'}</td>
                               <td>${entry.actor_name ? escapeHtml(entry.actor_name) : 'System'}</td>
                           </tr>
                       `).join('')}
                   </tbody>
               </table>
           </div>`;

    return `
        <div class="timeline-card">
            <div class="timeline-header">
                <div>
                    <h2 class="section-title">Complaint Tracking Timeline</h2>
                    <p class="section-subtitle">Live step-by-step progress fetched from Gram Panchayat records</p>
                </div>
                <span class="badge ${escapeHtml(statusBadgeClass(complaint.status))}">
                    Current Status: ${escapeHtml(complaint.status)}
                </span>
            </div>

            <ol class="gp-timeline" aria-label="Complaint Progress Timeline">
                ${stepsHtml}
            </ol>

            <div class="history-log-section">
                <h3 class="history-log-title">Complete Status Update History</h3>
                ${historyRowsHtml}
            </div>
        </div>
    `;
}

module.exports = {
    csrfField,
    renderLayout,
    renderComplaintTimeline,
};
