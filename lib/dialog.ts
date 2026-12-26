import { Alert } from 'react-native';

/** Native: the platform alert. Web uses dialog.web.ts, because react-native-web's Alert does nothing. */
export const showAlert: typeof Alert.alert = (...args) => Alert.alert(...args);
