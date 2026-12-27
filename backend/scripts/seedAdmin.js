import 'dotenv/config';
import { ensureAdminAccount } from '../src/services/bootstrapAdmin.js';

const loginId = process.argv[2] || process.env.ADMIN_EMAIL;
const password = process.argv[3] || process.env.ADMIN_PASSWORD;
const fullName = process.argv[4] || process.env.ADMIN_FULL_NAME || 'DEI Central Administrator';
const department = process.argv[5] || process.env.ADMIN_DEPARTMENT || 'Examination & Central Records';

if (!loginId || !password) {
  console.error(
    '\nUsage: npm run seed:admin -- <login_id_or_email> <password> [full_name] [department]\n' +
    'Or set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env and run: npm run seed:admin\n'
  );
  process.exit(1);
}

try {
  const { profile, created, authEmail } = await ensureAdminAccount({
    loginId,
    password,
    fullName,
    department,
  });
  console.log(`\n✓ Admin account ${created ? 'created' : 'verified/synced'} successfully!`);
  console.log(`  Login ID:   ${profile.login_id}`);
  console.log(`  Auth Email: ${authEmail}`);
  console.log(`  Profile ID: ${profile.id}`);
  console.log(`  Role:       ${profile.role}\n`);
} catch (err) {
  console.error('\n✗ Failed to seed admin account:', err.message, '\n');
  process.exit(1);
}
