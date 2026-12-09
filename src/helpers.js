'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const querystring = require('node:querystring');

const APP_NAME = 'National Gram Panchayat Grievance Portal';
const PORTAL_SUBTITLE = 'Unified Digital Complaint & Citizen Redressal Portal';
const MAX_UPLOAD_SIZE = 3 * 1024 * 1024; // 3 MB
const UPLOADS_DIR = process.env.UPLOADS_DIR
    || (process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'uploads') : path.join(__dirname, '..', 'uploads'));

const CATEGORIES = [
    'Water Supply',
    'Road Damage',
    'Streetlight Problems',
    'Garbage Collection',
    'Drainage Problems',
    'Sanitation',
    'Other Issues',
];

const STATUSES = [
    'Submitted',
    'Under Review',
    'In Progress',
    'Resolved',
    'Rejected',
];

const PRIORITIES = ['Low', 'Medium', 'High'];

const OFFICIAL_DESIGNATIONS = [
    'Panchayat Development Officer (PDO)',
    'Gram Sevak',
    'Panchayat Secretary',
    'Sarpanch / Gram Pradhan',
    'Talati / Revenue Officer',
    'Junior Engineer (GP Works)',
];

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function nl2br(value) {
    return escapeHtml(value).replace(/\r?\n/g, '<br>');
}

function formatJurisdiction(obj) {
    if (!obj) return '';
    const parts = [obj.gram_panchayat, obj.taluka, obj.district, obj.state]
        .map((p) => String(p || '').trim())
        .filter(Boolean);
    return parts.join(', ');
}

function getKnownGramPanchayats(db) {
    const rows = db.prepare(
        `SELECT DISTINCT gram_panchayat, district, state
         FROM users
         WHERE gram_panchayat != ''
         UNION
         SELECT DISTINCT gram_panchayat, district, state
         FROM complaints
         WHERE gram_panchayat != ''
         ORDER BY gram_panchayat ASC`
    ).all();
    return rows;
}

function localTimestamp(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
        + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatDateTime(dt) {
    if (!dt) return 'Pending';
    const d = new Date(String(dt).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return escapeHtml(dt);
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

function formatDateOnly(dt) {
    if (!dt) return '-';
    const d = new Date(String(dt).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return escapeHtml(dt);
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function statusBadgeClass(status) {
    switch (status) {
        case 'Submitted':    return 'badge-submitted';
        case 'Under Review': return 'badge-review';
        case 'In Progress':  return 'badge-progress';
        case 'Resolved':     return 'badge-resolved';
        case 'Rejected':     return 'badge-rejected';
        default:             return 'badge-submitted';
    }
}

function priorityBadgeClass(priority) {
    switch (priority) {
        case 'High':   return 'priority-high';
        case 'Medium': return 'priority-medium';
        case 'Low':    return 'priority-low';
        default:       return 'priority-medium';
    }
}

function statusToStepKey(status) {
    switch (status) {
        case 'Submitted':    return 'submitted';
        case 'Under Review': return 'under_review';
        case 'In Progress':  return 'in_progress';
        case 'Resolved':     return 'resolved';
        case 'Rejected':     return 'rejected';
        default:             return 'submitted';
    }
}

function generateComplaintCode(db) {
    const year = new Date().getFullYear();
    const prefix = `GP-${year}-`;
    const row = db
        .prepare('SELECT complaint_code FROM complaints WHERE complaint_code LIKE ? ORDER BY id DESC LIMIT 1')
        .get(`${prefix}%`);

    let nextNum = 1;
    if (row && row.complaint_code) {
        const m = String(row.complaint_code).match(/^GP-\d{4}-(\d+)$/);
        if (m) nextNum = Number(m[1]) + 1;
    }

    for (let i = 0; i < 20; i++) {
        const candidate = `${prefix}${String(nextNum + i).padStart(4, '0')}`;
        const exists = db.prepare('SELECT COUNT(*) AS cnt FROM complaints WHERE complaint_code = ?').get(candidate);
        if (Number(exists.cnt) === 0) return candidate;
    }
    return `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function recordStatusHistory(db, complaintId, stepKey, statusLabel, remarks, changedBy) {
    db.prepare(
        `INSERT INTO complaint_status_history (complaint_id, step_key, status, remarks, changed_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
    ).run(complaintId, stepKey, statusLabel, remarks || null, changedBy || null, localTimestamp());
}

function detectImageExtension(buffer) {
    if (!buffer || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    if (
        buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
        && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
    ) return 'png';
    const gifSig = buffer.slice(0, 6).toString('ascii');
    if (gifSig === 'GIF87a' || gifSig === 'GIF89a') return 'gif';
    if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') {
        return 'webp';
    }
    return null;
}

function saveUploadedImage(fileObj, uploadsDir = UPLOADS_DIR) {
    if (!fileObj || !fileObj.data || fileObj.data.length === 0) {
        return { path: null, error: null };
    }
    if (fileObj.data.length > MAX_UPLOAD_SIZE) {
        return { path: null, error: 'Uploaded image exceeds the maximum allowed size of 3 MB.' };
    }
    const ext = detectImageExtension(fileObj.data);
    if (!ext) {
        return { path: null, error: 'Invalid file format. Only valid JPG, PNG, WEBP, or GIF images are allowed.' };
    }
    if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const filename = `cmp_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), fileObj.data);
    return { path: `/uploads/${filename}`, error: null };
}

function parseRequestBody(req, maxTotalBytes = 5 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;

        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxTotalBytes) {
                reject(new Error('Request payload too large.'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => {
            const raw = Buffer.concat(chunks);
            const contentType = String(req.headers['content-type'] || '');

            if (contentType.includes('multipart/form-data')) {
                const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
                if (!boundaryMatch) {
                    return resolve({ fields: {}, files: {} });
                }
                const boundary = boundaryMatch[1] || boundaryMatch[2];
                return resolve(parseMultipartBuffer(raw, boundary));
            }

            const fields = querystring.parse(raw.toString('utf8'));
            return resolve({ fields, files: {} });
        });

        req.on('error', reject);
    });
}

function parseMultipartBuffer(buffer, boundary) {
    const fields = {};
    const files = {};
    const sep = Buffer.from(`--${boundary}`);
    const headerEndMarker = Buffer.from('\r\n\r\n');

    let pos = buffer.indexOf(sep);
    while (pos !== -1) {
        const nextPos = buffer.indexOf(sep, pos + sep.length);
        if (nextPos === -1) break;

        let partStart = pos + sep.length;
        if (buffer[partStart] === 0x0d && buffer[partStart + 1] === 0x0a) {
            partStart += 2;
        }
        let partEnd = nextPos;
        if (buffer[partEnd - 2] === 0x0d && buffer[partEnd - 1] === 0x0a) {
            partEnd -= 2;
        }

        const part = buffer.slice(partStart, partEnd);
        const hdrEnd = part.indexOf(headerEndMarker);
        if (hdrEnd !== -1) {
            const headerStr = part.slice(0, hdrEnd).toString('utf8');
            const bodyBuf = part.slice(hdrEnd + 4);
            const nameMatch = headerStr.match(/name="([^"]+)"/i);
            const fileMatch = headerStr.match(/filename="([^"]*)"/i);

            if (nameMatch) {
                const fieldName = nameMatch[1];
                if (fileMatch) {
                    if (fileMatch[1] && bodyBuf.length > 0) {
                        files[fieldName] = {
                            filename: fileMatch[1],
                            data: bodyBuf,
                        };
                    }
                } else {
                    fields[fieldName] = bodyBuf.toString('utf8');
                }
            }
        }
        pos = nextPos;
    }

    return { fields, files };
}

function getComplaintTimelineData(db, complaint) {
    const historyRows = db
        .prepare(
            `SELECT h.*, u.full_name AS actor_name, u.role AS actor_role, u.designation AS actor_designation
             FROM complaint_status_history h
             LEFT JOIN users u ON h.changed_by = u.id
             WHERE h.complaint_id = ?
             ORDER BY h.created_at ASC, h.id ASC`
        )
        .all(Number(complaint.id));

    const byStep = {};
    for (const row of historyRows) {
        byStep[row.step_key] = row;
    }

    const status = complaint.status || 'Submitted';
    const hasAssigned = Boolean(complaint.department_id) || Boolean(byStep.assigned);

    let activeStep = 1;
    if (status === 'Resolved') activeStep = 5;
    else if (status === 'In Progress') activeStep = 4;
    else if (status === 'Under Review') activeStep = hasAssigned ? 3 : 2;
    else if (status === 'Submitted') activeStep = hasAssigned ? 3 : 1;
    else if (status === 'Rejected') {
        if (byStep.in_progress) activeStep = 4;
        else if (hasAssigned) activeStep = 3;
        else if (byStep.under_review) activeStep = 2;
        else activeStep = 1;
    }

    const deptText = complaint.department_name
        ? `Assigned to ${complaint.department_name}`
        : 'Department assignment pending';

    const stepDefs = [
        {
            number: 1,
            key: 'submitted',
            title: 'Complaint Submitted',
            desc: `Complaint registered with unique ID ${complaint.complaint_code || ''}`,
        },
        {
            number: 2,
            key: 'under_review',
            title: 'Under Review',
            desc: 'Gram Panchayat official reviews details and verifies location',
        },
        {
            number: 3,
            key: 'assigned',
            title: 'Assigned to Department',
            desc: deptText,
        },
        {
            number: 4,
            key: 'in_progress',
            title: 'Work In Progress',
            desc: 'Field team is actively resolving the issue',
        },
        {
            number: 5,
            key: status === 'Rejected' ? 'rejected' : 'resolved',
            title: status === 'Rejected' ? 'Complaint Rejected / Closed' : 'Resolved',
            desc: status === 'Rejected'
                ? 'Closed by Gram Panchayat administration with remarks'
                : 'Issue resolved and verified by Gram Panchayat',
        },
    ];

    const steps = stepDefs.map((def) => {
        const hist = byStep[def.key] || null;
        let state = 'pending';

        if (status === 'Rejected' && def.number === 5) state = 'rejected';
        else if (status === 'Rejected') state = (hist || def.number <= activeStep) ? 'completed' : 'skipped';
        else if (status === 'Resolved') state = 'completed';
        else if (def.number < activeStep) state = 'completed';
        else if (def.number === activeStep) state = 'current';

        let timestamp = hist ? hist.created_at : null;
        if (!timestamp && def.number === 1) timestamp = complaint.created_at || null;
        else if (!timestamp && def.number === 3 && complaint.assigned_at) timestamp = complaint.assigned_at;
        else if (!timestamp && def.number === 5 && complaint.resolved_at) timestamp = complaint.resolved_at;

        let remarks = hist ? hist.remarks : null;
        if (!remarks && def.number === 5 && status === 'Resolved' && complaint.resolution_details) {
            remarks = complaint.resolution_details;
        }

        const isCurrent =
            (status === 'Resolved' && def.number === 5)
            || (status === 'Rejected' && def.number === 5)
            || (status !== 'Resolved' && status !== 'Rejected' && def.number === activeStep);

        return {
            number: def.number,
            key: def.key,
            title: def.title,
            desc: def.desc,
            state,
            is_current: isCurrent,
            timestamp,
            remarks,
            actor_name: hist ? hist.actor_name : null,
        };
    });

    return { steps, history: historyRows };
}

function sendHtml(res, html, statusCode = 200) {
    res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
}

module.exports = {
    APP_NAME,
    PORTAL_SUBTITLE,
    MAX_UPLOAD_SIZE,
    UPLOADS_DIR,
    CATEGORIES,
    STATUSES,
    PRIORITIES,
    OFFICIAL_DESIGNATIONS,
    escapeHtml,
    nl2br,
    formatJurisdiction,
    getKnownGramPanchayats,
    localTimestamp,
    formatDateTime,
    formatDateOnly,
    statusBadgeClass,
    priorityBadgeClass,
    statusToStepKey,
    generateComplaintCode,
    recordStatusHistory,
    saveUploadedImage,
    parseRequestBody,
    getComplaintTimelineData,
    sendHtml,
};
