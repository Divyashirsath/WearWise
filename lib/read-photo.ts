import { File } from 'expo-file-system';

/** Phone: React Native's Blob has no arrayBuffer(), so read the picked file directly. */
export function readPhoto(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}
