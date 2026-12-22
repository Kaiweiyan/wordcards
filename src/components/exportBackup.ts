import { downloadText } from '../lib/download';
import { createBackup } from '../transfer/backup';

export async function exportBackup(): Promise<void> {
  const backup = await createBackup();
  const day = new Intl.DateTimeFormat('sv-SE').format(new Date());
  downloadText(JSON.stringify(backup), `wordcards-${day}.json`, 'application/json');
}
