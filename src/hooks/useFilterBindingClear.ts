import { usePlugin } from '@sigmacomputing/plugin';
import { useEffect, useRef } from 'react';
import { FILTER_LEVEL_KEYS, type IciclePluginConfig } from '../lib/types';

export function useFilterBindingClear(config: IciclePluginConfig) {
  const client = usePlugin();
  const isClearing = useRef(false);

  useEffect(() => {
    if (!config.clearFilterControlLinks || isClearing.current) return;

    isClearing.current = true;
    const updates: Partial<IciclePluginConfig> = {
      clearFilterControlLinks: false,
    };
    for (const key of FILTER_LEVEL_KEYS) {
      updates[key] = '';
    }
    client.config.set(updates);
    isClearing.current = false;
  }, [client, config.clearFilterControlLinks]);
}
