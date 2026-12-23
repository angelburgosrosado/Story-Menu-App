/**
 * Classes: a teacher makes one, students join with its code, and the teacher sets story assignments.
 * Everyone here is signed in (see the mount in server.ts), and who they are comes from that sign-in,
 * never from the request.
 */

import { Router } from 'express';
import crypto from 'crypto';
import { getDbPool } from '../db';
import type { DbPool } from '../db';

const router = Router();

const handle = (work: (db: DbPool, req: any, res: any) => Promise<any>) => async (req: any, res: any) => {
    const db = getDbPool();
    if (!db) return res.status(503).json({ error: 'Classes are not set up on this server' });
    try { await work(db, req, res); } catch (err: any) {
        console.error('[classroom]', err.message);
        res.status(500).json({ error: 'The class could not be reached. Try again in a minute.' });
    }
};

const CLASSROOM = `c.id, c.teacher_id AS "teacherId", c.class_name AS "className", c.subject, c.grade_level AS "gradeLevel", c.max_students AS "maxStudents",
    c.status, c.created_at AS "createdAt", (SELECT COUNT(*)::int FROM classroom_members m WHERE m.classroom_id = c.id AND m.role = 'student') AS "studentCount"`;

/** Letters and numbers that cannot be mistaken for each other when a student copies them down */
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');

router.post('/create', handle(async (db, req, res) => {
    const { className, subject, gradeLevel } = req.body || {};
    if (!className) return res.status(400).json({ error: 'className required' });
    const maxStudents = Math.min(500, Math.max(1, parseInt(req.body.maxStudents) || 30));
    const { rows } = await db.query(
        `WITH made AS (
            INSERT INTO classrooms (teacher_id, class_name, subject, grade_level, class_code, max_students) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, class_code
         ), teacher AS (INSERT INTO classroom_members (classroom_id, user_id, role) SELECT id, $1, 'teacher' FROM made)
         SELECT id, class_code FROM made`,
        [req.user.id, String(className), subject || 'General', gradeLevel || 'K-12', newCode(), maxStudents]
    );
    res.json({ success: true, classId: rows[0].id, classCode: rows[0].class_code, message: `Class created. Students join with code: ${rows[0].class_code}` });
}));

router.post('/join', handle(async (db, req, res) => {
    const code = String(req.body?.classCode || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'classCode required' });
    const { rows } = await db.query(`SELECT ${CLASSROOM}, EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = $2) AS joined
        FROM classrooms c WHERE c.class_code = $1 AND c.status = 'active'`, [code, req.user.id]);
    const found = rows[0];
    if (!found) return res.status(404).json({ error: 'Class not found or inactive' });
    if (!found.joined) {
        const { rowCount } = await db.query(
            `INSERT INTO classroom_members (classroom_id, user_id, role) SELECT $1, $2, 'student'
             WHERE (SELECT COUNT(*) FROM classroom_members WHERE classroom_id = $1 AND role = 'student') < $3 ON CONFLICT DO NOTHING`,
            [found.id, req.user.id, found.maxStudents]
        );
        if (!rowCount) return res.status(400).json({ error: 'Class is full' });
    }
    res.json({ success: true, classId: found.id, className: found.className, teacher: found.teacherId });
}));

/** Members see the class. Only its teacher sees the join code and who else is in it. */
router.get('/:id', handle(async (db, req, res) => {
    const { rows } = await db.query(`SELECT ${CLASSROOM}, c.class_code AS "classCode" FROM classrooms c
        WHERE c.id::text = $1 AND EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = $2)`, [req.params.id, req.user.id]);
    if (!rows.length) return res.status(404).json({ error: 'Class not found' });
    const { classCode, ...details } = rows[0];
    const assignments = (await db.query('SELECT id, title, description, due_date AS "dueDate", format, genre, status, created_at AS "createdAt" FROM classroom_assignments WHERE classroom_id = $1 ORDER BY created_at DESC', [details.id])).rows;
    if (details.teacherId !== req.user.id) return res.json({ ...details, assignments });
    const members = (await db.query(`SELECT m.user_id AS id, u.display_name AS name, m.role, m.joined_at AS "joinedAt" FROM classroom_members m JOIN users u ON u.id = m.user_id WHERE m.classroom_id = $1 ORDER BY m.joined_at`, [details.id])).rows;
    res.json({ ...details, classCode, assignments, members });
}));

/** The class, when the caller teaches it. Otherwise answers for the route and gives nothing back. */
async function taughtClass(db: DbPool, req: any, res: any): Promise<string | null> {
    const { rows } = await db.query('SELECT id, teacher_id FROM classrooms WHERE id::text = $1', [req.params.id]);
    if (!rows.length) { res.status(404).json({ error: 'Class not found' }); return null; }
    if (rows[0].teacher_id !== req.user.id) { res.status(403).json({ error: 'Only the teacher of this class can do that' }); return null; }
    return rows[0].id;
}

router.get('/:id/students', handle(async (db, req, res) => {
    const classId = await taughtClass(db, req, res);
    if (!classId) return;
    const { rows } = await db.query(
        `SELECT m.user_id AS id, u.display_name AS name, m.role, m.joined_at AS "joinedAt",
            (SELECT COUNT(*)::int FROM projects p WHERE p.user_id = m.user_id) AS "storyCount",
            (SELECT COALESCE(jsonb_agg(recent), '[]') FROM (SELECT p.id, p.title, p.created_at AS "createdAt" FROM projects p WHERE p.user_id = m.user_id ORDER BY p.created_at DESC LIMIT 5) recent) AS "recentStories"
         FROM classroom_members m JOIN users u ON u.id = m.user_id WHERE m.classroom_id = $1 AND m.role = 'student' ORDER BY m.joined_at`,
        [classId]
    );
    res.json({ data: rows });
}));

router.post('/:id/assign', handle(async (db, req, res) => {
    const { title, description, dueDate, format, genre } = req.body || {};
    if (!title) return res.status(400).json({ error: 'title required' });
    if (dueDate && Number.isNaN(Date.parse(dueDate))) return res.status(400).json({ error: 'dueDate is not a date' });
    const classId = await taughtClass(db, req, res);
    if (!classId) return;
    const { rows } = await db.query(
        'INSERT INTO classroom_assignments (classroom_id, title, description, due_date, format, genre, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
        [classId, String(title), description || '', dueDate || null, format || 'comic', genre || '', req.user.id]
    );
    res.json({ success: true, assignmentId: rows[0].id, message: 'Assignment created for all students' });
}));

export default router;
