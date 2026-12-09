'use strict';

const crypto = require('node:crypto');

const SESSION_COOKIE = 'gp_session';
const sessions = new Map();

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, keyHex] = storedHash.split(':');
    try {
        const keyBuf = Buffer.from(keyHex, 'hex');
        const derived = crypto.scryptSync(String(password), salt, 64);
        if (keyBuf.length !== derived.length) return false;
        return crypto.timingSafeEqual(keyBuf, derived);
    } catch {
        return false;
    }
}

function parseCookies(req) {
    const header = req.headers.cookie || '';
    const out = {};
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const name = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (name) {
            try {
                out[name] = decodeURIComponent(val);
            } catch {
                out[name] = val;
            }
        }
    }
    return out;
}

function buildSessionUser(user) {
    return {
        id: Number(user.id),
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        state: user.state || '',
        district: user.district || '',
        taluka: user.taluka || '',
        gram_panchayat: user.gram_panchayat || '',
        village: user.village || '',
        ward_no: user.ward_no || '',
        designation: user.designation || '',
        employee_id: user.employee_id || '',
        role: user.role,
    };
}

function getSession(req, res) {
    const cookies = parseCookies(req);
    const sid = cookies[SESSION_COOKIE];
    if (sid && sessions.has(sid)) {
        const sess = sessions.get(sid);
        req.session = sess;
        return sess;
    }

    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: null,
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: null,
    };
    sessions.set(newSid, sess);
    if (res) {
        res.setHeader(
            'Set-Cookie',
            `${SESSION_COOKIE}=${newSid}; Path=/; HttpOnly; SameSite=Lax`
        );
    }
    req.session = sess;
    return sess;
}

function loginUser(req, res, user) {
    const oldFlash = req.session ? req.session.flash : null;
    if (req.session && sessions.has(req.session.id)) {
        sessions.delete(req.session.id);
    }
    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: buildSessionUser(user),
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: oldFlash,
    };
    sessions.set(newSid, sess);
    req.session = sess;
    res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=${newSid}; Path=/; HttpOnly; SameSite=Lax`
    );
}

function refreshSessionUser(db, req) {
    if (!req.session || !req.session.user) return;
    const row = db
        .prepare(
            `SELECT id, full_name, email, phone, state, district, taluka, gram_panchayat,
                    village, ward_no, designation, employee_id, role
             FROM users WHERE id = ? AND is_active = 1 LIMIT 1`
        )
        .get(req.session.user.id);
    if (row) {
        req.session.user = buildSessionUser(row);
    }
}

function logoutUser(req, res) {
    if (req.session && sessions.has(req.session.id)) {
        sessions.delete(req.session.id);
    }
    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: null,
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: null,
    };
    sessions.set(newSid, sess);
    req.session = sess;
    res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=${newSid}; Path=/; HttpOnly; SameSite=Lax`
    );
}

function setFlash(req, type, message) {
    if (!req.session) return;
    req.session.flash = { type, message };
}

function consumeFlash(req) {
    if (!req.session || !req.session.flash) return null;
    const flash = req.session.flash;
    req.session.flash = null;
    return flash;
}

function verifyCsrfToken(req, submittedToken) {
    if (!req.session || !req.session.csrfToken || !submittedToken) return false;
    const a = Buffer.from(req.session.csrfToken);
    const b = Buffer.from(String(submittedToken));
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function currentUser(req) {
    return req.session && req.session.user ? req.session.user : null;
}

function isCitizen(req) {
    return Boolean(currentUser(req) && currentUser(req).role === 'citizen');
}

function isAdmin(req) {
    return Boolean(currentUser(req) && currentUser(req).role === 'admin');
}

function redirect(res, location) {
    res.writeHead(302, { Location: location });
    res.end();
}

function requireCitizen(req, res) {
    const user = currentUser(req);
    if (!user) {
        setFlash(req, 'warning', 'Please log in as a citizen to access your dashboard.');
        redirect(res, '/login');
        return null;
    }
    if (user.role !== 'citizen') {
        setFlash(req, 'info', 'You are signed in as a Gram Panchayat administrator.');
        redirect(res, '/admin/dashboard');
        return null;
    }
    return user;
}

function requireAdmin(req, res) {
    const user = currentUser(req);
    if (!user) {
        setFlash(req, 'warning', 'Administrator authentication is required.');
        redirect(res, '/admin/login');
        return null;
    }
    if (user.role !== 'admin') {
        setFlash(req, 'error', 'Access denied. Only authorized Gram Panchayat administrators may access this page.');
        redirect(res, '/citizen/dashboard');
        return null;
    }
    return user;
}

module.exports = {
    hashPassword,
    verifyPassword,
    getSession,
    loginUser,
    refreshSessionUser,
    logoutUser,
    setFlash,
    consumeFlash,
    verifyCsrfToken,
    currentUser,
    isCitizen,
    isAdmin,
    redirect,
    requireCitizen,
    requireAdmin,
};
