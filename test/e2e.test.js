'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPortalServer } = require('../server');

class CookieJar {
    constructor() {
        this.cookies = new Map();
    }
    capture(res) {
        const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        for (const raw of setCookie) {
            const first = raw.split(';')[0];
            const idx = first.indexOf('=');
            if (idx !== -1) {
                this.cookies.set(first.slice(0, idx).trim(), first.slice(idx + 1).trim());
            }
        }
    }
    header() {
        return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
    }
}

async function request(baseUrl, jar, reqPath, options = {}) {
    const headers = new Headers(options.headers || {});
    const cookieStr = jar.header();
    if (cookieStr) headers.set('Cookie', cookieStr);

    const res = await fetch(`${baseUrl}${reqPath}`, {
        method: options.method || 'GET',
        headers,
        body: options.body,
        redirect: 'manual',
    });
    jar.capture(res);
    const text = await res.text();
    return { status: res.status, headers: res.headers, text };
}

function extractCsrf(html) {
    const m = html.match(/name="csrf_token"\s+value="([^"]+)"/);
    assert.ok(m, 'Expected CSRF token in HTML form');
    return m[1];
}

const TINY_PNG = Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea7d6522e0000000049454e44ae426082',
    'hex'
);

async function runTests() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-portal-test-'));
    const dbPath = path.join(tmpDir, 'test.db');
    const uploadsDir = path.join(tmpDir, 'uploads');

    const { server, db } = createPortalServer({ dbPath, uploadsDir });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        const guestJar = new CookieJar();
        const citizenJar = new CookieJar();
        const otherCitizenJar = new CookieJar();
        const adminJar = new CookieJar();

        // 0. Health check endpoint returns 200 OK JSON
        const healthRes = await request(baseUrl, guestJar, '/healthz');
        assert.equal(healthRes.status, 200);
        assert.match(healthRes.text, /"status":"ok"/);

        // 1. Landing page starts at 0 users/complaints, dark mode toggle & real Gram Panchayat photos
        const homeRes = await request(baseUrl, guestJar, '/');
        assert.equal(homeRes.status, 200);
        assert.match(homeRes.text, /gram-panchayat-hero\.jpg/);
        assert.match(homeRes.text, /panchayat-seva-real\.jpg/);
        assert.match(homeRes.text, /id="themeToggle"/);
        assert.match(homeRes.text, /<span class="mini-stat-num">0<\/span>\s*<span class="mini-stat-label">Total Complaints<\/span>/);

        const heroImg = await request(baseUrl, guestJar, '/assets/images/gram-panchayat-hero.jpg');
        assert.equal(heroImg.status, 200);
        const sevaImg = await request(baseUrl, guestJar, '/assets/images/panchayat-seva-real.jpg');
        assert.equal(sevaImg.status, 200);

        // 2. Login pages have password toggle, role-isolated inputs & email suggestions (no demo creds box)
        const citLoginPage = await request(baseUrl, guestJar, '/login');
        assert.equal(citLoginPage.status, 200);
        assert.doesNotMatch(citLoginPage.text, /Sample Citizen Account/);
        assert.match(citLoginPage.text, /name="citizen_email"/);
        assert.match(citLoginPage.text, /id="citizenEmailSuggestions"/);
        assert.match(citLoginPage.text, /class="password-toggle-btn"/);
        assert.doesNotMatch(citLoginPage.text, /pdo\.chamundeshwari@panchayat\.gov\.in/);

        const admLoginPage = await request(baseUrl, guestJar, '/admin/login');
        assert.equal(admLoginPage.status, 200);
        assert.doesNotMatch(admLoginPage.text, /Sample Admin Credentials/);
        assert.match(admLoginPage.text, /name="admin_email"/);
        assert.match(admLoginPage.text, /id="adminEmailSuggestions"/);
        assert.match(admLoginPage.text, /class="password-toggle-btn"/);
        assert.doesNotMatch(admLoginPage.text, /kavitha\.urs@example\.com/);

        // 3. Official / Admin Registration for a custom Gram Panchayat in Mysore
        const adminRegGet = await request(baseUrl, adminJar, '/admin/register');
        assert.equal(adminRegGet.status, 200);
        const adminRegPost = await request(baseUrl, adminJar, '/admin/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(adminRegGet.text),
                full_name: 'Smt. Deepika Rao',
                designation: 'Panchayat Development Officer (PDO)',
                employee_id: 'KA-MYS-778',
                phone: '9845077889',
                email: 'pdo.hunsur@panchayat.gov.in',
                address: 'Hunsur Panchayat Bhavan',
                state: 'Karnataka',
                district: 'Mysore',
                taluka: 'Hunsur Taluk',
                gram_panchayat: 'Bilikere Gram Panchayat',
                password: 'Official@123',
                confirm_password: 'Official@123',
            }),
        });
        assert.equal(adminRegPost.status, 302);
        assert.equal(adminRegPost.headers.get('location'), '/admin/dashboard');

        // Verify Mysore admin dashboard shows their custom GP & zero unrelated Pune complaints
        const adminDashInit = await request(baseUrl, adminJar, '/admin/dashboard');
        assert.equal(adminDashInit.status, 200);
        assert.match(adminDashInit.text, /Bilikere Gram Panchayat Dashboard/);
        assert.match(adminDashInit.text, /Smt\. Deepika Rao/);
        assert.doesNotMatch(adminDashInit.text, /Pirangut/);

        // 4. Citizen registration in the SAME custom Mysore Gram Panchayat
        const regPage = await request(baseUrl, citizenJar, '/register');
        assert.equal(regPage.status, 200);
        const regPost = await request(baseUrl, citizenJar, '/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(regPage.text),
                full_name: 'Darshan Kumar',
                email: 'darshan.mysore@example.com',
                phone: '9811223344',
                state: 'Karnataka',
                district: 'Mysore',
                taluka: 'Hunsur Taluk',
                gram_panchayat: 'Bilikere Gram Panchayat',
                village: 'Bilikere',
                ward_no: 'Ward 5',
                address: 'Near Bus Stand',
                password: 'Password@123',
                confirm_password: 'Password@123',
            }),
        });
        assert.equal(regPost.status, 302);
        assert.equal(regPost.headers.get('location'), '/citizen/dashboard');

        // Role isolation: citizen cannot access Admin dashboard
        const blockedAdmin = await request(baseUrl, citizenJar, '/admin/dashboard');
        assert.equal(blockedAdmin.status, 302);
        assert.equal(blockedAdmin.headers.get('location'), '/citizen/dashboard');

        // 5. Citizen submits complaint with PNG image upload under Bilikere GP
        const submitPage = await request(baseUrl, citizenJar, '/citizen/submit-complaint');
        assert.equal(submitPage.status, 200);

        const formData = new FormData();
        formData.append('csrf_token', extractCsrf(submitPage.text));
        formData.append('title', 'Broken Water Valve in Bilikere Ward 5');
        formData.append('category', 'Water Supply');
        formData.append('priority', 'High');
        formData.append('state', 'Karnataka');
        formData.append('district', 'Mysore');
        formData.append('taluka', 'Hunsur Taluk');
        formData.append('gram_panchayat', 'Bilikere Gram Panchayat');
        formData.append('village', 'Bilikere');
        formData.append('location', 'Ward 5, Near Temple');
        formData.append('description', 'Water is leaking continuously from the main valve since yesterday morning.');
        formData.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'leak.png');

        const submitPost = await request(baseUrl, citizenJar, '/citizen/submit-complaint', {
            method: 'POST',
            body: formData,
        });
        assert.equal(submitPost.status, 302);
        const detailLocation = submitPost.headers.get('location');
        assert.match(detailLocation, /^\/citizen\/complaint-details\?id=\d+$/);
        const complaintId = Number(detailLocation.split('id=')[1]);

        const citizenDetail = await request(baseUrl, citizenJar, detailLocation);
        assert.equal(citizenDetail.status, 200);
        assert.match(citizenDetail.text, /Bilikere Gram Panchayat/);
        assert.match(citizenDetail.text, /\/uploads\/cmp_.*\.png/);
        const codeMatch = citizenDetail.text.match(/GP-\d{4}-\d{4}/);
        const complaintCode = codeMatch[0];

        // 6. Ownership isolation: another citizen cannot view Darshan's complaint
        const otherReg = await request(baseUrl, otherCitizenJar, '/register');
        await request(baseUrl, otherCitizenJar, '/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(otherReg.text),
                full_name: 'Second Villager',
                email: 'second.villager@example.com',
                phone: '9899887766',
                state: 'Karnataka',
                district: 'Mysore',
                taluka: 'Hunsur Taluk',
                gram_panchayat: 'Bilikere Gram Panchayat',
                village: 'Bilikere',
                password: 'Password@123',
                confirm_password: 'Password@123',
            }),
        });
        const forbiddenDetail = await request(baseUrl, otherCitizenJar, `/citizen/complaint-details?id=${complaintId}`);
        assert.equal(forbiddenDetail.status, 302);
        assert.equal(forbiddenDetail.headers.get('location'), '/citizen/my-complaints');

        // 7. Public tracking works
        const trackRes = await request(baseUrl, guestJar, `/track?code=${complaintCode}`);
        assert.equal(trackRes.status, 200);
        assert.match(trackRes.text, /Broken Water Valve in Bilikere Ward 5/);
        assert.match(trackRes.text, /Bilikere Gram Panchayat/);

        // 8. Bilikere Admin sees Darshan's complaint automatically & updates timeline
        const adminSearch = await request(baseUrl, adminJar, `/admin/complaints?q=${complaintCode}`);
        assert.equal(adminSearch.status, 200);
        assert.match(adminSearch.text, /Broken Water Valve in Bilikere Ward 5/);

        const adminDetail1 = await request(baseUrl, adminJar, `/admin/complaint-details?id=${complaintId}`);
        await request(baseUrl, adminJar, `/admin/complaint-details?id=${complaintId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(adminDetail1.text),
                department_id: '1',
                status: 'In Progress',
                priority: 'High',
                official_remarks: 'Bilikere water technician dispatched.',
                resolution_details: '',
            }),
        });

        const adminDetail2 = await request(baseUrl, adminJar, `/admin/complaint-details?id=${complaintId}`);
        await request(baseUrl, adminJar, `/admin/complaint-details?id=${complaintId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(adminDetail2.text),
                department_id: '1',
                status: 'Resolved',
                priority: 'High',
                official_remarks: 'Leakage resolved.',
                resolution_details: 'Installed new brass gate valve in Bilikere Ward 5.',
            }),
        });

        // 9. Citizen timeline reflects automatic updates & allows feedback
        const updatedCitizenDetail = await request(baseUrl, citizenJar, detailLocation);
        assert.equal(updatedCitizenDetail.status, 200);
        assert.match(updatedCitizenDetail.text, /Bilikere water technician dispatched\./);
        assert.match(updatedCitizenDetail.text, /Installed new brass gate valve in Bilikere Ward 5\./);
        assert.match(updatedCitizenDetail.text, /5\. Resolved/);

        const fbPost = await request(baseUrl, citizenJar, detailLocation, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                csrf_token: extractCsrf(updatedCitizenDetail.text),
                action: 'submit_feedback',
                rating: '5',
                comments: 'Quick action by Bilikere Gram Panchayat team!',
            }),
        });
        assert.equal(fbPost.status, 302);

        const adminFeedback = await request(baseUrl, adminJar, '/admin/feedback');
        assert.equal(adminFeedback.status, 200);
        assert.match(adminFeedback.text, /Quick action by Bilikere Gram Panchayat team!/);

        // 10. CSV report includes jurisdiction columns
        const csvRes = await request(baseUrl, adminJar, '/admin/reports?export=csv');
        assert.equal(csvRes.status, 200);
        assert.match(csvRes.text, /Bilikere Gram Panchayat/);
        assert.match(csvRes.text, new RegExp(complaintCode));

        console.log('ALL E2E WORKFLOW TESTS PASSED!');
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        try { db.close(); } catch { /* already closed */ }
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
}

runTests().catch((err) => {
    console.error('E2E TEST FAILED:', err);
    process.exit(1);
});
