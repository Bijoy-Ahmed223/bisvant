import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { DeletedBackup } from '../types/marketplace';
import { auth, db } from './firebase';

export async function logAdminAction(
  actorRole: string,
  action: string,
  targetCollection: string,
  targetId: string,
  details: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const now = Date.now();
  const logId = `log-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const actorEmail = user.email || 'admin@bisvant.com';

  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: user.uid,
      actorEmail,
      actorRole: actorRole || 'Admin',
      action: action.slice(0, 120),
      targetCollection: targetCollection.slice(0, 64),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write notice:', err);
  }

  // Automatically reflect every site/catalog/backup change in Source Releases
  if (actorRole === 'Owner' && action !== 'PUBLISH_SOURCE_RELEASE') {
    const versionTag = `1.0.${String(now).slice(-6)}`;
    const releaseId = `rel-auto-${now}-${Math.random().toString(36).slice(2, 5)}`;
    const releaseNotes = `[Auto-Sync · ${action}] ${targetCollection}/${targetId}: ${details}`.slice(0, 990);
    try {
      await setDoc(doc(db, 'releases', releaseId), {
        version: versionTag,
        notes: releaseNotes,
        fileName: `bisvant-marketplace-v${versionTag}.zip`,
        sizeBytes: 0,
        isLatest: true,
        createdBy: actorEmail,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Auto release sync notice:', err);
    }
  }
}

export async function createDeletedBackup(params: {
  entityType: DeletedBackup['entityType'];
  sourceCollection: string;
  sourceId: string;
  label: string;
  details: string;
  payload: unknown;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const backupId = `bkp-${params.entityType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const sanitizedPayload = JSON.stringify(params.payload, (key, value) => {
    if (key === 'createdAt' || key === 'updatedAt') return undefined;
    return value;
  }).slice(0, 98000);

  await setDoc(doc(db, 'backups', backupId), {
    id: backupId,
    entityType: params.entityType,
    sourceCollection: params.sourceCollection.slice(0, 64),
    sourceId: params.sourceId.slice(0, 128),
    label: params.label.slice(0, 200),
    details: params.details.slice(0, 400),
    payloadJson: sanitizedPayload,
    restored: false,
    deletedBy: user.email || 'Owner',
    createdAt: serverTimestamp(),
  });

  return backupId;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
