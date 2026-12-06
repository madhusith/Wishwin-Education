const { pool } = require('../config/database');

function formatStudentCode(num) {
  return `W${String(num).padStart(5, '0')}`;
}

/**
 * Non-locking preview of the next sequential student code for display in registration modals.
 * The actual code is still generated authoritatively inside a transaction on submit.
 */
async function peekNextStudentCode() {
  const [rows] = await pool.query(
    `SELECT student_code
     FROM users
     WHERE student_code REGEXP '^W[0-9]+$'
     ORDER BY CAST(SUBSTRING(student_code, 2) AS UNSIGNED) DESC
     LIMIT 1`
  );

  let nextNumber = 1;
  if (rows.length > 0 && rows[0].student_code) {
    const currentNum = parseInt(rows[0].student_code.slice(1), 10);
    if (!Number.isNaN(currentNum) && currentNum >= 1) {
      nextNumber = currentNum + 1;
    }
  }

  return formatStudentCode(nextNumber);
}

/**
 * Generates the next sequential student code (W00001, W00002, ...)
 * Pass an active transaction connection when inside a transaction so FOR UPDATE prevents collisions.
 */
async function generateNextStudentCode(conn = pool) {
  const [rows] = await conn.query(
    `SELECT student_code
     FROM users
     WHERE student_code REGEXP '^W[0-9]+$'
     ORDER BY CAST(SUBSTRING(student_code, 2) AS UNSIGNED) DESC
     LIMIT 1
     FOR UPDATE`
  );

  let nextNumber = 1;
  if (rows.length > 0 && rows[0].student_code) {
    const currentNum = parseInt(rows[0].student_code.slice(1), 10);
    if (!Number.isNaN(currentNum) && currentNum >= 1) {
      nextNumber = currentNum + 1;
    }
  }

  return formatStudentCode(nextNumber);
}

/**
 * Ensures users.student_code exists and assigns sequential codes starting from W00001
 * to any existing STUDENT accounts that do not yet have one.
 */
async function ensureStudentCodeColumnAndBackfill() {
  const connection = await pool.getConnection();
  try {
    const [cols] = await connection.query(`SHOW COLUMNS FROM users LIKE 'student_code'`);
    if (cols.length === 0) {
      await connection.query(
        `ALTER TABLE users ADD COLUMN student_code VARCHAR(20) NULL UNIQUE AFTER id`
      );
      console.log('Added users.student_code column.');
    }

    await connection.beginTransaction();

    // Find highest existing W-prefixed student number
    const [maxRows] = await connection.query(
      `SELECT student_code
       FROM users
       WHERE student_code REGEXP '^W[0-9]+$'
       ORDER BY CAST(SUBSTRING(student_code, 2) AS UNSIGNED) DESC
       LIMIT 1
       FOR UPDATE`
    );

    let nextNumber = 1;
    if (maxRows.length > 0 && maxRows[0].student_code) {
      const currentNum = parseInt(maxRows[0].student_code.slice(1), 10);
      if (!Number.isNaN(currentNum) && currentNum >= 1) {
        nextNumber = currentNum + 1;
      }
    }

    // Backfill all existing students missing a student_code in ascending ID order
    const [missingStudents] = await connection.query(
      `SELECT id FROM users WHERE role = 'STUDENT' AND (student_code IS NULL OR student_code = '') ORDER BY id ASC FOR UPDATE`
    );

    for (const student of missingStudents) {
      const code = formatStudentCode(nextNumber);
      await connection.query(`UPDATE users SET student_code = ? WHERE id = ?`, [code, student.id]);
      nextNumber += 1;
    }

    await connection.commit();

    if (missingStudents.length > 0) {
      console.log(
        `Backfilled student codes for ${missingStudents.length} existing student(s) (up to ${formatStudentCode(nextNumber - 1)}).`
      );
    }
  } catch (error) {
    try {
      await connection.rollback();
    } catch (e) {}
    console.error('Error ensuring student_code column/backfill:', error.message);
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  formatStudentCode,
  peekNextStudentCode,
  generateNextStudentCode,
  ensureStudentCodeColumnAndBackfill,
};
