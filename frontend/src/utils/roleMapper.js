/**
 * Utility to map frontend UI roles to backend database Mongoose role enums & API endpoints
 */
export const mapRoleToBackend = (frontendRole, dealerType = 'individual') => {
  switch (frontendRole) {
    case 'farmer':
      return {
        backendRole: 'farmer',
        endpoint: '/api/profile/farmer',
      };
    case 'fpo':
      return {
        backendRole: 'fpo',
        endpoint: '/api/profile/fpo',
      };
    case 'dealer':
      if (dealerType === 'industrial') {
        return {
          backendRole: 'industrial_buyer',
          endpoint: '/api/profile/industrial-buyer',
        };
      }
      return {
        backendRole: 'individual_buyer',
        endpoint: '/api/profile/individual-buyer',
      };
    case 'transporter':
      return {
        backendRole: 'delivery_agent',
        endpoint: '/api/profile/delivery-agent',
      };
    case 'hubManager':
      return {
        backendRole: 'hub',
        endpoint: '/api/profile/hub',
      };
    default:
      return {
        backendRole: 'farmer',
        endpoint: '/api/profile/farmer',
      };
  }
};
