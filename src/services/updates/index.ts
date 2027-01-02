import * as Application from 'expo-application';
import * as InAppUpdates from 'expo-in-app-updates';
import * as Linking from 'expo-linking';
import * as Network from 'expo-network';
import { Platform } from 'react-native';

import { type StoreListing, decide, readListing } from '@/domain/updates/updates';

import { type StorePort, createUpdates } from './watcher';

const network = {
  online: async () => (await Network.getNetworkStateAsync()).isInternetReachable === true,
  onOnlineChange: (listener: (online: boolean) => void) => {
    const subscription = Network.addNetworkStateListener((state) =>
      listener(state.isInternetReachable === true),
    );
    return () => subscription.remove();
  },
};

/** Google Play only offers a version this phone can install, so it is never too old here. */
const googlePlay: StorePort = {
  ...network,
  async check() {
    const info = await InAppUpdates.checkForUpdate();
    const interrupted = info.updateInProgress === true;
    const possible = info.updateAvailable && (info.immediateAllowed === true || interrupted);
    return { decision: possible ? 'needed' : 'none', interrupted };
  },
  start: () => InAppUpdates.startUpdate(true),
};

let page: StoreListing['page'] | null = null;
/** Apple has no update service for apps, so the public App Store lookup is asked instead. */
const appStore: StorePort = {
  ...network,
  async check() {
    const app = Application.applicationId;
    const response = await fetch(`https://itunes.apple.com/lookup?bundleId=${app}&country=gb`, {
      credentials: 'omit',
    });
    const listing = response.ok ? readListing(await response.json()) : null;
    page = listing?.page ?? null;
    const phone = {
      installed: Application.nativeApplicationVersion ?? '',
      ...{ system: String(Platform.Version), now: Date.now() },
    };
    return { decision: decide(listing, phone), interrupted: false };
  },
  async start() {
    if (!page) return false;
    await Linking.openURL(page);
    return true;
  },
};

export const updates = createUpdates({
  store: Platform.OS === 'ios' ? appStore : googlePlay,
  now: Date.now,
});
