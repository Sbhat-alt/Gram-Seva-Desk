'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { URL } = require('node:url');

const { initDatabase } = require('./database/db');
const { getSession } = require('./src/auth');
const { UPLOADS_DIR, sendHtml, escapeHtml } = require('./src/helpers');
const { renderLayout } = require('./src/views/layout');
const { handlePublicRoutes } = require('./src/routes/publicRoutes');
const { handleCitizenRoutes } = require('./src/routes/citizenRoutes');
const { handleAdminRoutes } = require('./src/routes/adminRoutes');

const ASSETS_DIR = path.join(__dirname, 'assets');

const MIME_TYPES = {
    '.css':  'text/css; charset=utf-8',
    '.js':   'application/javascript; charset=utf-8',
    '.svg':  'image/svg+xml',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif':  'image/gif',
    '.webp': 'image/webp',
    '.ico':  'image/x-icon',
};

function serveStaticFile(res, baseDir, relPath) {
    const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.join(baseDir, safeRel);
    if (!fullPath.startsWith(baseDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return true;
    }
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        return false;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
    return true;
}

function createPortalServer({ dbPath, uploadsDir = UPLOADS_DIR } = {}) {
    const db = initDatabase(dbPath);
    if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const server = http.createServer(async (req, res) => {
        try {
            const host = req.headers.host || 'localhost:3000';
            const urlObj = new URL(req.url || '/', `http://${host}`);
            const pathname = urlObj.pathname;

            // Health check endpoint for cloud platforms (Render, Railway, Fly, Docker)
            if (pathname === '/healthz' || pathname === '/health') {
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'ok' }));
                return;
            }

            // Static assets and uploaded images
            if (pathname.startsWith('/assets/')) {
                const ok = serveStaticFile(res, ASSETS_DIR, pathname.slice('/assets/'.length));
                if (ok) return;
            }
            if (pathname.startsWith('/uploads/')) {
                const ok = serveStaticFile(res, uploadsDir, pathname.slice('/uploads/'.length));
                if (ok) return;
            }

            getSession(req, res, db);

            if (await handlePublicRoutes(req, res, urlObj, db)) return;
            if (await handleCitizenRoutes(req, res, urlObj, db, uploadsDir)) return;
            if (await handleAdminRoutes(req, res, urlObj, db)) return;

            const notFoundHtml = renderLayout(req, {
                title: 'Page Not Found',
                content: `
                    <section class="page-section">
                        <div class="container">
                            <div class="card empty-state">
                                <h1>404 &mdash; Page Not Found</h1>
                                <p>The requested page <code>${escapeHtml(pathname)}</code> does not exist.</p>
                                <a href="/" class="btn btn-primary mt-16">Return to Home</a>
                            </div>
                        </div>
                    </section>`,
            });
            sendHtml(res, notFoundHtml, 404);
        } catch (err) {
            console.error('Server error:', err);
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Internal Server Error');
        }
    });

    server.on('close', () => {
        try {
            db.close();
        } catch {
            // ignore
        }
    });

    return { server, db };
}

if (require.main === module) {
    const PORT = Number(process.env.PORT || 3000);
    const HOST = process.env.HOST || '0.0.0.0';
    const { server } = createPortalServer();

    server.listen(PORT, HOST, () => {
        console.log(`Gram Panchayat Digital Complaint Portal listening on http://${HOST}:${PORT}/`);
    });

    const shutdown = () => {
        server.close(() => process.exit(0));
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
}

module.exports = { createPortalServer };
