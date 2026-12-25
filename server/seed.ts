import { resetAndSeedDb } from './db';

const db = resetAndSeedDb();
console.log(
  `AuraSafe seed complete: ${db.contacts.length} contacts, ${db.sessions.length} session(s), ${db.evidence.length} evidence item(s).`
);
