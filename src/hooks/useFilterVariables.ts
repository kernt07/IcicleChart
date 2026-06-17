import { useVariable } from '@sigmacomputing/plugin';
import { useCallback } from 'react';
import { FILTER_LEVEL_KEYS, type IciclePluginConfig } from '../lib/types';

export function useFilterVariables(config: IciclePluginConfig) {
  const [, setLevel1] = useVariable(config.filterLevel1 ?? '');
  const [, setLevel2] = useVariable(config.filterLevel2 ?? '');
  const [, setLevel3] = useVariable(config.filterLevel3 ?? '');
  const [, setLevel4] = useVariable(config.filterLevel4 ?? '');
  const [, setLevel5] = useVariable(config.filterLevel5 ?? '');
  const [, setLevel6] = useVariable(config.filterLevel6 ?? '');
  const [, setLevel7] = useVariable(config.filterLevel7 ?? '');
  const [, setLevel8] = useVariable(config.filterLevel8 ?? '');

  const applyPathFilters = useCallback(
    (pathValues: string[]) => {
      const setters = [setLevel1, setLevel2, setLevel3, setLevel4, setLevel5, setLevel6, setLevel7, setLevel8];
      setters.forEach((setter, index) => {
        const configKey = FILTER_LEVEL_KEYS[index];
        if (!config[configKey]) return;
        setter(pathValues[index] ?? '');
      });
    },
    [
      config,
      setLevel1,
      setLevel2,
      setLevel3,
      setLevel4,
      setLevel5,
      setLevel6,
      setLevel7,
      setLevel8,
    ],
  );

  const clearFilters = useCallback(() => {
    const setters = [setLevel1, setLevel2, setLevel3, setLevel4, setLevel5, setLevel6, setLevel7, setLevel8];
    setters.forEach((setter, index) => {
      const configKey = FILTER_LEVEL_KEYS[index];
      if (!config[configKey]) return;
      setter('');
    });
  }, [
    config,
    setLevel1,
    setLevel2,
    setLevel3,
    setLevel4,
    setLevel5,
    setLevel6,
    setLevel7,
    setLevel8,
  ]);

  return { applyPathFilters, clearFilters };
}
