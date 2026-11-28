import { apiRequest, apiWrite } from './authApi';
export const getBidSettings = (signal) => apiRequest('/api/bid-settings/', { signal });
export const saveBidSettings = (rules, tierRates, valuationRates) => apiWrite('/api/bid-settings/', { rules, ...(valuationRates ? { valuationRates } : {}), ...(tierRates ? { tierRates } : {}) }, { method: 'PUT' });
