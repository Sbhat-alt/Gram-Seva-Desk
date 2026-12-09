'use strict';

const {
    hashPassword,
    verifyPassword,
    loginUser,
    logoutUser,
    setFlash,
    verifyCsrfToken,
    isCitizen,
    isAdmin,
    redirect,
} = require('../auth');
const {
    getKnownGramPanchayats,
    parseRequestBody,
    getComplaintTimelineData,
    sendHtml,
} = require('../helpers');
const {
    renderHomePage,
    renderRegisterPage,
    renderCitizenLoginPage,
    renderTrackPage,
} = require('../views/publicPages');

async function handlePublicRoutes(req, res, urlObj, db) {
    const pathname = urlObj.pathname;

    if (pathname === '/' && req.method === 'GET') {
        const statsRow = db.prepare(
            `SELECT
                COUNT(*) AS total_complaints,
                SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_complaints,
                SUM(CASE WHEN status IN ('Submitted', 'Under Review', 'In Progress') THEN 1 ELSE 0 END) AS active_complaints
             FROM complaints`
        ).get();
        const citizensRow = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'citizen'").get();
        const gpRow = db.prepare("SELECT COUNT(DISTINCT LOWER(gram_panchayat)) AS cnt FROM users WHERE gram_panchayat != ''").get();
        sendHtml(res, renderHomePage(req, {
            statsRow,
            citizensCount: citizensRow.cnt,
            panchayatCount: gpRow.cnt,
        }));
        return true;
    }

    if (pathname === '/register') {
        if (isCitizen(req)) { redirect(res, '/citizen/dashboard'); return true; }
        if (isAdmin(req)) { redirect(res, '/admin/dashboard'); return true; }

        const knownGPs = getKnownGramPanchayats(db);
        const form = {
            full_name: '', email: '', phone: '',
            state: '', district: '', taluka: '', gram_panchayat: '',
            village: '', ward_no: '', address: '',
        };
        const errors = [];

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                errors.push('Invalid security token. Please refresh the page and try again.');
            } else {
                form.full_name = String(fields.full_name || '').trim();
                form.email = String(fields.email || '').trim().toLowerCase();
                form.phone = String(fields.phone || '').trim();
                form.state = String(fields.state || '').trim();
                form.district = String(fields.district || '').trim();
                form.taluka = String(fields.taluka || '').trim();
                form.gram_panchayat = String(fields.gram_panchayat || '').trim();
                form.village = String(fields.village || '').trim();
                form.ward_no = String(fields.ward_no || '').trim();
                form.address = String(fields.address || '').trim();
                const password = String(fields.password || '');
                const confirmPassword = String(fields.confirm_password || '');

                if (form.full_name.length < 3) errors.push('Please enter your full name (at least 3 characters).');
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.push('Please enter a valid email address.');
                if (!/^[0-9]{10,15}$/.test(form.phone.replace(/[\s\-+]/g, ''))) errors.push('Please enter a valid 10-digit mobile number.');
                if (form.state.length < 2) errors.push('Please enter your State.');
                if (form.district.length < 2) errors.push('Please enter your District.');
                if (form.taluka.length < 2) errors.push('Please enter your Taluka / Block.');
                if (form.gram_panchayat.length < 2) errors.push('Please enter your Gram Panchayat name.');
                if (!form.village) errors.push('Please enter your village name.');
                if (password.length < 6) errors.push('Password must be at least 6 characters long.');
                if (password !== confirmPassword) errors.push('Password and Confirm Password do not match.');

                if (errors.length === 0) {
                    const existing = db.prepare('SELECT id FROM users WHERE email = ? LIMIT 1').get(form.email);
                    if (existing) {
                        errors.push('An account with this email address already exists. Please log in instead.');
                    } else {
                        const pwdHash = hashPassword(password);
                        const result = db.prepare(
                            `INSERT INTO users (
                                full_name, email, phone, state, district, taluka, gram_panchayat,
                                village, ward_no, address, password_hash, role
                             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'citizen')`
                        ).run(
                            form.full_name, form.email, form.phone,
                            form.state, form.district, form.taluka, form.gram_panchayat,
                            form.village, form.ward_no, form.address, pwdHash
                        );

                        loginUser(req, res, {
                            id: Number(result.lastInsertRowid),
                            ...form,
                            role: 'citizen',
                        });
                        setFlash(req, 'success', `Registration successful! Welcome to ${form.gram_panchayat} Citizen Portal.`);
                        redirect(res, '/citizen/dashboard');
                        return true;
                    }
                }
            }
        }

        sendHtml(res, renderRegisterPage(req, { errors, form, knownGPs }));
        return true;
    }

    if (pathname === '/login') {
        if (isCitizen(req)) { redirect(res, '/citizen/dashboard'); return true; }
        if (isAdmin(req)) { redirect(res, '/admin/dashboard'); return true; }

        const citizenEmails = db.prepare(
            "SELECT email, full_name, gram_panchayat, village FROM users WHERE role = 'citizen' AND is_active = 1 ORDER BY id DESC LIMIT 15"
        ).all();

        let error = '';
        let email = '';

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                error = 'Invalid security token. Please refresh and try again.';
            } else {
                email = String(fields.citizen_email || fields.email || '').trim().toLowerCase();
                const password = String(fields.citizen_password || fields.password || '');

                if (!email || !password) {
                    error = 'Please enter both your email address and password.';
                } else {
                    const user = db.prepare(
                        `SELECT id, full_name, email, phone, state, district, taluka, gram_panchayat,
                                village, ward_no, designation, employee_id, password_hash, role, is_active
                         FROM users WHERE email = ? AND role = 'citizen' LIMIT 1`
                    ).get(email);

                    if (user && Number(user.is_active) === 1 && verifyPassword(password, user.password_hash)) {
                        loginUser(req, res, user);
                        setFlash(req, 'success', `Welcome back, ${user.full_name}!`);
                        redirect(res, '/citizen/dashboard');
                        return true;
                    }
                    error = 'Invalid citizen email or password. (Officials must use the Official Login page.)';
                }
            }
        }

        sendHtml(res, renderCitizenLoginPage(req, { error, email, citizenEmails }));
        return true;
    }

    if (pathname === '/logout') {
        const wasAdmin = isAdmin(req);
        logoutUser(req, res);
        setFlash(req, 'info', 'You have been logged out safely.');
        redirect(res, wasAdmin ? '/admin/login' : '/login');
        return true;
    }

    if (pathname === '/track' && req.method === 'GET') {
        const code = String(urlObj.searchParams.get('code') || '').trim().toUpperCase();
        const searchPerformed = code !== '';
        let complaint = null;
        let timelineData = null;

        if (searchPerformed) {
            complaint = db.prepare(
                `SELECT c.*, d.name AS department_name, d.head_name AS department_head, u.full_name AS citizen_name
                 FROM complaints c
                 LEFT JOIN departments d ON c.department_id = d.id
                 LEFT JOIN users u ON c.user_id = u.id
                 WHERE c.complaint_code = ?
                 LIMIT 1`
            ).get(code) || null;

            if (complaint) {
                timelineData = getComplaintTimelineData(db, complaint);
            }
        }

        sendHtml(res, renderTrackPage(req, { code, searchPerformed, complaint, timelineData }));
        return true;
    }

    return false;
}

module.exports = { handlePublicRoutes };
