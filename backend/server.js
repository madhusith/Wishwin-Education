const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const app = require('./src/app');
const { testConnection } = require('./src/config/database');
const { ensureStudentCodeColumnAndBackfill } = require('./src/utils/studentCodeService');
const { verifyAndCleanStoredPasswords } = require('./src/utils/passwordCipher');
const { ensureClassFeeColumn } = require('./src/controllers/classController');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await testConnection();
    await ensureClassFeeColumn();
    await ensureStudentCodeColumnAndBackfill();
    await verifyAndCleanStoredPasswords();
    app.listen(PORT, () => {
      console.log(`Wishwin LMS API running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server due to database connection error:', error.message);
    process.exit(1);
  }
}

startServer();
