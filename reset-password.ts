// For an admin who cannot sign in any more, see the README:
// docker compose exec benchytheca node reset-password.ts [name]
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { hashPassword, randomPassword } from './src/lib/server/password.ts';

const name = process.argv[2] ?? 'admin';
const file = join(resolve(process.env.DATA_DIR || 'data'), 'benchytheca.db');
const db = new Database(file, { fileMustExist: true });
const key = name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const user = db.prepare('SELECT id FROM users WHERE key = ?').get(key) as
	{ id: number } | undefined;

if (!user) {
	const names = db.prepare("SELECT name FROM users WHERE role = 'admin'").pluck().all();
	console.error(`There is no user "${name}". Admins: ${names.join(', ')}`);
	process.exit(1);
}

const password = randomPassword();
const hash = await hashPassword(password);
db.transaction(() => {
	db.prepare(
		`UPDATE users SET password_hash = ?, must_change_password = 1,
			totp_secret = NULL, totp_enabled = 0, totp_step = 0 WHERE id = ?`
	).run(hash, user.id);
	db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(user.id);
	db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
})();
db.close();
console.log(`New password of ${name}: ${password}`);
console.log('The second factor is turned off. The password has to be replaced after signing in.');
