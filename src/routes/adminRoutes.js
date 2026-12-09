'use strict';

const {
    hashPassword,
    verifyPassword,
    loginUser,
    setFlash,
    verifyCsrfToken,
    isAdmin,
    isCitizen,
    requireAdmin,
    redirect,
} = require('../auth');
const {
    CATEGORIES,
    STATUSES,
    PRIORITIES,
    OFFICIAL_DESIGNATIONS,
    getKnownGramPanchayats,
    localTimestamp,
    statusToStepKey,
    recordStatusHistory,
    parseRequestBody,
    getComplaintTimelineData,
    sendHtml,
} = require('../helpers');
const {
    renderAdminLoginPage,
    renderAdminRegisterPage,
    renderAdminDashboard,
    renderAdminComplaintsPage,
    renderAdminComplaintDetailsPage,
    renderDepartmentsPage,
    renderCitizensPage,
    renderFeedbackPage,
    renderReportsPage,
} = require('../views/adminPages');

function csvCell(value) {
    const str = String(value ?? '');
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function buildJurisdictionClause(admin, alias = 'c') {
    const gp = String(admin.gram_panchayat || '').trim();
    const dist = String(admin.district || '').trim();
    if (gp && dist) {
        return {
            clause: `LOWER(${alias}.gram_panchayat) = LOWER(?) AND LOWER(${alias}.district) = LOWER(?)`,
            params: [gp, dist],
        };
    }
    if (gp) {
        return {
            clause: `LOWER(${alias}.gram_panchayat) = LOWER(?)`,
            params: [gp],
        };
    }
    return { clause: '1=1', params: [] };
}

async function handleAdminRoutes(req, res, urlObj, db) {
    const pathname = urlObj.pathname;
    if (!pathname.startsWith('/admin/')) return false;

    if (pathname === '/admin/register') {
        if (isAdmin(req)) { redirect(res, '/admin/dashboard'); return true; }
        if (isCitizen(req)) { redirect(res, '/citizen/dashboard'); return true; }

        const knownGPs = getKnownGramPanchayats(db);
        const form = {
            full_name: '', designation: '', employee_id: '', phone: '', email: '', address: '',
            state: '', district: '', taluka: '', gram_panchayat: '',
        };
        const errors = [];

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                errors.push('Invalid security token. Please refresh and try again.');
            } else {
                form.full_name = String(fields.full_name || '').trim();
                form.designation = String(fields.designation || '').trim();
                form.employee_id = String(fields.employee_id || '').trim().toUpperCase();
                form.phone = String(fields.phone || '').trim();
                form.email = String(fields.email || '').trim().toLowerCase();
                form.address = String(fields.address || '').trim();
                form.state = String(fields.state || '').trim();
                form.district = String(fields.district || '').trim();
                form.taluka = String(fields.taluka || '').trim();
                form.gram_panchayat = String(fields.gram_panchayat || '').trim();
                const password = String(fields.password || '');
                const confirmPassword = String(fields.confirm_password || '');

                if (form.full_name.length < 3) errors.push('Please enter your full name (at least 3 characters).');
                if (!OFFICIAL_DESIGNATIONS.includes(form.designation)) errors.push('Please select a valid official designation.');
                if (!/^[A-Z0-9\-]{4,24}$/.test(form.employee_id)) errors.push('Please enter a valid Employee / Panchayat ID (4-24 letters, numbers, or hyphens).');
                if (!/^[0-9]{10,15}$/.test(form.phone.replace(/[\s\-+]/g, ''))) errors.push('Please enter a valid 10-digit mobile number.');
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.push('Please enter a valid official email address.');
                if (form.state.length < 2) errors.push('Please enter your State.');
                if (form.district.length < 2) errors.push('Please enter your District.');
                if (form.taluka.length < 2) errors.push('Please enter your Taluka / Block.');
                if (form.gram_panchayat.length < 2) errors.push('Please enter your Gram Panchayat name.');
                if (password.length < 6) errors.push('Password must be at least 6 characters long.');
                if (password !== confirmPassword) errors.push('Password and Confirm Password do not match.');

                if (errors.length === 0) {
                    const existing = db.prepare('SELECT id FROM users WHERE email = ? LIMIT 1').get(form.email);
                    if (existing) {
                        errors.push('An account with this email already exists. Please log in instead.');
                    } else {
                        const pwdHash = hashPassword(password);
                        const result = db.prepare(
                            `INSERT INTO users (
                                full_name, email, phone, state, district, taluka, gram_panchayat,
                                village, ward_no, address, designation, employee_id, password_hash, role
                             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'GP Office', ?, ?, ?, ?, 'admin')`
                        ).run(
                            form.full_name, form.email, form.phone,
                            form.state, form.district, form.taluka, form.gram_panchayat,
                            form.gram_panchayat, form.address, form.designation, form.employee_id, pwdHash
                        );

                        loginUser(req, res, {
                            id: Number(result.lastInsertRowid),
                            ...form,
                            village: form.gram_panchayat,
                            ward_no: 'GP Office',
                            role: 'admin',
                        });
                        setFlash(req, 'success', `Official account created for ${form.gram_panchayat} (${form.district}).`);
                        redirect(res, '/admin/dashboard');
                        return true;
                    }
                }
            }
        }

        sendHtml(res, renderAdminRegisterPage(req, { errors, form, knownGPs }));
        return true;
    }

    if (pathname === '/admin/login') {
        if (isAdmin(req)) { redirect(res, '/admin/dashboard'); return true; }
        if (isCitizen(req)) { redirect(res, '/citizen/dashboard'); return true; }

        const adminEmails = db.prepare(
            "SELECT email, full_name, designation, gram_panchayat FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id DESC LIMIT 15"
        ).all();

        let error = '';
        let email = '';

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                error = 'Invalid security token. Please refresh and try again.';
            } else {
                email = String(fields.admin_email || fields.email || '').trim().toLowerCase();
                const password = String(fields.admin_password || fields.password || '');
                if (!email || !password) {
                    error = 'Please enter official email and password.';
                } else {
                    const admin = db.prepare(
                        `SELECT id, full_name, email, phone, state, district, taluka, gram_panchayat,
                                village, ward_no, designation, employee_id, password_hash, role, is_active
                         FROM users WHERE email = ? AND role = 'admin' LIMIT 1`
                    ).get(email);

                    if (admin && Number(admin.is_active) === 1 && verifyPassword(password, admin.password_hash)) {
                        loginUser(req, res, admin);
                        setFlash(req, 'success', `Logged in to ${admin.gram_panchayat || 'Gram Panchayat'} Administration Portal.`);
                        redirect(res, '/admin/dashboard');
                        return true;
                    }
                    error = 'Invalid administrator credentials.';
                }
            }
        }

        sendHtml(res, renderAdminLoginPage(req, { error, email, adminEmails }));
        return true;
    }

    const admin = requireAdmin(req, res);
    if (!admin) return true;
    const adminId = Number(admin.id);
    const jurC = buildJurisdictionClause(admin, 'c');
    const jurU = buildJurisdictionClause(admin, 'u');

    if (pathname === '/admin/dashboard' && req.method === 'GET') {
        const kpi = db.prepare(
            `SELECT
                COUNT(*) AS total_complaints,
                SUM(CASE WHEN c.status IN ('Submitted', 'Under Review') THEN 1 ELSE 0 END) AS pending_complaints,
                SUM(CASE WHEN c.status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress_complaints,
                SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_complaints,
                SUM(CASE WHEN c.status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_complaints
             FROM complaints c
             WHERE ${jurC.clause}`
        ).get(...jurC.params);

        const totalCitizens = db.prepare(
            `SELECT COUNT(*) AS cnt FROM users u WHERE u.role = 'citizen' AND ${jurU.clause}`
        ).get(...jurU.params).cnt;

        const avgRow = db.prepare(
            `SELECT ROUND(AVG(f.rating), 1) AS avg_rating
             FROM feedback f
             INNER JOIN complaints c ON f.complaint_id = c.id
             WHERE ${jurC.clause}`
        ).get(...jurC.params);
        const avgRating = avgRow ? avgRow.avg_rating : null;

        const categoryRows = db.prepare(
            `SELECT c.category,
                    COUNT(*) AS total,
                    SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
                    SUM(CASE WHEN c.status IN ('Submitted', 'Under Review', 'In Progress') THEN 1 ELSE 0 END) AS open_count
             FROM complaints c
             WHERE ${jurC.clause}
             GROUP BY c.category
             ORDER BY total DESC`
        ).all(...jurC.params);

        const catCountsMap = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
        for (const row of categoryRows) {
            catCountsMap[row.category] = Number(row.total);
        }

        const statusRows = db.prepare(
            `SELECT c.status, COUNT(*) AS cnt FROM complaints c WHERE ${jurC.clause} GROUP BY c.status`
        ).all(...jurC.params);
        const statusMap = Object.fromEntries(STATUSES.map((s) => [s, 0]));
        for (const sRow of statusRows) {
            statusMap[sRow.status] = Number(sRow.cnt);
        }

        const recentComplaints = db.prepare(
            `SELECT c.*, u.full_name AS citizen_name, d.name AS department_name
             FROM complaints c
             INNER JOIN users u ON c.user_id = u.id
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE ${jurC.clause}
             ORDER BY c.created_at DESC, c.id DESC
             LIMIT 8`
        ).all(...jurC.params);

        sendHtml(
            res,
            renderAdminDashboard(req, {
                admin,
                kpi,
                totalCitizens,
                avgRating,
                categoryRows,
                catCountsMap,
                statusMap,
                recentComplaints,
            })
        );
        return true;
    }

    if (pathname === '/admin/complaints' && req.method === 'GET') {
        const searchCodeOrText = String(urlObj.searchParams.get('q') || '').trim();
        const categoryFilter = String(urlObj.searchParams.get('category') || '').trim();
        const statusFilter = String(urlObj.searchParams.get('status') || '').trim();
        const dateFrom = String(urlObj.searchParams.get('date_from') || '').trim();
        const dateTo = String(urlObj.searchParams.get('date_to') || '').trim();
        const scope = String(urlObj.searchParams.get('scope') || 'mine').trim() === 'all' ? 'all' : 'mine';

        const where = [];
        const params = [];

        if (scope === 'mine') {
            where.push(jurC.clause);
            params.push(...jurC.params);
        } else {
            where.push('1=1');
        }

        if (searchCodeOrText) {
            where.push('(c.complaint_code LIKE ? OR c.title LIKE ? OR u.full_name LIKE ? OR c.village LIKE ? OR c.gram_panchayat LIKE ?)');
            const like = `%${searchCodeOrText}%`;
            params.push(like, like, like, like, like);
        }
        if (CATEGORIES.includes(categoryFilter)) {
            where.push('c.category = ?');
            params.push(categoryFilter);
        }
        if (STATUSES.includes(statusFilter)) {
            where.push('c.status = ?');
            params.push(statusFilter);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
            where.push('date(c.created_at) >= ?');
            params.push(dateFrom);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
            where.push('date(c.created_at) <= ?');
            params.push(dateTo);
        }

        const complaints = db.prepare(
            `SELECT c.*, u.full_name AS citizen_name, u.phone AS citizen_phone, d.name AS department_name
             FROM complaints c
             INNER JOIN users u ON c.user_id = u.id
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE ${where.join(' AND ')}
             ORDER BY c.created_at DESC, c.id DESC`
        ).all(...params);

        sendHtml(
            res,
            renderAdminComplaintsPage(req, {
                admin,
                complaints,
                searchCodeOrText,
                categoryFilter,
                statusFilter,
                dateFrom,
                dateTo,
                scope,
            })
        );
        return true;
    }

    if (pathname === '/admin/complaint-details') {
        const complaintId = Number(urlObj.searchParams.get('id') || 0);
        if (!Number.isInteger(complaintId) || complaintId <= 0) {
            setFlash(req, 'error', 'Invalid complaint ID.');
            redirect(res, '/admin/complaints');
            return true;
        }

        const complaint = db.prepare(
            `SELECT c.*, u.full_name AS citizen_name, u.email AS citizen_email, u.phone AS citizen_phone,
                    u.ward_no AS citizen_ward, u.address AS citizen_address,
                    d.name AS department_name, d.head_name AS department_head
             FROM complaints c
             INNER JOIN users u ON c.user_id = u.id
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE c.id = ?
             LIMIT 1`
        ).get(complaintId);

        if (!complaint) {
            setFlash(req, 'error', 'Complaint record not found.');
            redirect(res, '/admin/complaints');
            return true;
        }

        const departments = db.prepare(
            `SELECT id, name, head_name FROM departments
             WHERE gram_panchayat IS NULL OR LOWER(gram_panchayat) = LOWER(?)
             ORDER BY name ASC`
        ).all(admin.gram_panchayat || '');
        const deptById = new Map(departments.map((d) => [Number(d.id), d]));

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                setFlash(req, 'error', 'Invalid security token. Please try again.');
                redirect(res, `/admin/complaint-details?id=${complaintId}`);
                return true;
            }

            const newDeptId = fields.department_id ? Number(fields.department_id) : null;
            const newStatus = String(fields.status || complaint.status).trim();
            const newPriority = PRIORITIES.includes(String(fields.priority || ''))
                ? String(fields.priority)
                : complaint.priority;
            const remarks = String(fields.official_remarks || '').trim();
            const resolutionDetails = String(fields.resolution_details || '').trim();

            if (!STATUSES.includes(newStatus)) {
                setFlash(req, 'error', 'Invalid complaint status selected.');
                redirect(res, `/admin/complaint-details?id=${complaintId}`);
                return true;
            }
            if (newDeptId !== null && !deptById.has(newDeptId)) {
                setFlash(req, 'error', 'Selected department does not exist.');
                redirect(res, `/admin/complaint-details?id=${complaintId}`);
                return true;
            }

            const oldDeptId = complaint.department_id ? Number(complaint.department_id) : null;
            const oldStatus = complaint.status;
            const deptChanged = newDeptId !== null && newDeptId !== oldDeptId;
            const statusChanged = newStatus !== oldStatus;

            const now = localTimestamp();
            let assignedAt = complaint.assigned_at;
            if (deptChanged) assignedAt = now;
            else if (newDeptId === null) assignedAt = null;

            let resolvedAt = complaint.resolved_at;
            if (newStatus === 'Resolved' && oldStatus !== 'Resolved') resolvedAt = now;
            else if (newStatus !== 'Resolved') resolvedAt = null;

            db.exec('BEGIN');
            try {
                db.prepare(
                    `UPDATE complaints
                     SET department_id = ?, status = ?, priority = ?, official_remarks = ?,
                         resolution_details = ?, assigned_at = ?, resolved_at = ?, updated_at = ?
                     WHERE id = ?`
                ).run(
                    newDeptId,
                    newStatus,
                    newPriority,
                    remarks || complaint.official_remarks || null,
                    resolutionDetails || complaint.resolution_details || null,
                    assignedAt,
                    resolvedAt,
                    now,
                    complaintId
                );

                if (deptChanged) {
                    const deptInfo = deptById.get(newDeptId);
                    let assignNote = `Assigned to ${deptInfo.name} (Officer: ${deptInfo.head_name}).`;
                    if (!statusChanged && remarks) assignNote += ` ${remarks}`;
                    recordStatusHistory(db, complaintId, 'assigned', 'Assigned to Department', assignNote, adminId);
                }

                if (statusChanged) {
                    const stepKey = statusToStepKey(newStatus);
                    let logRemark = remarks;
                    if (newStatus === 'Resolved' && resolutionDetails) {
                        logRemark = logRemark ? `${logRemark}\nResolution: ${resolutionDetails}` : resolutionDetails;
                    }
                    if (!logRemark) {
                        logRemark = `Status updated to ${newStatus} by ${admin.full_name} (${admin.gram_panchayat}).`;
                    }
                    recordStatusHistory(db, complaintId, stepKey, newStatus, logRemark, adminId);
                } else if (!deptChanged && (remarks || resolutionDetails)) {
                    recordStatusHistory(
                        db,
                        complaintId,
                        statusToStepKey(newStatus),
                        `${newStatus} (Update)`,
                        remarks || resolutionDetails,
                        adminId
                    );
                }

                db.exec('COMMIT');
                setFlash(req, 'success', 'Complaint status and timeline updated successfully.');
            } catch (err) {
                db.exec('ROLLBACK');
                setFlash(req, 'error', 'Failed to update complaint. Please try again.');
            }

            redirect(res, `/admin/complaint-details?id=${complaintId}`);
            return true;
        }

        const feedback = db.prepare('SELECT * FROM feedback WHERE complaint_id = ? LIMIT 1').get(complaintId) || null;
        const timelineData = getComplaintTimelineData(db, complaint);

        sendHtml(res, renderAdminComplaintDetailsPage(req, { complaint, departments, feedback, timelineData }));
        return true;
    }

    if (pathname === '/admin/departments') {
        const errors = [];
        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                errors.push('Invalid security token.');
            } else {
                const name = String(fields.name || '').trim();
                const headName = String(fields.head_name || '').trim();
                const contactPhone = String(fields.contact_phone || '').trim();
                const contactEmail = String(fields.contact_email || '').trim();
                const description = String(fields.description || '').trim();

                if (name.length < 3) errors.push('Department name must be at least 3 characters.');
                if (!headName) errors.push('Department head name is required.');
                if (!contactPhone) errors.push('Contact phone is required.');

                if (errors.length === 0) {
                    const dup = db.prepare(
                        'SELECT id FROM departments WHERE LOWER(name) = LOWER(?) AND (gram_panchayat IS NULL OR LOWER(gram_panchayat) = LOWER(?)) LIMIT 1'
                    ).get(name, admin.gram_panchayat || '');
                    if (dup) {
                        errors.push('A department with that name already exists for your Gram Panchayat.');
                    } else {
                        db.prepare(
                            `INSERT INTO departments (gram_panchayat, name, head_name, contact_phone, contact_email, description)
                             VALUES (?, ?, ?, ?, ?, ?)`
                        ).run(admin.gram_panchayat || null, name, headName, contactPhone, contactEmail, description);
                        setFlash(req, 'success', `Department '${name}' added for ${admin.gram_panchayat}.`);
                        redirect(res, '/admin/departments');
                        return true;
                    }
                }
            }
        }

        const departments = db.prepare(
            `SELECT d.*,
                    COUNT(c.id) AS total_assigned,
                    SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_count
             FROM departments d
             LEFT JOIN complaints c ON d.id = c.department_id AND ${jurC.clause}
             WHERE d.gram_panchayat IS NULL OR LOWER(d.gram_panchayat) = LOWER(?)
             GROUP BY d.id
             ORDER BY d.gram_panchayat DESC, d.name ASC`
        ).all(...jurC.params, admin.gram_panchayat || '');

        sendHtml(res, renderDepartmentsPage(req, { admin, departments, errors }));
        return true;
    }

    if (pathname === '/admin/citizens' && req.method === 'GET') {
        const search = String(urlObj.searchParams.get('q') || '').trim();
        const where = ["u.role = 'citizen'", jurU.clause];
        const params = [...jurU.params];

        if (search) {
            where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.village LIKE ? OR u.phone LIKE ?)');
            const like = `%${search}%`;
            params.push(like, like, like, like);
        }

        const citizens = db.prepare(
            `SELECT u.id, u.full_name, u.email, u.phone, u.village, u.ward_no, u.created_at,
                    COUNT(c.id) AS total_complaints,
                    SUM(CASE WHEN c.status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_complaints
             FROM users u
             LEFT JOIN complaints c ON u.id = c.user_id
             WHERE ${where.join(' AND ')}
             GROUP BY u.id
             ORDER BY u.created_at DESC`
        ).all(...params);

        sendHtml(res, renderCitizensPage(req, { admin, citizens, search }));
        return true;
    }

    if (pathname === '/admin/feedback' && req.method === 'GET') {
        const summary = db.prepare(
            `SELECT COUNT(*) AS total_feedback, ROUND(AVG(f.rating), 2) AS avg_rating
             FROM feedback f
             INNER JOIN complaints c ON f.complaint_id = c.id
             WHERE ${jurC.clause}`
        ).get(...jurC.params);

        const feedbackList = db.prepare(
            `SELECT f.*, u.full_name AS citizen_name, u.village, c.complaint_code, c.title AS complaint_title, c.category
             FROM feedback f
             INNER JOIN users u ON f.user_id = u.id
             INNER JOIN complaints c ON f.complaint_id = c.id
             WHERE ${jurC.clause}
             ORDER BY f.created_at DESC`
        ).all(...jurC.params);

        sendHtml(res, renderFeedbackPage(req, { admin, summary, feedbackList }));
        return true;
    }

    if (pathname === '/admin/reports' && req.method === 'GET') {
        const dateFrom = String(urlObj.searchParams.get('date_from') || '').trim();
        const dateTo = String(urlObj.searchParams.get('date_to') || '').trim();
        const categoryFilter = String(urlObj.searchParams.get('category') || '').trim();
        const statusFilter = String(urlObj.searchParams.get('status') || '').trim();

        const where = [jurC.clause];
        const params = [...jurC.params];

        if (CATEGORIES.includes(categoryFilter)) {
            where.push('c.category = ?');
            params.push(categoryFilter);
        }
        if (STATUSES.includes(statusFilter)) {
            where.push('c.status = ?');
            params.push(statusFilter);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
            where.push('date(c.created_at) >= ?');
            params.push(dateFrom);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
            where.push('date(c.created_at) <= ?');
            params.push(dateTo);
        }

        const rows = db.prepare(
            `SELECT c.*, u.full_name AS citizen_name, u.phone AS citizen_phone, d.name AS department_name
             FROM complaints c
             INNER JOIN users u ON c.user_id = u.id
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE ${where.join(' AND ')}
             ORDER BY c.created_at DESC`
        ).all(...params);

        if (urlObj.searchParams.get('export') === 'csv') {
            const headers = [
                'Complaint ID', 'Title', 'Category', 'Priority', 'Status',
                'Citizen Name', 'Citizen Phone', 'State', 'District', 'Taluka',
                'Gram Panchayat', 'Village', 'Location',
                'Assigned Department', 'Submitted At', 'Resolved At', 'Official Remarks',
            ];
            const lines = [headers.map(csvCell).join(',')];
            for (const r of rows) {
                lines.push([
                    r.complaint_code, r.title, r.category, r.priority, r.status,
                    r.citizen_name, r.citizen_phone, r.state, r.district, r.taluka,
                    r.gram_panchayat, r.village, r.location,
                    r.department_name || 'Unassigned', r.created_at, r.resolved_at || '', r.official_remarks || '',
                ].map(csvCell).join(','));
            }
            res.writeHead(200, {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="gram_panchayat_report_${Date.now()}.csv"`,
            });
            res.end(lines.join('\r\n'));
            return true;
        }

        const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
        const categoryCounts = {};
        for (const r of rows) {
            statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
            categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
        }

        sendHtml(
            res,
            renderReportsPage(req, {
                admin,
                rows,
                statusCounts,
                categoryCounts,
                dateFrom,
                dateTo,
                categoryFilter,
                statusFilter,
            })
        );
        return true;
    }

    return false;
}

module.exports = { handleAdminRoutes };
