import { Platform } from 'react-native';

/** Editorial serif for headings. */
export const serif = Platform.select({ web: 'Georgia, "Times New Roman", serif', ios: 'Georgia', default: 'serif' });
