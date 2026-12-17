import { createContext, useContext } from 'react';

/** Escala actual del lienzo; el display la usa para dimensionar su canvas. */
export const DeviceScaleContext = createContext(1);

export function useDeviceScale(): number {
  return useContext(DeviceScaleContext);
}
