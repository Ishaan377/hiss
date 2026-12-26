import type { Edge } from '../../scan/types.ts';

/** Sound kept from lab scans, for as long as the page is open. Nothing is sent anywhere. */
export type KeptSound = Partial<Record<Edge, { type: string; base64: string }>>;

const sounds = new Map<string, KeptSound>();
const FLAG = 'hiss.lab.record';

export const isRecording = (): boolean => sessionStorage.getItem(FLAG) === 'yes';
export const setRecording = (on: boolean): void => sessionStorage.setItem(FLAG, on ? 'yes' : 'no');
export const keepSound = (scanId: string, sound: KeptSound): void => void sounds.set(scanId, sound);
export const keptSound = (scanId: string): KeptSound | undefined => sounds.get(scanId);

const PHONE = 'hiss.lab.phone';
export const notePhone = (about: Record<string, unknown>): void => sessionStorage.setItem(PHONE, JSON.stringify(about));
export const notedPhone = (): unknown => JSON.parse(sessionStorage.getItem(PHONE) ?? 'null');

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function saveFile(name: string, data: unknown): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
