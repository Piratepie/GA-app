import { createContext } from 'react';

/** An editor is above this page; background state must not change its address. */
export const CoveredPage = createContext(false);
