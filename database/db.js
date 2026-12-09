'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

function resolveDbPath(customPath) {
    if (customPath) return customPath;
    if (process.env.DB_PATH) return process.env.DB_PATH;
    if (process.env.DATA_DIR) return path.join(process.env.DATA_DIR, 'gram_panchayat.db');
    return path.join(__dirname, 'gram_panchayat.db');
}

function ensureColumns(db, tableName, columnDefs) {
    const existing = new Set(
        db.prepare(`PRAGMA table_info(${tableName})`).all().map((r) => r.name)
    );
    for (const [col, def] of columnDefs) {
        if (!existing.has(col)) {
            db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${def}`);
        }
    }
}

function initDatabase(customPath) {
    const dbPath = resolveDbPath(customPath);
    if (dbPath !== ':memory:') {
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);

    ensureColumns(db, 'users', [
        ['state', "TEXT NOT NULL DEFAULT ''"],
        ['district', "TEXT NOT NULL DEFAULT ''"],
        ['taluka', "TEXT NOT NULL DEFAULT ''"],
        ['gram_panchayat', "TEXT NOT NULL DEFAULT ''"],
        ['designation', "TEXT DEFAULT ''"],
        ['employee_id', "TEXT DEFAULT ''"],
    ]);
    ensureColumns(db, 'complaints', [
        ['state', "TEXT NOT NULL DEFAULT ''"],
        ['district', "TEXT NOT NULL DEFAULT ''"],
        ['taluka', "TEXT NOT NULL DEFAULT ''"],
        ['gram_panchayat', "TEXT NOT NULL DEFAULT ''"],
    ]);
    ensureColumns(db, 'departments', [
        ['gram_panchayat', 'TEXT DEFAULT NULL'],
    ]);

    db.exec('CREATE INDEX IF NOT EXISTS idx_users_gp ON users(gram_panchayat, district);');
    db.exec('CREATE INDEX IF NOT EXISTS idx_complaints_gp ON complaints(gram_panchayat, district);');

    const deptCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get();
    if (Number(deptCountRow.cnt) === 0) {
        seedDefaultDepartments(db);
    }
    return db;
}

/**
 * Seed only the 6 standard Gram Panchayat civic departments.
 * Users, complaints, status history, and feedback start completely empty.
 */
function seedDefaultDepartments(db) {
    db.exec('BEGIN');
    try {
        const insertDept = db.prepare(
            `INSERT INTO departments (id, gram_panchayat, name, head_name, contact_phone, contact_email, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        insertDept.run(1, null, 'Water Supply Department', 'Water Works Engineer', '1800-120-4501', 'water@panchayat.gov.in', 'Handles drinking water pipelines, handpumps, overhead tanks, and valve repairs.');
        insertDept.run(2, null, 'Public Works & Roads Department', 'Junior Civil Engineer', '1800-120-4502', 'roads@panchayat.gov.in', 'Responsible for village road repairs, potholes, culverts, and speed breakers.');
        insertDept.run(3, null, 'Streetlight & Electrical Department', 'Electrical Technician Lead', '1800-120-4503', 'electrical@panchayat.gov.in', 'Maintains LED streetlights, electric poles, and solar lamps in all wards.');
        insertDept.run(4, null, 'Solid Waste & Sanitation Department', 'Sanitation Supervisor', '1800-120-4504', 'sanitation@panchayat.gov.in', 'Manages daily garbage collection, public toilets, and village cleanliness drives.');
        insertDept.run(5, null, 'Drainage & Irrigation Department', 'Drainage Inspector', '1800-120-4505', 'drainage@panchayat.gov.in', 'Handles stormwater drains, blocked gutters, and wastewater channel cleaning.');
        insertDept.run(6, null, 'General Administration', 'Panchayat Secretary', '1800-120-4500', 'support@panchayat.gov.in', 'Handles miscellaneous civic complaints, public buildings, and community facilities.');
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }
}

module.exports = {
    initDatabase,
};
