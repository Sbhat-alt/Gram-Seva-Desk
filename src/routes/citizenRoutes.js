'use strict';

const {
    hashPassword,
    verifyPassword,
    refreshSessionUser,
    logoutUser,
    setFlash,
    verifyCsrfToken,
    requireCitizen,
    redirect,
} = require('../auth');
const {
    CATEGORIES,
    STATUSES,
    PRIORITIES,
    getKnownGramPanchayats,
    localTimestamp,
    generateComplaintCode,
    recordStatusHistory,
    saveUploadedImage,
    parseRequestBody,
    getComplaintTimelineData,
    sendHtml,
} = require('../helpers');
const {
    renderCitizenDashboard,
    renderSubmitComplaintPage,
    renderMyComplaintsPage,
    renderCitizenComplaintDetailsPage,
    renderCitizenProfilePage,
} = require('../views/citizenPages');

async function handleCitizenRoutes(req, res, urlObj, db, uploadsDir) {
    const pathname = urlObj.pathname;
    if (!pathname.startsWith('/citizen/')) return false;

    const user = requireCitizen(req, res);
    if (!user) return true;
    const userId = Number(user.id);

    if (pathname === '/citizen/dashboard' && req.method === 'GET') {
        const stats = db.prepare(
            `SELECT
                COUNT(*) AS total_count,
                SUM(CASE WHEN status IN ('Submitted', 'Under Review', 'In Progress') THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved_count,
                SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_count
             FROM complaints
             WHERE user_id = ?`
        ).get(userId);

        const recentComplaints = db.prepare(
            `SELECT c.*, d.name AS department_name
             FROM complaints c
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE c.user_id = ?
             ORDER BY c.created_at DESC, c.id DESC
             LIMIT 6`
        ).all(userId);

        const trackCode = String(urlObj.searchParams.get('track_code') || '').trim().toUpperCase();
        let trackedComplaint = null;
        let trackedTimeline = null;

        if (trackCode) {
            trackedComplaint = db.prepare(
                `SELECT c.*, d.name AS department_name
                 FROM complaints c
                 LEFT JOIN departments d ON c.department_id = d.id
                 WHERE c.complaint_code = ? AND c.user_id = ?
                 LIMIT 1`
            ).get(trackCode, userId) || null;
            if (trackedComplaint) {
                trackedTimeline = getComplaintTimelineData(db, trackedComplaint);
            }
        } else if (recentComplaints.length > 0) {
            trackedComplaint = recentComplaints[0];
            trackedTimeline = getComplaintTimelineData(db, trackedComplaint);
        }

        sendHtml(
            res,
            renderCitizenDashboard(req, {
                user,
                stats,
                recentComplaints,
                trackCode,
                trackedComplaint,
                trackedTimeline,
            })
        );
        return true;
    }

    if (pathname === '/citizen/submit-complaint') {
        const knownGPs = getKnownGramPanchayats(db);
        const form = {
            title: '',
            category: '',
            priority: 'Medium',
            state: user.state || '',
            district: user.district || '',
            taluka: user.taluka || '',
            gram_panchayat: user.gram_panchayat || '',
            village: user.village || '',
            location: '',
            description: '',
        };
        const errors = [];

        if (req.method === 'POST') {
            const { fields, files } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                errors.push('Invalid security token. Please reload the page and try again.');
            } else {
                form.title = String(fields.title || '').trim();
                form.category = String(fields.category || '').trim();
                form.priority = PRIORITIES.includes(String(fields.priority || '')) ? String(fields.priority) : 'Medium';
                form.state = String(fields.state || '').trim();
                form.district = String(fields.district || '').trim();
                form.taluka = String(fields.taluka || '').trim();
                form.gram_panchayat = String(fields.gram_panchayat || '').trim();
                form.village = String(fields.village || '').trim();
                form.location = String(fields.location || '').trim();
                form.description = String(fields.description || '').trim();

                if (form.title.length < 5) errors.push('Please enter a clear complaint title (at least 5 characters).');
                if (!CATEGORIES.includes(form.category)) errors.push('Please select a valid complaint category.');
                if (!form.state) errors.push('Please enter the State.');
                if (!form.district) errors.push('Please enter the District.');
                if (!form.taluka) errors.push('Please enter the Taluka / Block.');
                if (!form.gram_panchayat) errors.push('Please enter the Gram Panchayat name.');
                if (!form.village) errors.push('Please enter the village name.');
                if (!form.location) errors.push('Please enter the specific location, ward, or nearby landmark.');
                if (form.description.length < 15) errors.push('Please provide a detailed description (at least 15 characters).');

                let imagePath = null;
                if (errors.length === 0 && files.image) {
                    const uploadRes = saveUploadedImage(files.image, uploadsDir);
                    if (uploadRes.error) {
                        errors.push(uploadRes.error);
                    } else {
                        imagePath = uploadRes.path;
                    }
                }

                if (errors.length === 0) {
                    db.exec('BEGIN');
                    try {
                        const complaintCode = generateComplaintCode(db);
                        const now = localTimestamp();
                        const resInsert = db.prepare(
                            `INSERT INTO complaints (
                                complaint_code, user_id, title, description, category,
                                state, district, taluka, gram_panchayat, village, location,
                                image_path, status, priority, created_at, updated_at
                             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?, ?)`
                        ).run(
                            complaintCode,
                            userId,
                            form.title,
                            form.description,
                            form.category,
                            form.state,
                            form.district,
                            form.taluka,
                            form.gram_panchayat,
                            form.village,
                            form.location,
                            imagePath,
                            form.priority,
                            now,
                            now
                        );
                        const complaintId = Number(resInsert.lastInsertRowid);
                        recordStatusHistory(
                            db,
                            complaintId,
                            'submitted',
                            'Submitted',
                            `Complaint registered by citizen ${user.full_name} (${form.gram_panchayat}).`,
                            userId
                        );
                        db.exec('COMMIT');

                        setFlash(req, 'success', `Complaint submitted successfully! Your unique Complaint ID is ${complaintCode}.`);
                        redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                        return true;
                    } catch (err) {
                        db.exec('ROLLBACK');
                        errors.push('Unable to save your complaint right now. Please try again.');
                    }
                }
            }
        }

        sendHtml(res, renderSubmitComplaintPage(req, { errors, form, knownGPs }));
        return true;
    }

    if (pathname === '/citizen/my-complaints' && req.method === 'GET') {
        const search = String(urlObj.searchParams.get('q') || '').trim();
        const statusFilter = String(urlObj.searchParams.get('status') || '').trim();
        const categoryFilter = String(urlObj.searchParams.get('category') || '').trim();

        const where = ['c.user_id = ?'];
        const params = [userId];

        if (search) {
            where.push('(c.complaint_code LIKE ? OR c.title LIKE ? OR c.location LIKE ?)');
            const like = `%${search}%`;
            params.push(like, like, like);
        }
        if (STATUSES.includes(statusFilter)) {
            where.push('c.status = ?');
            params.push(statusFilter);
        }
        if (CATEGORIES.includes(categoryFilter)) {
            where.push('c.category = ?');
            params.push(categoryFilter);
        }

        const complaints = db.prepare(
            `SELECT c.*, d.name AS department_name, f.rating AS feedback_rating
             FROM complaints c
             LEFT JOIN departments d ON c.department_id = d.id
             LEFT JOIN feedback f ON c.id = f.complaint_id
             WHERE ${where.join(' AND ')}
             ORDER BY c.created_at DESC, c.id DESC`
        ).all(...params);

        sendHtml(res, renderMyComplaintsPage(req, { complaints, search, statusFilter, categoryFilter }));
        return true;
    }

    if (pathname === '/citizen/complaint-details') {
        const complaintId = Number(urlObj.searchParams.get('id') || 0);
        if (!Number.isInteger(complaintId) || complaintId <= 0) {
            setFlash(req, 'error', 'Invalid complaint ID.');
            redirect(res, '/citizen/my-complaints');
            return true;
        }

        const complaint = db.prepare(
            `SELECT c.*, d.name AS department_name, d.head_name AS department_head, d.contact_phone AS department_phone
             FROM complaints c
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE c.id = ? AND c.user_id = ?
             LIMIT 1`
        ).get(complaintId, userId);

        if (!complaint) {
            setFlash(req, 'error', 'Complaint not found or you do not have permission to view it.');
            redirect(res, '/citizen/my-complaints');
            return true;
        }

        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                setFlash(req, 'error', 'Invalid security token. Please try again.');
                redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                return true;
            }

            if (fields.action === 'submit_feedback') {
                if (complaint.status !== 'Resolved') {
                    setFlash(req, 'warning', 'Feedback can only be submitted after the complaint is resolved.');
                    redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                    return true;
                }

                const rating = Number(fields.rating || 0);
                const comments = String(fields.comments || '').trim();

                if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
                    setFlash(req, 'error', 'Please select a valid star rating between 1 and 5.');
                    redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                    return true;
                }
                if (comments.length < 5) {
                    setFlash(req, 'error', 'Please write a short feedback comment (at least 5 characters).');
                    redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                    return true;
                }

                const existing = db.prepare('SELECT id FROM feedback WHERE complaint_id = ? LIMIT 1').get(complaintId);
                if (existing) {
                    setFlash(req, 'info', 'You have already submitted feedback for this complaint.');
                    redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                    return true;
                }

                db.prepare(
                    'INSERT INTO feedback (complaint_id, user_id, rating, comments, created_at) VALUES (?, ?, ?, ?, ?)'
                ).run(complaintId, userId, rating, comments, localTimestamp());

                setFlash(req, 'success', 'Thank you! Your feedback and rating have been recorded.');
                redirect(res, `/citizen/complaint-details?id=${complaintId}`);
                return true;
            }
        }

        const existingFeedback = db.prepare('SELECT * FROM feedback WHERE complaint_id = ? LIMIT 1').get(complaintId) || null;
        const timelineData = getComplaintTimelineData(db, complaint);

        sendHtml(res, renderCitizenComplaintDetailsPage(req, { complaint, existingFeedback, timelineData }));
        return true;
    }

    if (pathname === '/citizen/profile') {
        const userRow = db.prepare(
            `SELECT id, full_name, email, phone, state, district, taluka, gram_panchayat,
                    village, ward_no, address, password_hash, created_at
             FROM users WHERE id = ? LIMIT 1`
        ).get(userId);
        if (!userRow) {
            logoutUser(req, res);
            redirect(res, '/login');
            return true;
        }

        const errors = [];
        if (req.method === 'POST') {
            const { fields } = await parseRequestBody(req);
            if (!verifyCsrfToken(req, fields.csrf_token)) {
                errors.push('Invalid security token. Please refresh and try again.');
            } else if (fields.action === 'update_profile') {
                const fullName = String(fields.full_name || '').trim();
                const phone = String(fields.phone || '').trim();
                const state = String(fields.state || '').trim();
                const district = String(fields.district || '').trim();
                const taluka = String(fields.taluka || '').trim();
                const gramPanchayat = String(fields.gram_panchayat || '').trim();
                const village = String(fields.village || '').trim();
                const wardNo = String(fields.ward_no || '').trim();
                const address = String(fields.address || '').trim();

                if (fullName.length < 3) errors.push('Full name must be at least 3 characters.');
                if (!/^[0-9]{10,15}$/.test(phone.replace(/[\s\-+]/g, ''))) errors.push('Please enter a valid 10-digit mobile number.');
                if (!state || !district || !taluka || !gramPanchayat) errors.push('State, District, Taluka, and Gram Panchayat are required.');
                if (!village) errors.push('Village name cannot be empty.');

                if (errors.length === 0) {
                    db.prepare(
                        `UPDATE users
                         SET full_name = ?, phone = ?, state = ?, district = ?, taluka = ?,
                             gram_panchayat = ?, village = ?, ward_no = ?, address = ?, updated_at = ?
                         WHERE id = ?`
                    ).run(fullName, phone, state, district, taluka, gramPanchayat, village, wardNo, address, localTimestamp(), userId);
                    refreshSessionUser(db, req);
                    setFlash(req, 'success', 'Your profile and Gram Panchayat location have been updated.');
                    redirect(res, '/citizen/profile');
                    return true;
                }
            } else if (fields.action === 'change_password') {
                const currentPwd = String(fields.current_password || '');
                const newPwd = String(fields.new_password || '');
                const confirmPwd = String(fields.confirm_password || '');

                if (!verifyPassword(currentPwd, userRow.password_hash)) errors.push('Your current password is incorrect.');
                if (newPwd.length < 6) errors.push('New password must be at least 6 characters long.');
                if (newPwd !== confirmPwd) errors.push('New password and confirmation do not match.');

                if (errors.length === 0) {
                    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
                        hashPassword(newPwd),
                        localTimestamp(),
                        userId
                    );
                    setFlash(req, 'success', 'Password changed successfully.');
                    redirect(res, '/citizen/profile');
                    return true;
                }
            }
        }

        sendHtml(res, renderCitizenProfilePage(req, { userRow, errors }));
        return true;
    }

    return false;
}

module.exports = { handleCitizenRoutes };
