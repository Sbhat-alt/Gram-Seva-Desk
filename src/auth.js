'use strict';

const crypto = require('node:crypto');

const SESSION_COOKIE = 'gp_session';
const memorySessions = new Map();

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

function readStoredSession(db, sid) {
    if (!sid) return null;
    if (db) {
        try {
            const row = db.prepare('SELECT data FROM sessions WHERE id = ? LIMIT 1').get(sid);
            if (row && row.data) {
                const parsed = JSON.parse(row.data);
                return { id: sid, ...parsed };
            }
        } catch {
            return null;
        }
        return null;
    }
    return memorySessions.get(sid) || null;
}

function writeStoredSession(db, sess) {
    if (!sess || !sess.id) return;
    const payload = {
        user: sess.user || null,
        csrfToken: sess.csrfToken,
        flash: sess.flash || null,
    };
    if (db) {
        db.prepare(
            `INSERT INTO sessions (id, data, updated_at)
             VALUES (?, ?, datetime('now', 'localtime'))
             ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
        ).run(sess.id, JSON.stringify(payload));
        return;
    }
    memorySessions.set(sess.id, sess);
}

function deleteStoredSession(db, sid) {
    if (!sid) return;
    if (db) {
        db.prepare('DELETE FROM sessions WHERE id = ?').run(sid);
        return;
    }
    memorySessions.delete(sid);
}

function persistSession(req) {
    if (req && req.session) {
        writeStoredSession(req._db || null, req.session);
    }
}

function getSession(req, res, db = null) {
    req._db = db;
    const cookies = parseCookies(req);
    const sid = cookies[SESSION_COOKIE];
    const existing = readStoredSession(db, sid);
    if (existing) {
        req.session = existing;
        return existing;
    }

    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: null,
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: null,
    };
    writeStoredSession(db, sess);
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
    const db = req._db || null;
    const oldFlash = req.session ? req.session.flash : null;
    if (req.session && req.session.id) {
        deleteStoredSession(db, req.session.id);
    }
    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: buildSessionUser(user),
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: oldFlash,
    };
    writeStoredSession(db, sess);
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
        persistSession(req);
    }
}

function logoutUser(req, res) {
    const db = req._db || null;
    if (req.session && req.session.id) {
        deleteStoredSession(db, req.session.id);
    }
    const newSid = crypto.randomBytes(24).toString('hex');
    const sess = {
        id: newSid,
        user: null,
        csrfToken: crypto.randomBytes(32).toString('hex'),
        flash: null,
    };
    writeStoredSession(db, sess);
    req.session = sess;
    res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=${newSid}; Path=/; HttpOnly; SameSite=Lax`
    );
}

function setFlash(req, type, message) {
    if (!req.session) return;
    req.session.flash = { type, message };
    persistSession(req);
}

function consumeFlash(req) {
    if (!req.session || !req.session.flash) return null;
    const flash = req.session.flash;
    req.session.flash = null;
    persistSession(req);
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
